# Staging rehearsal: PMIS v1 to PMISv2 on a copy of the live database

Run this on **staging first**, on a **fresh copy** of the production database. Production
repeats the same steps later. Every step has a command, what you must see, and a **STOP**
condition. If a STOP happens, do not continue; write down what you saw.

> **The one rule:** the migration `2026_12_15_100000_shift_stored_times_to_manila` rewrites
> every datetime/timestamp column (+8 hours). `deploy.ps1` runs it automatically. Run
> `deploy.ps1` against the live database while PMIS v1 is still up, and v1 shows every time
> 8 hours wrong. Always confirm which database you are on first (step 12).

Time every step (table at the end) so the production window can be sized.

---

## A. What this rehearsal changes compared with the old plan

| Old plan (`deploy/README.md`) | Now |
| --- | --- |
| `APP_TIMEZONE=UTC`, data stored in UTC | `APP_TIMEZONE=Asia/Manila`, data stored in Manila time |
| Migrations are additive only | Additive, except the one-time +8 hours shift |
| Rollback: point users back to v1, v2 only adds | Not enough once the shift ran: v1 would show every time 8 hours wrong. Use rollback A or B (section F) |
| v1 and v2 can run side by side on the same DB | Only until the shift. After it, PMIS v1 must stay off |

---

## B. Prerequisites on the staging server (once)

### PHP: version and build

- **PHP 8.5, x64, Thread Safe (TS), Visual C++ 2022 (VS17) build.** The project requires `^8.5`
  (`composer.json`). Laragon runs PHP inside Apache as a module (`mod_php`), and the Apache
  module only exists for the **Thread Safe** build. Use **NTS** only if you run PHP through
  FastCGI or Nginx; for Laragon + Apache use TS.
- Developer machines here run Herd's NTS build. That is fine for development; the code behaves
  the same.
- The queue and scheduler Windows services run `php.exe` from the same Laragon folder
  (the TS command-line binary works).
- The PHP 8.5 module is built with VS17, so Apache must be a **VS17 build** too. Check:
  `C:\laragon\bin\apache\<version>\bin\httpd.exe -V` shows "Server built ... VS17" (Apache Lounge
  builds). If it says VS16, update Apache first or the module will not load.
- Required extensions (in the active `php.ini`): `pdo_mysql`, `mbstring`, `intl`, `zip`, `gd`,
  `fileinfo`, `openssl`, `curl`, `bcmath`, `ctype`, `dom`, `xml`, `tokenizer`, `opcache`.
- `php.ini` must trust the HRIS certificate authority (`curl.cainfo` and `openssl.cafile`), or
  HRIS sign-in fails on the server.
- Also needed: Composer 2, Node 22+, WinSW executables, MySQL client tools (`mysql`,
  `mysqldump`), and a **different hostname** for PMISv2 than v1.

**Check:**
```
C:\laragon\bin\php\<php-8.5-folder>\php.exe -v
C:\laragon\bin\php\<php-8.5-folder>\php.exe -i | findstr /i "Thread Architecture"
```
**Expect:** `PHP 8.5.x`, `Thread Safety => enabled`, `Architecture => x64`.
**STOP** if it says `disabled` (NTS) while Apache loads PHP as a module, or the version is below 8.5.

Use that folder name as `-Php` when you run `deploy.ps1` (the script's default path is only a guess).

---

## C. Part 1: build the staging copy (nothing here touches production)

1. **Take a fresh dump of the production database** from the live server (read-only):
   ```
   mysqldump --single-transaction --routines --triggers --events -u <user> -p pmis_db > D:\backups\pmis\pmis_db_for_staging.sql
   ```
   **Expect:** a file of tens of MB, last line `-- Dump completed on ...`.
   **STOP:** no "Dump completed" line. **Never** use a dump from `pmisv2_dev` (already shifted).

2. **Create a new, separate database on staging and load the dump:**
   ```
   mysql -u root -p -e "CREATE DATABASE pmis_stage CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
   mysql -u root -p pmis_stage < D:\backups\pmis\pmis_db_for_staging.sql
   ```
   **Expect:** no errors. **STOP** on any error.

3. **Staging copy of PMIS v1** (a separate code folder on the staging server, **not** the frozen
   `C:\Users\DOH\Herd\PMIS`): point its `.env` `DB_DATABASE` to `pmis_stage`, serve it on its
   own staging hostname. Open it and sign in.
   **Expect:** v1 works against the copy. **STOP:** v1's `.env` still points at the live database.

4. **Staging copy of PMISv2:** put the code in `C:\laragon\www\pmisv2` (git clone or copy),
   `copy deploy\.env.production.example .env`, fill it in, then:
   - `DB_DATABASE=pmis_stage`, `APP_TIMEZONE=Asia/Manila`, `DB_TIMEZONE=+08:00`
   - `DMAS_*`: a **test** DMAS folder or account (see step 28), never the live folders
   - a staging `APP_URL` and hostname
   `php artisan key:generate`. Add the Apache host from `deploy/apache/pmisv2.conf` and restart Apache.
   **Do not run `deploy.ps1` yet.**

---

## D. Part 2: the pre-flight (read-only; still no v2 migration)

5. **Make the canary change in v1** (the check that does not depend on any server setting).
   While v1 on staging is still running: sign in, edit one PR (any save), and **write down the
   Manila clock time** to the minute (for example `15:42`). Then open v1's **Audit Trail**
   and note the time it shows for that edit.
   **Expect:** the Audit Trail time matches your clock (v1 converts that screen to Manila).
   **STOP** if it is off: the staging clock or timezone is wrong; fix before going on.

6. **Switch PMIS v1 off.** Stop the v1 staging site (disable its Apache host or Laragon site and
   restart Apache). v1 has no queue worker or scheduled commands of its own (`QUEUE_CONNECTION=sync`,
   empty scheduler), but check nothing else writes:
   ```
   schtasks /Query /FO LIST /V | findstr /i "pmis artisan"
   Get-Service | Where-Object Name -match "pmis"
   ```
   **Expect:** no v1 task or service. Opening the v1 staging URL fails.
   **STOP:** anything from v1 can still write to `pmis_stage`. If it writes after the shift, UTC ends
   up in Manila data and the rows cannot be told apart.

7. **Back up the staging copy and test the restore:**
   ```
   .\deploy\scripts\backup-db.ps1 -ProjectDir C:\laragon\www\pmisv2 -BackupDir D:\backups\pmis-stage
   mysql -u root -p -e "CREATE DATABASE pmis_stage_restoretest CHARACTER SET utf8mb4"
   mysql -u root -p pmis_stage_restoretest < D:\backups\pmis-stage\<the-file>.sql
   ```
   Compare exact counts: `SELECT COUNT(*) FROM procurements;` (and `audits`, `pmus`, `pr_lot_prstage`) in both.
   **Expect:** identical counts. **STOP:** any difference. Then drop the test database.

8. **Timezone gate** on the MySQL server itself (the shift is only right if v1 ran on +08:00):
   ```
   mysql -u root -p -e "SELECT @@global.time_zone, @@system_time_zone, TIMEDIFF(NOW(), UTC_TIMESTAMP());"
   ```
   **Expect:** `TIMEDIFF` = `08:00:00`.
   **STOP:** anything else (for example `00:00:00`). With a UTC server, the `timestamp` columns
   would end up 8 hours too far. Do not run the migration; the migration itself also refuses.
   Also confirm v1's frozen config has no timezone override (read-only):
   ```
   findstr /n "timezone time_zone" <v1 folder>\config\database.php
   findstr /n "TIMEZONE" <v1 folder>\.env
   ```
   **Expect:** no `timezone` key in `database.php`; `APP_TIMEZONE` and `DB_TIMEZONE` only as
   comments (`# ...`). **STOP:** v1 sets its own timezone: report it.

9. **Run the preflight** (read-only; prints the database it is on, the checks and a per-column
   hour table):
   ```
   php artisan manila:preflight
   ```
   **Expect:** `Database: pmis_stage`, `Marker: not shifted yet`, `Server default timezone is +08:00`,
   `Engines: every table is InnoDB`, triggers/routines/events/views none, and every big table
   (`audits`, `procurements`, `pr_*`, `pmus`, `pmu_po`, `supplies`) marked `utc-like`.
   Small lookup tables (`permissions`, `roles`, `bidding_status`) looking mixed is normal.
   **STOP** (exit code 1): any red line. Also **STOP** if a big table is `MANILA-LIKE?` or `MIXED?`.
   **Rerun this on every database you migrate:** dev and production can differ.

10. **Permissions and Mode of Procurement tables:**
    ```
    php artisan permissions:sync --dry-run
    mysql -u root -p pmis_stage -e "SELECT (SELECT COUNT(*) FROM mop_groups) g, (SELECT COUNT(*) FROM mops) m;"
    ```
    **Expect:** `Missing: 0`, `super_admin lacks: 0`, `g=0 m=0`.
    **STOP:** `mop_groups` or `mops` has rows (v2 skips the v1 page that writes them).

11. **Take the baseline** (read-only snapshot of counts and sample times):
    ```
    php artisan manila:baseline D:\backups\pmis-stage\manila-baseline.json
    ```
    **Expect:** `Wrote ...: N tables counted, ~900 sample rows`. It refuses to overwrite an existing file.

12. **Last check before the change: which database are you on?**
    ```
    php artisan tinker --execute="echo DB::scalar('select database()');"
    ```
    **Expect:** `pmis_stage`. **STOP:** anything else, especially the live database name.

---

## E. Part 3: the update

13. **Dry look at the migrations:**
    ```
    php artisan migrate:status
    php artisan migrate --pretend
    ```
    **Expect:** the pending v2 migrations (up to 8): cache, jobs, sessions/password reset, exports,
    supply_po columns, report indexes, hris_sessions, and the Manila shift. Everything except the
    shift only creates tables, columns or indexes. (`--pretend` prints no SQL for the shift because it
    runs no SELECTs; step 9 is how you see it.)
    **STOP:** any other migration that drops, renames or alters existing columns.

14. **Deploy:**
    ```
    .\deploy\scripts\deploy.ps1 -Php C:\laragon\bin\php\<php-8.5-folder>\php.exe -SyncPermissions
    ```
    **Expect:** every step runs; `Deployed. Check /up and sign in.`; the migration line
    `shift_stored_times_to_manila ... DONE` (takes seconds).
    **STOP:** any failure. Keep the site in maintenance mode and use rollback A or B.

15. **Install and start the services** (first install only), from an elevated PowerShell, with
    `WinSW.exe` copied next to each `.xml` as in `deploy/README.md`:
    ```
    cd deploy\winsw
    .\pmisv2-queue.exe install;     .\pmisv2-queue.exe start
    .\pmisv2-scheduler.exe install; .\pmisv2-scheduler.exe start
    Get-Service pmisv2-*
    ```
    **Expect:** both `Running`.

16. **Verify against the baseline** (read-only):
    ```
    php artisan manila:verify D:\backups\pmis-stage\manila-baseline.json --canary="2026-12-15 15:42"
    ```
    Use the clock time you wrote down in step 5.
    **Expect:** marker ran once; samples exactly +8 hours; NULLs stayed NULL; row counts unchanged;
    `Canary: ... audit row(s) within 3 minutes ... shows its Manila clock time`; `RESULT: all checks passed`.
    **STOP** (exit code 1): any failure. If the canary says the time is 8 hours later, the shift ran
    twice or the server is not on +08:00. Do not open the system; use rollback A or B.

17. **Compare the same screens as in v1** (open PMISv2 and the Audit Trail):
    - the canary edit: Audit Trail shows the **same clock time** you noted in step 5
    - the PMU list: the forwarded and received times, and the PMU edit date
    - the Supply list: forwarded time
    - the MOP forward dialog default time and "Forwarded at"
    - the Procurements, MOP and BAC-approved lists: **Last Updated** shows today's date for something edited this morning
    - Audit Trail tabs: **Today** includes the canary edit
    - save a new forward or receive now: it must show the clock time you typed, and
      `SELECT date_forwarded FROM pmus ORDER BY id DESC LIMIT 1;` must show the same clock time
    **STOP:** any time that is 8 hours off, or a date that is one day off.

---

## F. Rollback (rehearse path B on staging)

**Path A, restore the backup** (always works; loses anything saved in v2 since the backup):
1. Stop v2: `Stop-Service pmisv2-queue, pmisv2-scheduler`; `php artisan down`.
2. `mysql -u root -p -e "DROP DATABASE pmis_stage; CREATE DATABASE pmis_stage CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"`
3. `mysql -u root -p pmis_stage < D:\backups\pmis-stage\<the-file>.sql`
4. Bring v1 back up.

**Path B, reverse the shift** (keeps what was saved in v2: every v2 save is Manila time, so
subtracting 8 hours turns it back into UTC):
1. Stop v2 first: `Stop-Service pmisv2-queue, pmisv2-scheduler`; `php artisan down`. Nothing may write during the rollback.
2. `php artisan migrate:rollback --step=1 --force` (reverses the shift and removes the marker table).
3. Bring PMIS v1 back up.
4. v2 must stay down (or be set to `APP_TIMEZONE=UTC`) until you shift again. Otherwise it would write Manila time into UTC data.

**Rehearse path B on staging:** after step 17, make one more save in v2 and note its clock time; do path B steps 1-3; open
v1 and check that the same save shows the right time in v1's Audit Trail; then run `deploy.ps1` again
(the migration shifts again, because the marker was removed) and rerun step 16.
**Expect:** v1 shows the time you noted; the second shift passes `manila:verify` against a new baseline.
**STOP:** v1 shows the save 8 hours off. Then path B is not safe for this database and only path A
is allowed in production.

---

## G. Part 4: v1 to v2 review (check each item on staging)

| # | Item | How to check | Expect |
| --- | --- | --- | --- |
| 1 | Users and roles | Sign in through HRIS with 3 real accounts: an admin, an encoder, a viewer. Matching is by `users.hris_id` (HRIS employee id); a first sign-in of an unlinked account creates a user | Each lands on the existing user row with the correct roles. No duplicate user rows (`SELECT hris_id, COUNT(*) FROM users GROUP BY hris_id HAVING COUNT(*)>1;` is empty) |
| 2 | Local (non-HRIS) accounts | Accounts with `hris_id IS NULL` may use their local password | They can still sign in |
| 3 | HRIS from the server | HRIS CA trusted by PHP (`php.ini`); `HRIS_SESSION_MODE=session` | Sign-in works; keep `session` mode until the refresh API is confirmed |
| 4 | Permissions | `php artisan permissions:sync --dry-run` | 171 in catalog, 171 in database, 0 missing |
| 5 | Attachments | v1 stores **links** (DMAS URLs, Google Drive links) in `filepath` / `google_drive_link`, not local files. Open 3 old BAC-approved PR attachments and 3 PMU PO/NTP links from v2 | They open. v2 uses the same DMAS roots (`DMAS_APPROVED_PR_ROOT`, `DMAS_PMU_ROOT`) |
| 6 | DMAS uploads | v2 uploads to DMAS | Staging uses a **test** DMAS folder or account. Record every test upload and delete it afterwards |
| 7 | Encryption | v1 has no encrypted casts or `Crypt::` use (checked 2026-12-15) | v2 does not need v1's `APP_KEY`. Staging gets a new key |
| 8 | Sessions | v1 used file sessions; v2 uses the database sessions table | Everyone signs in again once at cutover; tell the users |
| 9 | Other readers of the database | DTISV2 has no reference to PMIS (checked 2026-12-15). Ask who else reads `pmis_db`: reports, Excel/BI links, scripts, backup restores elsewhere | Each one is listed, and knows it will see Manila times from the cutover |
| 10 | Exports | Run one export of each kind (PMR, BAC PRs Received, Users) | It finishes and downloads (proves the queue worker runs); times in the file are Manila |
| 11 | URLs | v1 bookmarks and links | Decide how users reach v2 (hostname swap or announcement) |
| 12 | OPcache | After deploy, Apache was restarted (`deploy.ps1` does it) | No stale code or blank page |
| 13 | HTTPS | `SESSION_SECURE_COOKIE=true` needs HTTPS | Sign-in keeps the user logged in |
| 14 | Pilot | 3-5 real users do their normal work for a day | They accept the screens; list their complaints |
| 15 | Parity | Open `docs/mop-parity.md` and `docs/v1-quirks.md`; spot-check 5 v1 workflows end to end | Same result as v1 (v1 quirks are kept on purpose) |
| 16 | Health | `https://<host>/up` returns 200; `storage\logs` has no errors after the pilot | Clean |

---

## H. Time log (fill in on staging)

| Step | Minutes |
| --- | --- |
| 1-2 dump and load | |
| 7 backup and restore test | |
| 9 preflight | |
| 11 baseline | |
| 14 deploy (of which the migration) | |
| 16-17 verify and screens | |
| Rollback path B, and the second shift | |
| **Total window needed in production** | |

---

## I. Go / no-go for production

All of these must be true:

- [ ] Staging rehearsal finished with no STOP, on a copy made from a **fresh** production dump.
- [ ] `manila:verify` passed with a canary, and the same screens matched in the browser.
- [ ] Rollback path B was rehearsed and gave the right time in v1 (otherwise only path A is allowed).
- [ ] On production: timezone gate (step 8) gives `08:00:00`; `manila:preflight` clean; the hour table reviewed.
- [ ] A production backup exists **and a restore of it was tested**.
- [ ] PMIS v1 is switched off for good (web, tasks, anything that writes) **before** the migration; its URL is announced.
- [ ] The production `.env` has `APP_TIMEZONE=Asia/Manila` and `DB_TIMEZONE=+08:00`.
- [ ] PHP 8.5 **Thread Safe** x64 is installed in Laragon, with the Apache VS17 module and the HRIS CA.
- [ ] Queue and scheduler services run; one export completed.
- [ ] A pilot group accepted the screens; other readers of the database were told.
- [ ] Window announced, with the time measured in section H plus a margin.
- [ ] Someone owns the rollback decision and knows both paths.

On production, make the canary edit in v1 as the **last real action** before switching it off, note the
Manila clock time, and use it in `manila:verify`.
