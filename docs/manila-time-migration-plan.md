# Plan: store all timestamps in Manila time (for review, nothing has been run)

Status: **draft for review.** No code, config or data has been changed for this plan.

## 1. Goal and decision gate

Today the database holds UTC for moments (`datetime`/`timestamp`) and the app converts to Manila for display and back on save. The goal is to store Manila wall-clock time, set `APP_TIMEZONE=Asia/Manila`, and delete the conversions.

**Precondition (confirmed by you):** PMIS v1 is switched off for good before the migration runs, and v2 is the only user of the live database. If anything else still reads or writes these tables (reports, BI tools, scripts), stop and list it first.

Manila has no daylight saving, so the shift is a flat +8 hours with no ambiguous or missing hours.

## 2. What I found in the current database (`pmisv2_dev`)

| Finding                                               | Detail                                                                                                                                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `datetime` columns (6)                                | `pmus.date_forwarded`, `pmus.date_received`, `pr_item_prstage.actual_date_forwarded`, `pr_lot_prstage.actual_date_forwarded`, `supply_po.date_forwarded_to_budget`, `supply_po.date_received_from_end_user`                          |
| `timestamp` columns (112)                             | across 49 tables: 48 `created_at`, 47 `updated_at`, 7 `deleted_at`, plus `remark_history` (2), `started_at`, `finished_at`, `failed_at`, `refreshed_at`, `expires_at`, `last_used_at`, `forwarded_to_supply_at`, `email_verified_at` |
| Left alone                                            | plain `date` columns (39, no timezone), integer columns (`jobs.*`, `job_batches.*`), `procurements.date_needed` (free text)                                                                                                          |
| Biggest tables                                        | `audits` 48,848 rows, `pr_lot_prstage` 10,420 rows; the rest are small, so the data change takes seconds                                                                                                                             |
| Zero or pre-1971 values                               | none in any datetime/timestamp column                                                                                                                                                                                                |
| Timestamps inside `audits.old_values/new_values` JSON | none in a 2,000-row sample, so the JSON does not need converting                                                                                                                                                                     |
| `ON UPDATE CURRENT_TIMESTAMP`                         | none; only `failed_jobs.failed_at` has a `CURRENT_TIMESTAMP` default                                                                                                                                                                 |
| MySQL timezone                                        | `@@system_time_zone` is "Malay Peninsula Standard Time" (UTC+8); the Laravel connection sets no `timezone` (`config('database.connections.mysql.timezone')` is null), so the session timezone follows the server                     |

**Why the MySQL finding matters:** `timestamp` columns are converted by the session timezone and `datetime` columns are not. Today the app writes UTC text and MySQL stores and returns that same text, so the round trip is consistent as long as the server timezone never changes. The plan must not depend on that, so it pins the session timezone (step 4.1) and shifts the stored text with plain arithmetic.

**Must be checked on the production server before anything else:** its `time_zone` and `system_time_zone`. The dev machine says +08:00. If production differs, tell me before continuing; the plan below still works but the pin value and checks change.

## 3. Approach for the data

- Use raw SQL, never Eloquent. Eloquent would bump `updated_at` and write audit rows for every record.
- For each of the 118 columns: `UPDATE t SET col = col + INTERVAL 8 HOUR WHERE col IS NOT NULL`.
    - This is wall-clock arithmetic, so it does not need MySQL timezone tables (Windows MySQL often lacks them, which makes `CONVERT_TZ` with named zones return NULL) and does not depend on the session timezone.
- Generate the column list from `information_schema` at run time (all `datetime` and `timestamp` columns in the schema), so a column added since this plan was written is not missed. Exclude a small named skip list, if any, after you review the list.
- A table-level guard stops a second run, which would shift everything another 8 hours: a one-row marker table (`manila_time_migration`) written in the same transaction as the updates, with a check at the start.
- Run inside one transaction per table; InnoDB makes each table's update all-or-nothing.
- Implemented as a Laravel migration. `down()` reverses with `- INTERVAL 8 HOUR` and is only safe if no new data was written after the migration; the real rollback is restoring the backup.

## 4. Code and config changes (same release as the data change)

### 4.1 Config

- `.env` and `.env.example`: `APP_TIMEZONE=Asia/Manila`.
- `config/database.php`, `mysql` connection: add `'timezone' => '+08:00'` so the session timezone no longer depends on the server.
- Check `phpunit.xml` / test setup for a timezone setting; tests currently assume UTC.

### 4.2 Remove the conversions (about 40 places in 19 files)

Once the app timezone is Manila, "UTC" and "Manila" are the same thing, so:

- **Writes, drop `->utc()`:** `SaveSupplyPo.php:43`, `BulkForwardController.php:32`, `ForwardItemsToPmuController.php:58`, `ForwardLotToPmuController.php:42`, `ForwardToSupplyController.php:44`, `ReceivePmuController.php:33`.
- **Reads, drop `Date::parse($v, 'UTC')->setTimezone(...)`:** `PmuController.php:164`, `SupplyController.php:144`, `BulkLotData.php:163`, `ItemData.php:170`, `LotData.php:61`, `PmuEditData.php:47,83`, `ProcurementViewData.php:203,469`, `SupplyEditData.php:55,105`, `ScheduleForPrController.php:95`, `AuditController.php:242`.
- **Leaving any one of these `'UTC'` parses in place is the main risk:** that screen would show times 8 hours late with no error.
- **"Today" and ranges:** `PmuIndexQuery.php`, `PmuPoStatus.php` and the `AuditController` tabs and filters go back to plain `Date::today()` / `Date::now()` / `whereDate`, with no `->utc()`.
- **Constants:** delete the nine `TIMEZONE` / `DISPLAY_TIMEZONE` constants (`PmuController`, `SupplyController`, `LotData`, `ItemData`, `BulkLotData`, `PmuEditData`, `SupplyEditData`, `AuditController`, `LotController`). Where a constant is still needed to build the input default (`now(self::TIMEZONE)`), use plain `now()`.
- **Frontend:** `resources/js/lib/manila.ts` and `relativeDay()` already use Manila and need no change.

### 4.3 Effects that come for free

- The PMR and BAC PRs Received reports read `pmus.date_forwarded` through the model, so they start showing the Manila date, which fixes the remaining UTC-date spot.
- `failed_jobs.failed_at` (database default `CURRENT_TIMESTAMP`) becomes consistent with the rest.

### 4.4 Tests

- Many fixtures use UTC strings such as `'2026-12-01 01:30:00'` meaning 09:30 Manila. Convert each to Manila wall-clock and adjust the expected output.
- The boundary tests added this session (PMU edit date, Supply receive time, Manila "today", Last Updated) become plain same-timezone tests; keep them, as they guard against someone reintroducing UTC.
- Run the full suite before and after (330 tests pass today).

## 5. Things outside this repo to confirm

- Any other reader of the database (reports, Excel/BI links, scripts, backups restored elsewhere): they will see Manila times from now on.
- DMAS and HRIS integrations and Sanctum tokens: they compare times against `now()`. They are consistent once the whole database and app move together, but check that none of them reads these tables on its own clock. `HrisTokenStore` and `personal_access_tokens` are the two to look at.
- The API resource (`Http/Resources/Api/ProcurementResource.php`): Laravel serialises dates as ISO 8601 and converts to UTC (`Z`) from the app timezone, so API consumers should see correct instants. Confirm any consumer that parses them.

## 6. Runbook

### 6.1 Before the day

1. Confirm v1 is down for good and nothing else uses the live database.
2. On a **copy of the production database**, run the whole procedure and the checks in 6.3. Time it.
3. Confirm the production MySQL `time_zone` and `system_time_zone` (section 2).
4. Get your decisions on section 8.

### 6.2 Cutover (short maintenance window)

1. Maintenance mode on. Stop queue workers and the WinSW services (no pcntl on Windows, so stop them explicitly).
2. Full database backup, and keep the file.
3. Record before-values: row counts for every table, plus a snapshot of 20 sample rows each from `pmus`, `pr_lot_prstage`, `audits`, `users`.
4. Deploy the code and config (sections 4.1 to 4.4).
5. `php artisan migrate` (the guarded migration).
6. Clear config/route/view caches and restart Apache for OPcache (production is Windows + Laragon; Apache holds stale compiled code).
7. Run the checks in 6.3.
8. Start the workers and services. Maintenance mode off.

### 6.3 Checks

- Every sampled row is exactly +8 hours from its before-value; NULLs are still NULL; row counts unchanged.
- `SELECT MIN/MAX` on `created_at` per major table: the maximum is about "now" in Manila, not 8 hours behind it.
- Screens: a forward made at 09:30 Manila shows 09:30 on the PMU, Supply and MOP screens; Last Updated shows today's date for a record edited this morning; the audit "Today" tab includes this morning's entries.
- Save a test record and confirm its stored time equals the Manila clock time.
- Full test suite passes.

### 6.4 Rollback

- Before step 5: undo the deploy. Nothing in the data has changed.
- After step 5 but before any new user activity: restore the backup (preferred), or run the migration's `down()`.
- After users have started saving: restore the backup and accept losing the new records, or hand-fix. This is why the window should be quiet and the checks done before reopening.

## 7. Effort and risk

- Data change: seconds. Code change: about 19 files plus the test fixtures; the test fixtures are the largest part of the work.
- Highest risk: a missed `'UTC'` parse or `->utc()` call. Mitigation: grep for `'UTC'`, `->utc()`, `setTimezone` and `TIMEZONE` after the change and require zero hits outside the guarded migration, then the manual checks in 6.3.
- Second risk: production server timezone differs from dev. Mitigation: step 6.1.3 and the pinned session timezone.

## 8. Decisions needed from you

1. **Go or no-go** on the idea itself. If the aim is only correct display, the current UTC approach already works after this session's fixes, and migration adds risk for convenience.
2. **`audits` table:** convert `created_at`/`updated_at` along with everything else (recommended, so the Audit screen stays consistent). The JSON values in `old_values`/`new_values` are left as they are.
3. **`supplies.date_forwarded`** is a plain date derived from the UTC moment at forward time; historical rows may be a day earlier than the Manila date for forwards before 08:00 Manila. Leave as is, or recompute from the forward timestamp (optional, separate step).
4. **Migration file or one-off script:** I would write it as a Laravel migration with the guard, so it is versioned and cannot run twice.
5. **Maintenance window:** confirm the date and that workers and scheduled tasks can be stopped.
