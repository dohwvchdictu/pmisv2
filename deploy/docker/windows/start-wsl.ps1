# Starts the PMISv2 WSL distro at boot (no one needs to sign in), waits for
# Docker, and forwards ports 80/443 from the server's network to WSL.
#
# Server 2022's WSL has no "mirrored" networking, and the WSL IP changes on
# every start, so the port proxy is refreshed here each time.
#
# Register once, from an elevated PowerShell, as the Windows account that owns
# the distro (it asks for that account's password):
#   powershell -ExecutionPolicy Bypass -File C:\pmisv2\start-wsl.ps1 -Register
# Keep a copy of this script on a Windows drive (e.g. C:\pmisv2\start-wsl.ps1):
# the task runs it before WSL is up.
param(
    [string]$Distro = 'Ubuntu-24.04',
    [int[]]$Ports = @(80, 443),
    [string]$LogFile = 'C:\ProgramData\pmisv2\start-wsl.log',
    [switch]$Register
)

$ErrorActionPreference = 'Stop'
$TaskName = 'PMISv2 WSL'

function Write-Log($text) {
    New-Item -ItemType Directory -Force (Split-Path $LogFile) | Out-Null
    $line = '{0:yyyy-MM-dd HH:mm:ss} {1}' -f (Get-Date), $text
    Add-Content -Path $LogFile -Value $line
    Write-Output $line
}

if ($Register) {
    $cred = Get-Credential -UserName "$env:USERDOMAIN\$env:USERNAME" -Message "Windows account that owns the $Distro distro"
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' `
        -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Distro $Distro"
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) `
        -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
        -User $cred.UserName -Password $cred.GetNetworkCredential().Password -RunLevel Highest -Force | Out-Null

    # The port proxy needs the IP Helper service.
    Set-Service iphlpsvc -StartupType Automatic
    Start-Service iphlpsvc

    if (-not (Get-NetFirewallRule -DisplayName 'PMISv2 HTTP/HTTPS' -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule -DisplayName 'PMISv2 HTTP/HTTPS' -Direction Inbound -Protocol TCP `
            -LocalPort $Ports -Action Allow | Out-Null
    }
    Write-Output "Registered task '$TaskName' and the firewall rule. Start it now with: Start-ScheduledTask '$TaskName'"
    exit 0
}

# From here on, native commands report through $LASTEXITCODE; their stderr must
# not stop the script (Windows PowerShell 5.1 turns it into errors).
$ErrorActionPreference = 'Continue'

# Runs forever: if WSL stops (wsl --shutdown, a WSL update), it is started
# again and the port proxy is pointed at its new IP.
while ($true) {
    Write-Log "Starting $Distro"

    # Wait for Docker inside WSL (this also boots the distro; systemd starts Docker).
    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        & wsl.exe -d $Distro -u root -- docker info *> $null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 5
    }

    # eth0 address of the WSL VM (not the docker0 bridge).
    $addr = (& wsl.exe -d $Distro -u root -- ip -4 -o addr show eth0) -join ' '
    if (-not $ready) {
        Write-Log 'Docker did not start within 5 minutes; retrying'
    } elseif ($addr -notmatch 'inet (\d+\.\d+\.\d+\.\d+)') {
        Write-Log "No WSL IP in: $addr; retrying"
    } else {
        $wslIp = $Matches[1]
        foreach ($port in $Ports) {
            & netsh interface portproxy delete v4tov4 listenport=$port listenaddress=0.0.0.0 *> $null
            & netsh interface portproxy add v4tov4 listenport=$port listenaddress=0.0.0.0 connectport=$port connectaddress=$wslIp | Out-Null
        }
        Write-Log "Docker ready; ports $($Ports -join ',') -> $wslIp"

        # Keeps the distro running; returns only if WSL stops.
        & wsl.exe -d $Distro -u root -- sleep infinity
        Write-Log "WSL exited (code $LASTEXITCODE)"
    }
    Start-Sleep -Seconds 10
}
