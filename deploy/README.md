# Deploying PMISv2 (Windows + Laragon)

Everything here uses placeholders (`pmis2.example.local`, `change-me`,
`C:\laragon\www\pmisv2`). Replace them on the server. Nothing in this folder
touches PMIS v1's code (the old Laravel 10 app).

> **Read [STAGING-REHEARSAL.md](STAGING-REHEARSAL.md) first.** PMISv2 now stores Manila time.
> One migration (`shift_stored_times_to_manila`) rewrites every datetime/timestamp column by
> +8 hours, so PMIS v1 must be **switched off for good before it runs**, and the old
> "v2 only adds, point users back to v1" rollback no longer holds after it. The rehearsal
> on a copy of the live database comes before any production deploy.

## What runs on the server

| Piece          | How                                                                                                                           |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Web            | Apache (Laragon) serving `public\` on **its own hostname** (`deploy/apache/pmisv2.conf`)                                      |
| Database       | The **same MySQL database as PMIS v1**. Migrations are additive, except the one-time Manila time shift (v1 must be off first) |
| Queue worker   | Windows service `pmisv2-queue` (exports run here)                                                                             |
| Scheduler      | Windows service `pmisv2-scheduler` (`schedule:work`, daily export clean-up)                                                   |
| SSR (optional) | Windows service `pmisv2-ssr`; leave `INERTIA_SSR_ENABLED=false` without it                                                    |
| Backups        | `deploy/scripts/backup-db.ps1` from Task Scheduler                                                                            |

Windows has no pcntl: `queue:work --timeout` is ignored, and a worker that exits
cleanly would stop a plain service. `deploy/scripts/run-worker.ps1` loops, so a
worker recycled by `--max-time`, `--memory` or `queue:restart` is simply started
again.

## Prerequisites (once)

- **PHP 8.5, x64, Thread Safe (TS)** installed in Laragon (the project requires `^8.5`; Apache loads PHP as a module, which needs the TS build, and PHP 8.5 is a VS17 build, so Apache must be a VS17 build too), with `pdo_mysql`, `mbstring`, `intl`, `zip`, `gd`, `fileinfo`, `openssl`, `curl`. Point Apache's PHP at it.
- Composer 2, Node 22+ (for `npm run build`; or build elsewhere and copy `public\build`).
- [WinSW](https://github.com/winsw/winsw/releases) executables.
- A hostname for PMISv2 (DNS or the hosts file), different from v1's.
- A MySQL user for PMISv2 with the same rights on the shared database that v1 uses.

## First install

1. Put the code in `C:\laragon\www\pmisv2` (git clone or copy).
2. `copy deploy\.env.production.example .env`, fill it in, then `php artisan key:generate`.
3. Add the Apache host (`deploy/apache/pmisv2.conf`) and restart Apache.
4. **Before touching the real database, rehearse on a copy** (see "Pre-cutover checks").
5. `.\deploy\scripts\deploy.ps1 -SyncPermissions` (add `-Ssr` if you use SSR).
6. Install the services, from an elevated PowerShell. Copy `WinSW.exe` to `deploy\winsw\pmisv2-queue.exe` and `pmisv2-scheduler.exe` (and `pmisv2-ssr.exe`), each next to its `.xml`, then:
    ```
    cd deploy\winsw
    .\pmisv2-queue.exe install;     .\pmisv2-queue.exe start
    .\pmisv2-scheduler.exe install; .\pmisv2-scheduler.exe start
    ```
7. Register the backup task (command in the header of `backup-db.ps1`).
8. Check `https://<host>/up` returns 200, sign in, open a list, and run one export (it must finish and download, which proves the worker is running).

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
- [ ] `php artisan migrate --pretend` shows only additive changes (new tables, columns or indexes; nothing dropped or renamed), plus the Manila shift, which prints no SQL (use `php artisan manila:preflight`).
- [ ] `php artisan permissions:sync` reports 0 missing (the 171 permission names match).
- [ ] `php artisan manila:preflight` is clean, and MySQL's default timezone is +08:00 (see STAGING-REHEARSAL.md, step 8).
- [ ] `APP_TIMEZONE=Asia/Manila` and `DB_TIMEZONE=+08:00` in `.env` (the data is stored in Manila time after the shift). **Not** UTC.
- [ ] PMIS v1 is off for good before the migration runs.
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

Rollback depends on whether the Manila shift migration has run:

- **Before it ran** (the deploy failed earlier): v1 is intact; point users back to v1 and stop the v2 services
  (`Stop-Service pmisv2-queue, pmisv2-scheduler`). The additive migrations can stay.
- **After it ran:** v1 would show every time 8 hours wrong, so do **not** just point users back to v1.
  Use path A (restore the pre-cutover backup; loses what was saved in v2) or path B
  (`php artisan migrate:rollback --step=1 --force` with v2 stopped; keeps v2's saves). Both are in
  STAGING-REHEARSAL.md, section F; rehearse path B on staging before relying on it.

## Troubleshooting

- **Blank page or old code after a deploy:** Apache was not restarted (OPcache).
- **Export stays "processing":** `Get-Service pmisv2-queue`; look at the WinSW log next to the `.exe` and `storage\logs`.
- **Everyone is logged out after enabling HTTPS:** `SESSION_SECURE_COOKIE=true` needs the site on HTTPS.
- **Pages fail with SSR on:** the SSR service is down, or `INERTIA_SSR_ENABLED=true` without it.
- **Worker out of memory:** it recycles at 512 MB; a full-year PMR export needs about 176 MB.
