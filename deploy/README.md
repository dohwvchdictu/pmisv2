# Deploying PMISv2

Two ways are kept here. Use the first one:

1. **Docker Engine in WSL2 on Windows Server 2022** (this section, files in `deploy/docker/`).
2. **Windows + Laragon** (further down; files in `deploy/apache`, `deploy/winsw`, `deploy/scripts`).

Everything uses placeholders (`pmis2.example.local`, `change-me`). Replace them
on the server. Nothing in this folder touches PMIS v1 (the old Laravel 10 app),
which stays on the old server as the rollback.

# 1. Docker Engine in WSL2 (Windows Server 2022)

**Why not Docker Desktop:** Docker does not support Docker Desktop on Windows
Server. It also runs only while a user is signed in (the site would be down after
every reboot until someone logs in), and government entities need a paid
subscription. Docker Engine inside an Ubuntu WSL2 distro is free and starts at boot.

| Piece        | How                                                                                  |
| ------------ | ------------------------------------------------------------------------------------ |
| Web          | Container `app`: Apache + PHP 8.5 (`Dockerfile`), port 80 (443 when HTTPS is set up) |
| Database     | Container `mysql` (MySQL 8.4), volume `mysql-data`, not reachable from the network   |
| Queue worker | Container `queue` (`queue:work`, recycles hourly or at 512 MB; Docker restarts it)   |
| Scheduler    | Container `scheduler` (`schedule:work`, daily export clean-up)                       |
| Files        | Volume `storage` shared by app/queue/scheduler (exports, logs, compiled views)       |
| Boot         | Task Scheduler task `PMISv2 WSL` (`deploy/docker/windows/start-wsl.ps1`)             |
| Network      | Windows port proxy 80/443 → WSL, refreshed at each start (the WSL IP changes)        |
| Backups      | `deploy/docker/backup-db.sh` from root's cron in WSL, to `D:\backups\pmis`           |

Commands below marked **PS** run in an elevated PowerShell on Windows; **WSL**
ones run in the Ubuntu shell (`wsl -d Ubuntu-24.04`). Docker commands always go
through `bash deploy/docker/dc.sh ...` (it passes `.env` to compose).

## A. Prepare the server (once)

1. **Nested virtualization.** WSL2 is a small VM inside this VM.
   **PS** `systeminfo`. Under _Hyper-V Requirements_ it must say "A hypervisor has
   been detected" or "Virtualization Enabled In Firmware: Yes". If not, ask IT to
   enable it on the host and restart the VM:
    - Hyper-V host: `Set-VMProcessor -VMName <vm> -ExposeVirtualizationExtensions $true` (VM off)
    - VMware: VM settings → CPU → "Expose hardware assisted virtualization to the guest OS"
    - Proxmox/KVM: CPU type `host`
2. **Windows Update** until nothing is left, then:
    ```
    wsl --install --no-distribution        # PS; reboot when asked
    wsl --update
    wsl --set-default-version 2
    ```
    Windows Server has no Microsoft Store: if `wsl --update` or the distro install
    fails, add `--web-download` (e.g. `wsl --update --web-download`). Check
    `wsl --version` shows WSL 2.x; `--manage --move` below needs a recent one.
3. **Ubuntu**, signed in as the Windows admin account that will own the startup task
   (a WSL distro belongs to one Windows user):
    ```
    wsl --install -d Ubuntu-24.04          # PS; create the Linux user when asked
    wsl --shutdown
    wsl --manage Ubuntu-24.04 --move D:\WSL\Ubuntu    # keep its disk off C:
    ```
4. **`C:\Users\<admin>\.wslconfig`** (size it to the VM; e.g. 16 GB VM → 11GB):
    ```
    [wsl2]
    memory=11GB
    processors=4
    vmIdleTimeout=-1
    ```
5. **systemd** — **WSL** `sudo nano /etc/wsl.conf`:
    ```
    [boot]
    systemd=true
    ```
    then **PS** `wsl --shutdown`.
6. **Docker Engine** (not Desktop) — **WSL**:
    ```
    sudo apt-get update && sudo apt-get install -y ca-certificates curl git
    sudo install -m 0755 -d /etc/apt/keyrings
    sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
    sudo chmod a+r /etc/apt/keyrings/docker.asc
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list
    sudo apt-get update
    sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    echo '{ "log-driver": "local" }' | sudo tee /etc/docker/daemon.json   # rotates container logs
    sudo systemctl enable --now docker
    sudo usermod -aG docker $USER      # then: exit, wsl --shutdown, open WSL again
    docker run --rm hello-world
    ```
7. **Hostname and certificates.** A DNS record (or hosts entries on the users'
   side) for PMISv2's own hostname → this server's IP. The DOHWV root CA PEM (for
   HRIS) and, for HTTPS, the site certificate and key.

## B. First install

1. **Code** — **WSL** (the server needs a deploy key or token for the repo):
    ```
    sudo mkdir -p /opt/pmisv2 && sudo chown $USER: /opt/pmisv2
    git clone -b main git@github.com:dohwvchdictu/pmisv2.git /opt/pmisv2
    cd /opt/pmisv2
    ```
    Keep it in the Linux filesystem (`/opt`), not `/mnt/c`, which is much slower.
2. **CA file**: `sudo mkdir -p /etc/pmisv2 && sudo cp /mnt/c/<where it is>/dohwv-root-ca.pem /etc/pmisv2/dohwv-root-ca.pem`
3. **`.env`**: `cp deploy/docker/.env.docker.example .env && nano .env`. Fill in
   the passwords, `APP_URL`, DMAS, and `APP_KEY` from
   `echo "base64:$(openssl rand -base64 32)"`. Keep that key: losing it logs everyone
   out and makes encrypted data unreadable. `chmod 600 .env`.
4. **Database container** (creates `DB_DATABASE` and `DB_USERNAME` on its first start):
    ```
    bash deploy/docker/dc.sh up -d --wait mysql
    ```
5. **Load the data.** On the **old server**, dump the database:
    ```
    mysqldump -u root -p --single-transaction --routines --triggers --no-tablespaces pmis_db > pmis_db.sql
    ```
    Copy it to this server (e.g. `D:\transfer\pmis_db.sql`), then **WSL**:
    ```
    sed -E 's/DEFINER=`[^`]+`@`[^`]+`//g' /mnt/d/transfer/pmis_db.sql > /tmp/pmis_db.sql   # old server users don't exist here
    bash deploy/docker/dc.sh exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < /tmp/pmis_db.sql
    rm /tmp/pmis_db.sql
    ```
    For **staging** this is a **copy** of production; use `http://` in `APP_URL`,
    `SESSION_SECURE_COOKIE=false`, and DMAS test folders (or blank DMAS credentials).
6. **Build and check before migrating** (pre-cutover checks, below):
    ```
    bash deploy/docker/dc.sh build app
    bash deploy/docker/dc.sh up -d
    bash deploy/docker/dc.sh exec -u www-data app php artisan migrate --pretend     # additive only?
    bash deploy/docker/dc.sh exec -u www-data app php artisan permissions:sync --dry-run
    ```
7. **Deploy**: `bash deploy/docker/deploy.sh --no-pull --sync-permissions`
8. **Start at boot** — copy `deploy\docker\windows\start-wsl.ps1` to a Windows
   folder (it must be readable before WSL starts), e.g.
   `\\wsl$\Ubuntu-24.04\opt\pmisv2\deploy\docker\windows\start-wsl.ps1` → `C:\pmisv2\start-wsl.ps1`. Then **PS**:
    ```
    powershell -ExecutionPolicy Bypass -File C:\pmisv2\start-wsl.ps1 -Register
    Start-ScheduledTask 'PMISv2 WSL'
    netsh interface portproxy show all       # 80 and 443 → the WSL IP
    ```
    Its log is `C:\ProgramData\pmisv2\start-wsl.log`.
9. **Backups** — **WSL** `sudo crontab -e`, add:
    ```
    0 2 * * * bash /opt/pmisv2/deploy/docker/backup-db.sh >> /var/log/pmisv2-backup.log 2>&1
    ```
    Run it once by hand (`sudo bash deploy/docker/backup-db.sh`) and restore that
    dump into a scratch database to test it.
10. **Check**:
    - `bash deploy/docker/dc.sh ps`: app (healthy), queue, scheduler, mysql (healthy) all up.
    - From another PC: `http://<hostname>/up` → 200. Sign in through HRIS, open a list,
      run one export and download it (proves the queue and the shared storage).
    - `bash deploy/docker/dc.sh exec -u www-data app php artisan schedule:list` shows the clean-up.
    - **Reboot the VM and do not sign in.** From another PC, `/up` must answer and an
      export must still work.

## C. Every deploy

```
cd /opt/pmisv2
bash deploy/docker/deploy.sh                      # git pull, build, migrate, restart
bash deploy/docker/deploy.sh --sync-permissions   # when permissions changed
```

It builds the new image, puts the site in maintenance mode, recreates the
containers (OPcache starts fresh, so no Apache restart), runs `migrate --force`,
restarts the queue and takes the site back up (also if a step fails).

After changing `.env` only: `bash deploy/docker/dc.sh up -d` (containers read it
when they are created; the entrypoint rebuilds the config cache).

**Planned Windows reboot** (patch day): a Windows restart kills the WSL VM
without shutting MySQL down cleanly (it recovers, but a clean stop is safer).
Before the reboot run `bash deploy/docker/dc.sh stop`. Containers stopped this way
stay stopped, so **after** the reboot run `bash deploy/docker/dc.sh start`.
An unplanned reboot needs nothing: the containers come back on their own.

## D. HTTPS

1. Put `server.crt` and `server.key` in `/etc/pmisv2/tls/` (WSL).
2. Dockerfile: change `a2enmod rewrite headers` to `a2enmod rewrite headers ssl`.
   `deploy/docker/apache-vhost.conf`: uncomment the `*:443` host. `compose.yaml`:
   uncomment `443:443` and add `- /etc/pmisv2/tls:/etc/ssl/pmisv2:ro` to the app volumes.
3. `.env`: `APP_URL=https://...`, `SESSION_SECURE_COOKIE=true`.
4. `bash deploy/docker/deploy.sh`.

## E. Cutover and rollback (Docker)

Cutover: announce a window, stop PMIS v1 on the old server (or make it
read-only), take the final dump there, load it here as in B.5 (into a fresh
database: `bash deploy/docker/dc.sh exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE pmis_db; CREATE DATABASE pmis_db"'`
first, after a backup), run `deploy.sh`, then point users at the PMISv2 hostname.

Rollback: PMIS v1 is untouched on the old server. If v2 has already taken
writes, dump this database (`backup-db.sh`) and load it into the old server
before pointing users back to v1. Opening MySQL to the old server instead
(uncomment `3306` in `compose.yaml`, add 3306 to the port proxy, and a firewall
rule for the old server's IP only) is possible but not set up by default.

## F. Troubleshooting (Docker)

- **Site unreachable after a reboot:** `Get-ScheduledTask 'PMISv2 WSL'` and its log
  `C:\ProgramData\pmisv2\start-wsl.log`; `netsh interface portproxy show all`; in WSL `bash deploy/docker/dc.sh ps`.
- **Logs:** `bash deploy/docker/dc.sh logs -f app` (Apache), `... logs queue`, and
  `bash deploy/docker/dc.sh exec app ls storage/logs` (Laravel).
- **Export stays "processing":** `bash deploy/docker/dc.sh logs queue`.
- **"APP_KEY is empty"** in the logs: set it in `.env`, then `dc.sh up -d`.
- **HRIS SSL error:** `HRIS_CA_FILE` must point at the PEM inside WSL; check
  `bash deploy/docker/dc.sh exec app curl -I https://hris.dohwv.net/api/`.
- **Client IPs in logs are all the same:** expected. The Windows port proxy forwards
  TCP, so Apache sees the proxy's address. Login throttling is per username + IP and still works.
- **Table not found after the import:** the MySQL volume was created without
  `--lower-case-table-names=1`. It can only be set on a new volume: back up,
  `dc.sh down`, `docker volume rm pmisv2_mysql-data`, start mysql again and re-import.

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

- **PHP 8.5** (Thread Safe x64 build for Apache) installed in Laragon (the project requires `^8.5`), with `pdo_mysql`, `mbstring`, `intl`, `zip`, `gd`, `fileinfo`, `openssl`, `curl` and `opcache` enabled. Set `upload_max_filesize`/`post_max_size` to at least 4M (DMAS PDFs go up to 3 MB). Point Apache's PHP at it.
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
