# Deploying PMISv2

Two ways are kept here. Use the first one:

1. **Docker Desktop on Windows Server 2022** (this section, files in `deploy/docker/`). This is how the PMISv2 server is set up.
2. **Windows + Laragon** (further down; files in `deploy/apache`, `deploy/winsw`, `deploy/scripts`).

Placeholders: `<server IP>`, `<hostname>`, `CHANGE_ME`. Nothing in this folder
touches PMIS v1 (the old Laravel 10 app), which stays on the old server as the
rollback.

# 1. Docker Desktop (Windows Server 2022)

| Piece        | How                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------- |
| Web          | Container `app`: Apache + PHP 8.5 (`Dockerfile`), port 80 (443 when HTTPS is set up)      |
| Database     | Container `mysql` (MySQL 8.4), volume `mysql-data`; port 3306 on `127.0.0.1` only (G)     |
| Queue worker | Container `queue` (`queue:work`, recycles hourly or at 512 MB; Docker restarts it)        |
| Scheduler    | Container `scheduler` (`schedule:work`, daily export clean-up)                            |
| Files        | Volume `storage` shared by app/queue/scheduler (exports, logs, compiled views)            |
| Code         | `C:\PMIS\app` (git clone of `main`); `.env` lives here                                    |
| Config       | `C:\PMIS\config` (HRIS CA certificate, later the TLS certificate)                         |
| Backups      | Task Scheduler task `PMISv2 DB Backup` → `deploy/docker/backup-db.sh` → `C:\PMIS\backups` |
| Boot         | Windows auto-logon → Docker Desktop starts on sign-in → containers restart by themselves  |

**Docker Desktop caveats.** Docker does not support Docker Desktop on Windows
Server, it needs a paid subscription for government entities, and it only runs
while a user is signed in. The server therefore signs itself in (Autologon) and
locks the screen. **Leave RDP by closing the window (disconnect), never "Sign
out": signing out stops Docker Desktop and PMIS with it.**

Commands marked **PS** run in PowerShell as Administrator. **Bash** commands run
in Git Bash, from `C:\PMIS\app` (`cd /c/PMIS/app`). Docker commands always go
through `bash deploy/docker/dc.sh ...`, which passes `.env` to compose. Paste
multi-line blocks one line at a time.

## A. Prepare the server (once)

1. **Nested virtualization** (WSL2, which Docker Desktop uses, is a VM inside
   this VM). On VMware: shut the VM down, then VM settings → CPU → tick **"Expose
   hardware assisted virtualization to the guest OS"**, and power it on.
   `systeminfo` saying "A hypervisor has been detected" does **not** prove it: a
   VM always sees its host. The real test is that WSL can start a distro (step 2).
2. **Windows Update** until nothing is left. Then **PS**:
    ```
    wsl --install --no-distribution        # reboot when asked
    wsl --update --web-download            # no Microsoft Store on Windows Server
    wsl --set-default-version 2
    ```
3. **WSL memory** (**PS**; about 60–70% of the VM's RAM, e.g. 5GB on an 8 GB VM):
    ```
    @"
    [wsl2]
    memory=5GB
    processors=4
    vmIdleTimeout=-1
    "@ | Set-Content -Encoding ascii "$env:USERPROFILE\.wslconfig"
    wsl --shutdown
    ```
4. **Docker Desktop.** Run the installer
   (`https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe`),
   tick **"Use WSL 2 instead of Hyper-V"**, sign out and in again. In Docker
   Desktop → Settings → General, tick **"Start Docker Desktop when you sign in"**
   and **"Use the WSL 2 based engine"**. Check with **PS** `docker run --rm hello-world`.
5. **Git for Windows** (`https://git-scm.com/download/win`, default options). Line
   endings do not matter: `.gitattributes` keeps the scripts LF.
6. **Deploy key** (**Bash**):
    ```
    ssh-keygen -t ed25519 -C "<hostname> deploy" -f ~/.ssh/id_ed25519 -N ""
    cat ~/.ssh/id_ed25519.pub
    ```
    Add the printed line on GitHub → repo **Settings → Deploy keys** (read-only),
    then check `ssh -T git@github.com` ("Hi dohwvchdictu/pmisv2!").
7. **Folders, readable by Administrators and SYSTEM only** (`.env` holds the
   passwords). **PS**:
    ```
    New-Item -ItemType Directory -Force C:\PMIS\app, C:\PMIS\config, C:\PMIS\backups | Out-Null
    icacls C:\PMIS /inheritance:r /grant:r "Administrators:(OI)(CI)F" "SYSTEM:(OI)(CI)F"
    ```
8. **Firewall** (**PS**):
   `New-NetFirewallRule -DisplayName "PMISv2 HTTP" -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow`
9. **Start after a reboot without anyone signing in.**
    - Sysinternals **Autologon** (`https://learn.microsoft.com/sysinternals/downloads/autologon`):
      run `Autologon64.exe`, enter the Administrator account and password, **Enable**.
      It stores the password encrypted.
    - Lock the screen two minutes after that sign-in (**PS**):
        ```
        $a = New-ScheduledTaskAction -Execute "rundll32.exe" -Argument "user32.dll,LockWorkStation"
        $t = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
        $t.Delay = "PT2M"
        Register-ScheduledTask -TaskName "PMISv2 Lock after sign-in" -Action $a -Trigger $t -User "$env:USERDOMAIN\$env:USERNAME" -Force
        ```

## B. First install

1. **Code** (**Bash**):
    ```
    git clone -b main git@github.com:dohwvchdictu/pmisv2.git /c/PMIS/app
    cd /c/PMIS/app
    grep -c $'\r' deploy/docker/entrypoint.sh     # must print 0 (LF line endings)
    ```
2. **HRIS certificate** → `C:\PMIS\config\dohwv-root-ca.pem`. HRIS
   (`hris.dohwv.net`) is signed by _DOHWV Intermediate CA 2026_, signed by
   _DOHWV Root CA 2026_; HRIS sends only the intermediate. Use the root from IT if
   you have it. Otherwise the intermediate works (PHP's curl accepts it as the
   trust point): the same file as `storage/app/hris-ca.pem` on the dev PC,
   SHA-256 fingerprint
   `FF:7F:D0:5E:87:63:41:50:F3:A4:7E:1E:69:51:BA:4D:73:F9:16:F4:AB:9C:43:48:40:49:F8:19:B5:FC:A1:C0`
   (valid to 2034). Check (**Bash**):
    ```
    openssl x509 -in /c/PMIS/config/dohwv-root-ca.pem -noout -subject -fingerprint -sha256
    openssl s_client -connect hris.dohwv.net:443 -servername hris.dohwv.net -CAfile /c/PMIS/config/dohwv-root-ca.pem -partial_chain </dev/null 2>/dev/null | grep -m1 "Verify return code"    # 0 (ok)
    ```
3. **`.env`** (**Bash**):
    ```
    cp deploy/docker/.env.docker.example .env
    echo "APP_KEY=base64:$(openssl rand -base64 32)"
    echo "DB_PASSWORD=$(openssl rand -hex 20)"
    echo "DB_ROOT_PASSWORD=$(openssl rand -hex 20)"
    notepad .env                      # paste the three values, set APP_URL
    sed -i 's/\r$//' .env             # Notepad saves CRLF; remove it
    ```
    Keep the three secrets in a password manager (losing `APP_KEY` logs everyone
    out and makes encrypted data unreadable). Never paste `.env` itself anywhere;
    check it with:
    ```
    grep -E '^(APP_URL|HRIS_CA_FILE|SESSION_SECURE_COOKIE)=' .env
    grep -cE '^(APP_KEY=base64:.+|DB_PASSWORD=.{20,}|DB_ROOT_PASSWORD=.{20,})$' .env    # 3
    ```
    For **staging** (plain `http://`): `SESSION_SECURE_COOKIE=false`, and DMAS
    credentials blank (the default DMAS folders are the production ones).
4. **Database container** (creates `pmis_db` and `pmisv2_app` on its first start):
    ```
    bash deploy/docker/dc.sh up -d --wait mysql
    bash deploy/docker/dc.sh exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "SELECT VERSION(), @@lower_case_table_names, @@time_zone"'    # 8.4.x, 1, +00:00
    ```
5. **Load the data** from PMIS v1 (its database is `wvchdpmis_db`; here it goes
   into `pmis_db`).
    - **MySQL Workbench** on the old server: Server → Data Export → tick the
      database, "Dump Structure and Data"; tick Dump Stored Procedures and
      Functions, Dump Events, Dump Triggers; "Export to Self-Contained File";
      "Create Dump in a Single Transaction"; **untick "Include Create Schema"**;
      Advanced Options → `set-gtid-purged` OFF, untick `column-statistics`.
    - Or `mysqldump` in **cmd** (not PowerShell: its `>` changes the encoding):
      `mysqldump.exe -u root -p --single-transaction --routines --triggers --no-tablespaces --default-character-set=utf8mb4 --result-file=C:\pmis_db.sql wvchdpmis_db`

    Copy the file to `C:\PMIS\backups\pmis_db.sql`, then (**Bash**):

    ```
    sed -E 's/DEFINER=`[^`]+`@`[^`]+`//g' /c/PMIS/backups/pmis_db.sql > /c/PMIS/backups/pmis_db.import.sql
    bash deploy/docker/dc.sh exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < /c/PMIS/backups/pmis_db.import.sql
    rm /c/PMIS/backups/pmis_db.import.sql
    ```

    The `sed` removes the old server's user names from views, triggers and
    procedures (those users do not exist here).

6. **Build and check before migrating** (the first build takes about 20 minutes):
    ```
    bash deploy/docker/dc.sh build app
    bash deploy/docker/dc.sh up -d app
    bash deploy/docker/dc.sh exec -u www-data app php artisan migrate --pretend         # only create/add, no drop/rename
    bash deploy/docker/dc.sh exec -u www-data app php artisan permissions:sync --dry-run # 0 missing
    ```
7. **Deploy**: `bash deploy/docker/deploy.sh --no-pull --sync-permissions`
8. **Backups** (**PS**), daily at 2:00:
    ```
    $a = New-ScheduledTaskAction -Execute "C:\Program Files\Git\bin\bash.exe" -Argument '-lc "BACKUP_DIR=/c/PMIS/backups bash /c/PMIS/app/deploy/docker/backup-db.sh >> /c/PMIS/backups/backup.log 2>&1"'
    $t = New-ScheduledTaskTrigger -Daily -At 2:00AM
    Register-ScheduledTask -TaskName "PMISv2 DB Backup" -Action $a -Trigger $t -User "$env:USERDOMAIN\$env:USERNAME" -Force
    Start-ScheduledTask "PMISv2 DB Backup"; Start-Sleep 30; Get-Content C:\PMIS\backups\backup.log -Tail 1
    ```
    Copy `C:\PMIS\backups` to another machine regularly: a backup on the same
    disk is lost with the disk. **Test a restore** (**Bash**):
    ```
    bash deploy/docker/dc.sh exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "CREATE DATABASE restore_test"'
    gzip -dc "$(ls -t /c/PMIS/backups/pmis_db_*.sql.gz | head -1)" | bash deploy/docker/dc.sh exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" restore_test'
    bash deploy/docker/dc.sh exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "SELECT (SELECT COUNT(*) FROM pmis_db.procurements), (SELECT COUNT(*) FROM restore_test.procurements)"'
    bash deploy/docker/dc.sh exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE restore_test"'
    ```
9. **Check**:
    - `bash deploy/docker/dc.sh ps`: app (healthy), queue, scheduler, mysql (healthy).
    - From another PC: `http://<server IP>/up` → 200. Sign in through HRIS, open a
      list, run one export and download it (proves the queue and the shared storage).
    - `bash deploy/docker/dc.sh exec -u www-data app php artisan schedule:list` shows the clean-up.
    - **Reboot the server and do not sign in.** After about 5 minutes the site
      must answer from another PC and an export must still work.

### Staging rehearsal on the server (2026-12-21)

Run on the new server against a copy of production (`wvchdpmis_db`, exported
with Workbench, 32 MB):

| Check                  | Result                                                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Import                 | 52 tables; 1,860 procurements, 251 users, 171 permissions                                                                                     |
| `mop_groups`, `mops`   | 0 and 0                                                                                                                                       |
| `migrate --pretend`    | Only new tables (cache, jobs, sessions, exports, hris_sessions, …), 4 nullable `supply_po` columns and 12 indexes; nothing dropped or renamed |
| `permissions:sync`     | 171 in the catalog, 171 in the database, 0 missing                                                                                            |
| Sign-in, list, export  | HRIS sign-in, procurement list and an export download all work from another PC                                                                |
| Reboot without sign-in | Site back on its own; sign-in and export work                                                                                                 |
| Backup and restore     | 2.6 MB gzip dump; restored copy matches (procurements, users, permissions, exports)                                                           |

Still to do before go-live: pilot users (their data is thrown away at cutover),
the hostname, HTTPS, DMAS credentials, off-server backup copies.

## C. Every deploy

Merge to `main` first. Then, on the server in **Bash**:

> ⚠️ **One time, for the 20 MB PDF limit:** before you run the commands below,
> open `C:\PMIS\app\.env` and set these two lines (add any that is missing):
>
> ```
> DMAS_MAX_UPLOAD_KB=20480
> DMAS_TIMEOUT=120
> ```
>
> The server's `.env` overrides the code, so an old `DMAS_MAX_UPLOAD_KB=3072`
> keeps the limit at 3 MB. After saving in Notepad, run `sed -i 's/\r$//' .env`.
> `deploy.sh` then applies the new PHP upload limits by rebuilding the image.
> Check: the upload field in PMIS says "PDF, up to 20 MB". Delete this note once done.

```
cd /c/PMIS/app
BACKUP_DIR=/c/PMIS/backups bash deploy/docker/backup-db.sh
bash deploy/docker/deploy.sh
bash deploy/docker/dc.sh ps
```

1. Go to the app folder.
2. Back up the database.
3. Update (git pull, build, migrate, restart). Wait for the green "Deployed." line.
4. Check that all 4 containers are up and `app` shows (healthy).

Then open the site from another PC, press Ctrl+F5 and sign in.

When permission names changed, use this in step 3 instead:

```
bash deploy/docker/deploy.sh --sync-permissions
```

If the site stays in maintenance mode, run:

```
bash deploy/docker/dc.sh exec -u www-data app php artisan up
```

Leave RDP by closing the window, never "Sign out" (that stops Docker Desktop and PMIS).

`deploy.sh` builds the new image, puts the site in maintenance mode, recreates the
containers (OPcache starts fresh, so no Apache restart), runs `migrate --force`,
restarts the queue and takes the site back up (also if a step fails).

After changing `.env` only: `bash deploy/docker/dc.sh up -d` (containers read it
when they are created; the entrypoint rebuilds the config cache). After editing
it in Notepad, run `sed -i 's/\r$//' .env` again.

**Planned Windows reboot** (patch day): a restart does not stop MySQL cleanly
(it recovers, but a clean stop is safer). Before the reboot run
`bash deploy/docker/dc.sh stop`. Containers stopped this way stay stopped, so
**after** the reboot (RDP in, unlock) run `bash deploy/docker/dc.sh start`. An
unplanned reboot needs nothing: the containers come back on their own.

## D. HTTPS

1. Put `server.crt` and `server.key` in `C:\PMIS\config\tls\`.
2. Dockerfile: change `a2enmod rewrite headers` to `a2enmod rewrite headers ssl`.
   `deploy/docker/apache-vhost.conf`: uncomment the `*:443` host. `compose.yaml`:
   uncomment `443:443` and add `- C:/PMIS/config/tls:/etc/ssl/pmisv2:ro` to the app volumes.
3. Firewall (**PS**): the same rule as A.8 with `-LocalPort 443` and the name "PMISv2 HTTPS".
4. `.env`: `APP_URL=https://<hostname>`, `SESSION_SECURE_COOKIE=true`.
5. `bash deploy/docker/deploy.sh`.

## E. Cutover and rollback (Docker)

Cutover: announce a window, stop PMIS v1 users from entering data, take the
final dump there (B.5), and here:

1. Take a backup (`BACKUP_DIR=/c/PMIS/backups bash deploy/docker/backup-db.sh`).
2. Empty the database:
   `bash deploy/docker/dc.sh exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE pmis_db; CREATE DATABASE pmis_db"'`
3. Import the final dump as in B.5, then `bash deploy/docker/deploy.sh --sync-permissions`.
4. Fill in the DMAS credentials (and `APP_URL`/HTTPS), `bash deploy/docker/dc.sh up -d`.
5. Point users at the PMISv2 hostname.

Rollback: PMIS v1 is untouched on the old server. If v2 has already taken
writes, dump this database (`backup-db.sh`) and load it into the old server
before pointing users back to v1.

## F. Troubleshooting (Docker)

- **Site down after a reboot:** did the server sign itself in (Autologon) and
  is Docker Desktop running (tray icon, "Engine running")? Then
  `bash deploy/docker/dc.sh ps`; if containers are "Exited", `bash deploy/docker/dc.sh up -d`.
- **Site down after someone used RDP:** they signed out instead of
  disconnecting. Sign in again; Docker Desktop and the containers come back.
- **Logs:** `bash deploy/docker/dc.sh logs --tail 50 app` (Apache), `... logs queue`, and
  `bash deploy/docker/dc.sh exec app ls storage/logs` (Laravel).
- **Export stays "processing":** `bash deploy/docker/dc.sh logs queue`.
- **"APP_KEY is empty"** in the logs: set it in `.env`, then `dc.sh up -d`.
- **A setting in `.env` is ignored or has odd values:** the file has CRLF line
  endings; run `sed -i 's/\r$//' .env` and `dc.sh up -d`.
- **HRIS SSL error:** check the certificate with the two commands in B.2.
- **Client IPs in logs are all the same:** expected, Docker Desktop forwards the
  port. Login throttling is per username + IP and still works.
- **Table not found after the import:** the MySQL volume was created without
  `--lower-case-table-names=1`. It can only be set on a new volume: back up,
  `dc.sh down`, `docker volume rm pmisv2_mysql-data`, start mysql again and re-import.

## G. MySQL Workbench on the server

`compose.yaml` publishes MySQL on `127.0.0.1:3306`, so only programs on the
server itself can connect. **Do not open 3306 in the Windows firewall.**

1. **Install classic MySQL Workbench 8.0.43**, not the newer Electron-based
   version: that one has no Data Export in its UI.
   It needs the **Visual C++ Redistributable** (once): install or repair
   `https://aka.ms/vs/17/release/vc_redist.x64.exe`. Windows Server does not
   include it; without it the newer Workbench fails with _"mysqlsh exited
   before the desktop bridge was ready (code=3221225781)"_ (a missing DLL).
2. **Check the port** (**Bash**): `bash deploy/docker/dc.sh ps` must show
   `127.0.0.1:3306->3306/tcp` on mysql. If it shows only `3306/tcp`, pull the
   latest `main` and run `bash deploy/docker/dc.sh up -d mysql` (the data stays
   in the volume; PMIS loses the database for a few seconds).
3. **Credentials** (**Bash**):
   `grep -E '^DB_(DATABASE|USERNAME|PASSWORD|ROOT_PASSWORD)=' .env`
4. **Connection** in Workbench (**+** next to "MySQL Connections"):

    | Field             | Value                                                       |
    | ----------------- | ----------------------------------------------------------- |
    | Connection Name   | `PMISv2 LIVE`                                               |
    | Connection Method | Standard (TCP/IP)                                           |
    | Hostname          | `127.0.0.1` (not `localhost`: it may resolve to IPv6 `::1`) |
    | Port              | `3306`                                                      |
    | Username          | `pmisv2_app` (`DB_USERNAME`)                                |
    | Password          | **Store in Vault…** → `DB_PASSWORD`                         |
    | Default Schema    | `pmis_db`                                                   |
    | SSL tab           | leave the default ("If available")                          |

    **Test Connection**. Workbench 8.0.43 warns _"Incompatible/nonstandard
    server version … (8.4.x)"_ on every connect: click **Continue Anyway**
    (browsing, queries and exports work). Use `root`
    with `DB_ROOT_PASSWORD` only for admin work (users, databases).

5. **Read-only user** (recommended for day-to-day viewing; **Bash**, replace the
   password):
    ```
    bash deploy/docker/dc.sh exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "CREATE USER '\''pmis_readonly'\''@'\''%'\'' IDENTIFIED BY '\''CHANGE_ME'\''; GRANT SELECT ON pmis_db.* TO '\''pmis_readonly'\''@'\''%'\'';"'
    ```
    Add a second connection `PMISv2 LIVE (read-only)` with that user and use it
    by default.

Notes:

- Times are stored in **UTC**, so timestamps show 8 hours behind Philippine time.
- Keep **Safe Updates** on (Edit → Preferences → SQL Editor): it blocks an
  `UPDATE`/`DELETE` without a `WHERE`.
- Before any manual change to live data, run the "PMISv2 DB Backup" task.
- **Data Export** (one-off copies; the daily task is the real backup): tick
  "Create Dump in a Single Transaction"; Advanced Options → `set-gtid-purged`
  OFF, untick `column-statistics`. If it fails on the server version (its
  `mysqldump` is 8.0), use `BACKUP_DIR=/c/PMIS/backups bash deploy/docker/backup-db.sh`.
- **"Can't connect to MySQL server on '127.0.0.1:3306' (10061)":** the port is
  not published (step 2). If `up -d mysql` says "port is already allocated",
  another MySQL is installed on the server: stop it in `services.msc`, or
  publish `127.0.0.1:3307:3306` and use port 3307 in Workbench.
- PMIS v1 rollback access from the old server needs `"3306:3306"` instead and a
  firewall rule for that server's IP only (comment in `compose.yaml`).

# 2. Windows + Laragon (alternative)

## What runs on the server

| Piece          | How                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------- |
| Web            | Apache (Laragon) serving `public\` on **its own hostname** (`deploy/apache/pmisv2.conf`) |
| Database       | The **same MySQL database as PMIS v1**. Migrations are additive only                     |
| Queue worker   | Windows service `pmisv2-queue` (exports run here)                                        |
| Scheduler      | Windows service `pmisv2-scheduler` (`schedule:work`, daily export clean-up)              |
| SSR (optional) | Windows service `pmisv2-ssr`; leave `INERTIA_SSR_ENABLED=false` without it               |
| Backups        | `deploy/scripts/backup-db.ps1` from Task Scheduler                                       |

Windows has no pcntl: `queue:work --timeout` is ignored, and a worker that exits
cleanly would stop a plain service. `deploy/scripts/run-worker.ps1` loops, so a
worker recycled by `--max-time`, `--memory` or `queue:restart` is simply started
again.

## Prerequisites (once)

- **PHP 8.5** (Thread Safe x64 build for Apache) installed in Laragon (the project requires `^8.5`), with `pdo_mysql`, `mbstring`, `intl`, `zip`, `gd`, `fileinfo`, `openssl`, `curl` and `opcache` enabled. Set `upload_max_filesize` to at least 21M, `post_max_size` to 42M and `memory_limit` to 512M (DMAS PDFs go up to 20 MB). Point Apache's PHP at it.
- Apache and MySQL registered as Windows services (`deploy.ps1` restarts Apache by service name).
- Composer 2, Node 22+ (for `npm run build`; or build elsewhere and copy `public\build`).
- [WinSW](https://github.com/winsw/winsw/releases) executables.
- A hostname for PMISv2 (DNS or the hosts file), different from v1's.
- A MySQL user for PMISv2 with the same rights on the shared database that v1 uses.

## First install

Run every `php` below with the PHP 8.5 binary (e.g. `C:\laragon\bin\php\php-8.5\php.exe`),
and check `php -v` on PATH also says 8.5: the front-end build calls a bare `php`.

1. Put the code in `C:\laragon\www\pmisv2`: `git clone -b main git@github.com:dohwvchdictu/pmisv2.git C:\laragon\www\pmisv2` (the server needs a deploy key or token for the repo).
2. `php composer.phar install --no-dev --optimize-autoloader` (artisan needs `vendor\`).
3. `copy deploy\.env.production.example .env`, fill it in, then `php artisan key:generate`.
4. Replace the placeholder paths (PHP folder, `composer.phar`, project folder, hostname, Apache service name) in `deploy/apache/pmisv2.conf`, `deploy/winsw/*.xml`, `deploy/scripts/run-worker.ps1` and `deploy/scripts/deploy.ps1` (or pass `-Php`, `-Composer`, `-ApacheService`).
5. Add the Apache host (`deploy/apache/pmisv2.conf`) and restart Apache.
6. **Before touching the real database, rehearse on a copy** (see "Pre-cutover checks").
7. `.\deploy\scripts\deploy.ps1 -SyncPermissions`. Do not use `-Ssr`: there is no SSR entry yet (`resources/js/ssr.tsx`), so keep `INERTIA_SSR_ENABLED=false`.
8. Install the services, from an elevated PowerShell. Copy `WinSW.exe` to `deploy\winsw\pmisv2-queue.exe` and `pmisv2-scheduler.exe` (and `pmisv2-ssr.exe`), each next to its `.xml`, then:
    ```
    cd deploy\winsw
    .\pmisv2-queue.exe install;     .\pmisv2-queue.exe start
    .\pmisv2-scheduler.exe install; .\pmisv2-scheduler.exe start
    ```
9. Register the backup task (command in the header of `backup-db.ps1`).
10. Check `https://<host>/up` returns 200, sign in, open a list, and run one export (it must finish and download, which proves the worker is running).

## Staging

Staging follows "First install" with these differences:

- **Database:** a **copy** of production `pmis_db` (restored from a dump), never the live database. Run the pre-cutover checks against it.
- **Plain HTTP:** set `APP_URL=http://...` and `SESSION_SECURE_COOKIE=false`, or nobody stays signed in.
- **DMAS:** the default folders are the real production ones. Set `DMAS_APPROVED_PR_ROOT` and `DMAS_PMU_ROOT` to test folders, or leave `DMAS_USER`/`DMAS_PASSWORD` blank (uploads then fail with an error).
- **HRIS:** set `HRIS_CA_BUNDLE` to the DOHWV root CA PEM, and check from the server that `https://hris.dohwv.net/api/` is reachable.
- **SSR:** off (`INERTIA_SSR_ENABLED=false`, no `pmisv2-ssr` service).
- **Same server as PMIS v1's test site?** Apache with mod_php runs one PHP version, and v1 (Laravel 10) does not run on PHP 8.5. Use a separate Apache/server, or run PHP per vhost through FastCGI.

## Every deploy

```
.\deploy\scripts\deploy.ps1                      # code only
.\deploy\scripts\deploy.ps1 -SyncPermissions     # when permissions changed
.\deploy\scripts\deploy.ps1 -Ssr                 # with the SSR service
```

It runs maintenance mode, `composer install --no-dev`, the front-end build,
`migrate --force`, the config/route/view/event caches, `queue:restart`, restarts
the services, **restarts Apache (clears OPcache)**, and takes the site back up
(also if a step fails, so a half-deploy does not leave it in maintenance mode).

## Pre-cutover checks (the shared live database)

Do these on a **copy** of production first, then on production before the switch:

- [ ] Full backup taken and a restore tested.
- [ ] `SELECT COUNT(*) FROM mop_groups; SELECT COUNT(*) FROM mops;` are both 0. PMISv2 skips v1's Mode of Procurement "Create" page, which is the only thing that writes to them.
- [ ] `php artisan migrate --pretend` shows only additive changes (new tables, columns or indexes; nothing dropped or renamed).
- [ ] `php artisan permissions:sync` reports 0 missing (the 171 permission names match).
- [ ] `APP_TIMEZONE=UTC` in `.env` (the data is stored in UTC).
- [ ] The queue and scheduler services are running; an export completes.
- [ ] A pilot group signs in through HRIS with real accounts.

### Rehearsal on the dev copy (2026-12-09)

Run against the local `pmisv2_dev` copy of the PMIS database. This is **not**
production: repeat each item there.

| Check                        | Result                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `permissions:sync --dry-run` | 171 in the catalog, 171 in the database, 0 missing, `super_admin` lacks 0                                                                                                                                                                                                                                                                                                  |
| Migrations are additive      | Six v2 migrations: four create tables, one adds `supply_po` columns, one adds indexes. All check for existing tables, columns and indexes first; none drops or renames anything                                                                                                                                                                                            |
| `migrate --pretend`          | "Nothing to migrate" (already applied on dev), so it needs a production copy to show anything                                                                                                                                                                                                                                                                              |
| `mop_groups`, `mops`         | Both 0 on dev; production not checked                                                                                                                                                                                                                                                                                                                                      |
| `APP_TIMEZONE`               | UTC                                                                                                                                                                                                                                                                                                                                                                        |
| Backup and restore           | The dump (17 MB, `mysqldump --single-transaction --routines --triggers`) restored into a scratch database without errors. Exact row counts matched for `procurements` (1,203), `users` (200), `post_procurements` (806), `mop_lot` (2,360) and `permissions` (171). `information_schema` row estimates differ, as they always do after a restore; compare exact `COUNT(*)` |

Not yet done (needs the server): production counts and `migrate --pretend`,
a production backup restore test, PHP 8.5 and the services installed, one export
completed by the worker, a real HRIS sign-in, and the pilot.

## Cutover and rollback

Cutover: announce a window, take a backup, run the final deploy, point the users
at the PMISv2 hostname (or swap the hostnames), keep PMIS v1 untouched.

Rollback (v1 is still intact because v2 only adds to the database): point users
back to v1. Stop the v2 services if v2 should not run any more
(`Stop-Service pmisv2-queue, pmisv2-scheduler`). The additive migrations can stay.
Only if data was damaged, restore the pre-cutover backup.

## Troubleshooting

- **Blank page or old code after a deploy:** Apache was not restarted (OPcache).
- **Export stays "processing":** `Get-Service pmisv2-queue`; look at the WinSW log next to the `.exe` and `storage\logs`.
- **Everyone is logged out after enabling HTTPS:** `SESSION_SECURE_COOKIE=true` needs the site on HTTPS.
- **Pages fail with SSR on:** the SSR service is down, or `INERTIA_SSR_ENABLED=true` without it.
- **Worker out of memory:** it recycles at 512 MB; a full-year PMR export needs about 176 MB.
