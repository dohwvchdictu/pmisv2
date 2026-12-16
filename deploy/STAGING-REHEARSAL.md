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

## Staging server (fill in the blanks as you learn them)

| Item                         | Value                                                                                                                                                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Address                      | **192.168.79.168** (plain HTTP, no hostname; the older test deploy at `192.168.100.39/PMIS-TEST` is a different machine)                                                                                                                         |
| Web stack                    | **Laragon** (Apache + MySQL on Windows)                                                                                                                                                                                                          |
| PMISv2 URL                   | `http://192.168.79.168/` (Apache port 80)                                                                                                                                                                                                        |
| PMIS v1 copy                 | none on staging (step 3); the canary uses a real audit row from the live v1                                                                                                                                                                      |
| Laragon folder / version     | `C:\laragon` (Laragon terminal opens in `C:\laragon\www`)                                                                                                                                                                                        |
| PHP 8.5 folder               | `C:\laragon\bin\php\php-8.5.13-Win32-vs17-x64`: PHP 8.5.13, **ZTS (thread safe)**, x64. Checked 2026-12-16: bcmath, curl, fileinfo, gd, intl, mbstring, openssl, pdo_mysql, OPcache present; **`zip` missing**                                   |
| Apache                       | `C:\laragon\bin\apache\httpd-2.4.47-win64-VS16`: **VS16 build, from 2021: update to a current VS17 build** (see Part B). Not a Windows service; Laragon runs it                                                                                  |
| MySQL                        | Windows service **`MySQL80`** (MySQL 8.0, running). Laragon also has an unused `mysql-5.7.33` folder: do not use it (cannot load an 8.0 dump). Client tools: `C:\Program Files\MySQL\MySQL Server 8.0\bin` (confirm); port and user _to fill in_ |
| MySQL timezone gate (step 8) | **Passed on staging:** `@@global.time_zone` = `SYSTEM`, `@@system_time_zone` = Malay Peninsula Standard Time, `TIMEDIFF(NOW(), UTC_TIMESTAMP())` = `08:00:00`. Production must be checked separately                                             |
| Staging database name        | `pmis_stage` (placeholder; change if you prefer)                                                                                                                                                                                                 |
| v1 copy folder               | not used                                                                                                                                                                                                                                         |
| Backup folder                | `D:\backups\pmis-stage` (placeholder; confirm the drive exists)                                                                                                                                                                                  |
| Test DMAS folder / account   | _to fill in_                                                                                                                                                                                                                                     |

**What the IP-only setup means:**

- v1 and v2 share one address, and browser cookies are per address, not per port. They do not collide because their cookie
  names differ (`pmisv2_session` for v2; v1 uses Laravel's default). Do not change `SESSION_COOKIE` on either.
- There is no HTTPS, so in the staging `.env` use `APP_URL=http://192.168.79.168` and **`SESSION_SECURE_COOKIE=false`**
  (`true` would log everyone out on every page). Production with HTTPS sets it back to `true`.
- The Apache host for v2 is IP-based:
    ```
    <VirtualHost *:80>
        ServerName 192.168.79.168
        DocumentRoot "C:/laragon/www/pmisv2/public"
        <Directory "C:/laragon/www/pmisv2/public">
            AllowOverride All
            Require all granted
            Options -Indexes
        </Directory>
    </VirtualHost>
    ```
    The v1 copy does not use Apache (step 3). Restart Apache after editing the v2 host.
- Check from another PC on the network that `http://192.168.79.168/up` answers, and that the Windows firewall allows ports 80 and 8080.

---

## A. What this rehearsal changes compared with the old plan

| Old plan (`deploy/README.md`)                  | Now                                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `APP_TIMEZONE=UTC`, data stored in UTC         | `APP_TIMEZONE=Asia/Manila`, data stored in Manila time                                                 |
| Migrations are additive only                   | Additive, except the one-time +8 hours shift                                                           |
| Rollback: point users back to v1, v2 only adds | Not enough once the shift ran: v1 would show every time 8 hours wrong. Use rollback A or B (section F) |
| v1 and v2 can run side by side on the same DB  | Only until the shift. After it, PMIS v1 must stay off                                                  |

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
- Also needed: Composer 2, Node 22+, WinSW executables, and the MySQL client tools (`mysql`,
  `mysqldump`). On staging v1 and v2 are told apart by port and cookie name (see "Staging server");
  production should use its own hostname for PMISv2.

**Check:**

```
C:\laragon\bin\php\<php-8.5-folder>\php.exe -v
C:\laragon\bin\php\<php-8.5-folder>\php.exe -i | findstr /i "Thread Architecture"
```

**Expect:** `PHP 8.5.x`, `Thread Safety => enabled`, `Architecture => x64`.
**STOP** if it says `disabled` (NTS) while Apache loads PHP as a module, or the version is below 8.5.

Use that folder name as `-Php` when you run `deploy.ps1` (the script's default path is only a guess).

### Fixes needed on staging, found by the Step 0 check (2026-12-16)

| #   | Found                                                   | Why it matters                                                                                                                    | Fix                                                                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Node is **v14.16.1** (Laragon's old copy)               | The front-end build needs **Node 22 or newer** and fails on 14. `deploy.ps1` now stops early if Node is older than 22             | Install Node 22 LTS (x64 zip from nodejs.org). Easiest without touching Laragon: unzip to `C:\node22` and in the PowerShell window you deploy from run `$env:Path = "C:\node22;" + $env:Path`, then `node -v` must say `v22...`                                                                                   |
| 2   | PHP extension **`zip` is missing**                      | Excel exports (PhpSpreadsheet) and Composer need it                                                                               | In `C:\laragon\bin\php\php-8.5.13-Win32-vs17-x64\php.ini` remove the `;` in front of `extension=zip`, restart Apache, check `php -m \| findstr zip`                                                                                                                                                               |
| 3   | Apache is **2.4.47, VS16** (2021)                       | PHP 8.5's Apache module is a VS17 build; an old VS16 Apache may refuse to load it, and 2.4.47 has years of security fixes missing | Download a current **Apache Lounge VS17** x64 build, unzip it as a new folder in `C:\laragon\bin\apache\`, and select it in Laragon (Menu, Apache, Version). Then start Apache with PHP 8.5.13 selected. Check `http://192.168.79.168/` answers, and a `phpinfo()` page shows PHP 8.5.13 and "Apache 2.0 Handler" |
| 4   | There is **no Apache Windows service** (only `MySQL80`) | `deploy.ps1` used to fail at its last step. It now warns instead                                                                  | After every deploy, restart Apache from the Laragon menu (this is what clears OPcache)                                                                                                                                                                                                                            |
| 5   | The running database is **MySQL80**, not Laragon's 5.7  | The scripts assume `C:\laragon\bin\mysql\mysql-8.0\bin`; that folder does not exist here                                          | Use `C:\Program Files\MySQL\MySQL Server 8.0\bin` (confirm), and pass `-MysqlBin "<that folder>"` to `backup-db.ps1`. Never start Laragon's own MySQL 5.7 on the same port                                                                                                                                        |

Not seen yet: `composer --version`, the scheduled-task check, and the MySQL port, user and bin folder.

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

3. **No v1 copy on staging (decided 2026-12-16).** Staging only needs v2 and the database copy.
   Apache's PHP module can load one PHP version only (v2 needs 8.5), so a second v1 app would need its
   own PHP and server just to make one test edit. The "did the times survive" check uses an existing
   audit row instead (step 5). If you ever want a v1 copy anyway: clone `dohwvchdictu/PMIS` (`main`)
   into its own folder, `composer install --no-dev` with an 8.3 PHP, point its `.env` at `pmis_stage`
   (never the live database), and run it with `php -S 0.0.0.0:8080 -t public` on that PHP.

4. **Staging copy of PMISv2:** clone it straight from GitHub (the `main` branch, which has the CI fixes):
   `cd C:\laragon\www; git clone git@github.com:dohwvchdictu/pmisv2.git pmisv2; cd pmisv2; git checkout main; git log -1 --oneline`.
   **Expect** the latest `main` commit (`1331728 Merge pull request #2 ...` or newer).
   Then `copy deploy\.env.production.example .env`, fill it in, then:
    - `DB_DATABASE=pmis_stage`, `APP_TIMEZONE=Asia/Manila`, `DB_TIMEZONE=+08:00`
    - `DMAS_*`: a **test** DMAS folder or account (see step 28), never the live folders
    - `APP_URL=http://192.168.79.168` and `SESSION_SECURE_COOKIE=false` (no HTTPS on staging)
      `php artisan key:generate`. Add the IP-based Apache host from the "Staging server" section above and restart Apache.
      **Do not run `deploy.ps1` yet.**

---

## D. Part 2: the pre-flight (read-only; still no v2 migration)

5. **Pick the canary: one real audit row, as the live v1 shows it** (the check that does not depend on
   any server setting). Do this in the **live PMIS v1**, read-only, right after taking the dump:
   open v1's **Audit Trail**, choose one recent entry, and write down its **ID** and the **time it shows**
   (v1 converts that screen to Manila time), for example `ID 50091, 2026-12-15 13:40`.
   The entry must be older than the dump, so it exists in the copy. If v1 does not show the ID in the
   list, open the entry: the ID is at the end of its address.
   After the shift, `manila:verify` checks that this exact row is stored at that time.
   **Sanity check:** the time v1 shows for an entry you just made yourself should match your clock.
   **STOP** if it does not: v1 is not showing Manila time, and the check below would prove nothing.

6. **Switch PMIS v1 off.** On staging there is no v1 to stop (step 3). On **production** this is the real step:
   stop v1's web site and anything else that writes. v1 has no queue worker or scheduled commands of its own
   (`QUEUE_CONNECTION=sync`, empty scheduler), but check nothing else writes:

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
    would end up 8 hours too far. Do not run the migration; the migration itself also refuses (on a
    database that holds data; an empty database, such as a CI or test one, has nothing to shift and passes).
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
    .\deploy\scripts\deploy.ps1 -Php C:\laragon\bin\php\php-8.5.13-Win32-vs17-x64\php.exe -ExpectDatabase pmis_stage -SyncPermissions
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
    php artisan manila:verify D:\backups\pmis-stage\manila-baseline.json --canary="2026-12-15 13:40" --canary-id=50091
    ```

    Use the time and ID you wrote down in step 5.
    **Expect:** marker ran once; samples exactly +8 hours; NULLs stayed NULL; row counts unchanged;
    `Canary: audit row 50091 is stored at ..., which is ... as the live v1 Audit Trail shows it`; `RESULT: all checks passed`.
    **STOP** (exit code 1): any failure. If the canary says the row is 8 hours later, the shift ran
    twice or the server is not on +08:00; if 8 hours earlier, the shift did not apply to audits.
    Do not open the system; use rollback A or B.

17. **Compare the same screens as in v1** (open PMISv2 and the Audit Trail):
    - the canary row: v2's Audit Trail shows entry 50091 (your ID) at the **same clock time** v1 showed in step 5
    - the PMU list: the forwarded and received times, and the PMU edit date
    - the Supply list: forwarded time
    - the MOP forward dialog default time and "Forwarded at"
    - the Procurements, MOP and BAC-approved lists: **Last Updated** shows today's date for something edited this morning
    - Audit Trail tabs: **Today** includes the entry you create by saving something now
    - the Supply edit header "Date Forwarded": the same day as the list's forwarded time. The migration also moves
      `supplies.date_forwarded` to the Manila day for rows that held the UTC day of their latest forward (on the
      dev copy 28 of 30 mismatches); the few rows that differ for other reasons are v1 data and are left alone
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
3. Bring PMIS v1 back up (on production; there is no v1 on staging).
4. v2 must stay down (or be set to `APP_TIMEZONE=UTC`) until you shift again. Otherwise it would write Manila time into UTC data.

**Already tried once on the dev copy (2026-12-15):** `migrate:rollback --step=1` brought every sampled value back
exactly to the pre-shift baseline (420 values, 0 differences), including the supply dates, and a second
`migrate` shifted it again and passed the +8 hour check. That dev copy had no saves made in v2 in between, so the
"keeps v2's saves" part is still unproven.

**Rehearse path B on staging** (there is no v1 to open, so the check is done against the data):
after step 17, make one more save in v2 and note its clock time and the new audit row's ID; do path B steps 1-2; then run

```
php artisan manila:verify D:\backups\pmis-stage\manila-baseline.json --reverted
```

**Expect:** `Marker: gone`, `Samples: N values are exactly +0 hours` (every value is back to what the step 11 baseline
recorded), counts unchanged. Then check the save you made in v2: its audit row (`SELECT id, created_at FROM audits WHERE id = <id>;`)
must now be stored **8 hours earlier** than the clock time you noted (that is the UTC v1 would write). Then run `deploy.ps1`
again (the migration shifts again, because the marker was removed) and rerun step 16.
**STOP:** the new save is not exactly 8 hours earlier, or samples differ. Then path B is not safe for this database and only
path A is allowed in production.

---

## G. Part 4: v1 to v2 review (check each item on staging)

| #   | Item                          | How to check                                                                                                                                                                        | Expect                                                                                                                                                                  |
| --- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Users and roles               | Sign in through HRIS with 3 real accounts: an admin, an encoder, a viewer. Matching is by `users.hris_id` (HRIS employee id); a first sign-in of an unlinked account creates a user | Each lands on the existing user row with the correct roles. No duplicate user rows (`SELECT hris_id, COUNT(*) FROM users GROUP BY hris_id HAVING COUNT(*)>1;` is empty) |
| 2   | Local (non-HRIS) accounts     | Accounts with `hris_id IS NULL` may use their local password                                                                                                                        | They can still sign in                                                                                                                                                  |
| 3   | HRIS from the server          | HRIS CA trusted by PHP (`php.ini`); `HRIS_SESSION_MODE=session`                                                                                                                     | Sign-in works; keep `session` mode until the refresh API is confirmed                                                                                                   |
| 4   | Permissions                   | `php artisan permissions:sync --dry-run`                                                                                                                                            | 171 in catalog, 171 in database, 0 missing                                                                                                                              |
| 5   | Attachments                   | v1 stores **links** (DMAS URLs, Google Drive links) in `filepath` / `google_drive_link`, not local files. Open 3 old BAC-approved PR attachments and 3 PMU PO/NTP links from v2     | They open. v2 uses the same DMAS roots (`DMAS_APPROVED_PR_ROOT`, `DMAS_PMU_ROOT`)                                                                                       |
| 6   | DMAS uploads                  | v2 uploads to DMAS                                                                                                                                                                  | Staging uses a **test** DMAS folder or account. Record every test upload and delete it afterwards                                                                       |
| 7   | Encryption                    | v1 has no encrypted casts or `Crypt::` use (checked 2026-12-15)                                                                                                                     | v2 does not need v1's `APP_KEY`. Staging gets a new key                                                                                                                 |
| 8   | Sessions                      | v1 used file sessions; v2 uses the database sessions table                                                                                                                          | Everyone signs in again once at cutover; tell the users                                                                                                                 |
| 9   | Other readers of the database | DTISV2 has no reference to PMIS (checked 2026-12-15). Ask who else reads `pmis_db`: reports, Excel/BI links, scripts, backup restores elsewhere                                     | Each one is listed, and knows it will see Manila times from the cutover                                                                                                 |
| 10  | Exports                       | Run one export of each kind (PMR, BAC PRs Received, Users)                                                                                                                          | It finishes and downloads (proves the queue worker runs); times in the file are Manila                                                                                  |
| 11  | URLs                          | v1 bookmarks and links                                                                                                                                                              | Decide how users reach v2 (hostname swap or announcement)                                                                                                               |
| 12  | OPcache                       | After deploy, Apache was restarted (`deploy.ps1` does it)                                                                                                                           | No stale code or blank page                                                                                                                                             |
| 13  | HTTPS                         | `SESSION_SECURE_COOKIE=true` needs HTTPS                                                                                                                                            | Sign-in keeps the user logged in                                                                                                                                        |
| 14  | Pilot                         | 3-5 real users do their normal work for a day                                                                                                                                       | They accept the screens; list their complaints                                                                                                                          |
| 15  | Parity                        | Open `docs/mop-parity.md` and `docs/v1-quirks.md`; spot-check 5 v1 workflows end to end                                                                                             | Same result as v1 (v1 quirks are kept on purpose)                                                                                                                       |
| 16  | Health                        | `https://<host>/up` returns 200; `storage\logs` has no errors after the pilot                                                                                                       | Clean                                                                                                                                                                   |

---

## H. Time log (fill in on staging)

| Step                                  | Minutes |
| ------------------------------------- | ------- |
| 1-2 dump and load                     |         |
| 7 backup and restore test             |         |
| 9 preflight                           |         |
| 11 baseline                           |         |
| 14 deploy (of which the migration)    |         |
| 16-17 verify and screens              |         |
| Rollback path B, and the second shift |         |
| **Total window needed in production** |         |

---

## I. Go / no-go for production

All of these must be true:

- [ ] Staging rehearsal finished with no STOP, on a copy made from a **fresh** production dump.
- [ ] `manila:verify` passed with a canary, and the same screens matched in the browser.
- [ ] Rollback path B was rehearsed (`manila:verify --reverted` passed and a v2 save came back exactly 8 hours earlier); otherwise only path A is allowed.
- [ ] On production: timezone gate (step 8) gives `08:00:00`; `manila:preflight` clean; the hour table reviewed.
- [ ] A production backup exists **and a restore of it was tested**.
- [ ] PMIS v1 is switched off for good (web, tasks, anything that writes) **before** the migration; its URL is announced.
- [ ] The production `.env` has `APP_TIMEZONE=Asia/Manila` and `DB_TIMEZONE=+08:00`.
- [ ] PHP 8.5 **Thread Safe** x64 is installed in Laragon, with the Apache VS17 module and the HRIS CA.
- [ ] Queue and scheduler services run; one export completed.
- [ ] A pilot group accepted the screens; other readers of the database were told.
- [ ] Window announced, with the time measured in section H plus a margin.
- [ ] Someone owns the rollback decision and knows both paths.

On production, pick the canary audit row from v1's Audit Trail (step 5) right before switching v1 off, note its ID and the
time v1 shows, and use both in `manila:verify --canary=... --canary-id=...`.
