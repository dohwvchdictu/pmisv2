# Daily MySQL backup of the PMIS database (shared by v1 and v2).
# Credentials come from the project's .env (DB_*). Dumps to $BackupDir and
# deletes dumps older than $RetentionDays.
#
# Register with Task Scheduler (once, elevated):
#   schtasks /Create /TN "PMISv2 DB Backup" /SC DAILY /ST 02:00 /RU SYSTEM /TR "powershell -NoProfile -ExecutionPolicy Bypass -File C:\laragon\www\pmisv2\deploy\scripts\backup-db.ps1"
param(
    [string]$ProjectDir = 'C:\laragon\www\pmisv2',
    [string]$BackupDir = 'D:\backups\pmis',
    [int]$RetentionDays = 14,
    [string]$MysqlBin = 'C:\laragon\bin\mysql\mysql-8.0\bin'
)

$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $BackupDir | Out-Null

function EnvValue($name) {
    $m = Select-String -Path (Join-Path $ProjectDir '.env') -Pattern "^$name=(.*)$"
    if (-not $m) { throw "$name not found in .env" }
    $m.Matches[0].Groups[1].Value.Trim().Trim('"')
}

$db = EnvValue 'DB_DATABASE'
$file = Join-Path $BackupDir ("{0}_{1}.sql" -f $db, (Get-Date -Format 'yyyyMMdd_HHmmss'))

# The password goes in the environment, not on the command line. cmd does the
# redirection so the dump is written as raw bytes (PowerShell's > would re-encode it).
$env:MYSQL_PWD = EnvValue 'DB_PASSWORD'
$user = EnvValue 'DB_USERNAME'
$dbHost = EnvValue 'DB_HOST'
$port = EnvValue 'DB_PORT'
cmd /c "`"$MysqlBin\mysqldump.exe`" -h $dbHost -P $port -u $user --single-transaction --routines --triggers --no-tablespaces $db > `"$file`""
$exit = $LASTEXITCODE
Remove-Item Env:\MYSQL_PWD

if ($exit -ne 0 -or -not (Test-Path $file) -or (Get-Item $file).Length -eq 0) {
    if (Test-Path $file) { Remove-Item $file }
    Write-Error "Backup failed (mysqldump exit code $exit)"
    exit 1
}

Get-ChildItem $BackupDir -Filter "${db}_*.sql" |
    Where-Object LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) |
    Remove-Item

Write-Output "Backup OK: $file ($([math]::Round((Get-Item $file).Length / 1MB, 2)) MB)"
