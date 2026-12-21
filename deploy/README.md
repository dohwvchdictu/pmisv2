# Deploying PMISv2 (Windows + Laragon)

Everything here uses placeholders (`pmis2.example.local`, `change-me`,
`C:\laragon\www\pmisv2`). Replace them on the server. Nothing in this folder
touches PMIS v1 (the old Laravel 10 app), which stays as the rollback.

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
