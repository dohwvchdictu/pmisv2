# Mode of Procurement: v1 → v2 parity audit

A checklist of everything v1's Mode of Procurement module does (processes,
functions, validation, permissions, messages) and where v2 does it. The audit
runs one phase at a time (plan of 2026-12-10). UI layout and the list's columns
are out of scope: they were changed on purpose.

Status: **OK** = same behaviour in v2 · **Known** = differs, already decided
and listed in `docs/v1-quirks.md` · **Diff** = differs, harmless, not yet
listed · **Gap** = v1 behaviour missing in v2, needs a decision.

Baseline (2026-12-10): `tests/Feature/ModeOfProcurement/*`, 30 tests passed
(385 assertions).

---

## Phase 1: List (`/mode-of-procurement`)

v1: `app/Livewire/ModeOfProcurement/ModeOfProcurementIndexPage.php` +
`mode-of-procurement-index-page.blade.php`.
v2: `app/Queries/ModeOfProcurementIndexQuery.php`,
`app/Http/Controllers/ModeOfProcurement/ModeOfProcurementController.php`,
`resources/js/pages/mode-of-procurement/index.tsx`.

Regression check: the UI restyle (`git diff 98ee31d..HEAD`) changed these
files. No filter, legacy-param redirect, per-page option or permission check
was lost. The changes it added:

- sorting;
- Division, Date Receipt and Last Updated columns;
- the items of a Per Item PR load when its row is expanded (`?expand=`).

### Access and data

| v1                                                                                                               | v2                                                                                                                                                                          | Status  |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Route `can:view_any_mode::of::procurement`                                                                       | `routes/mode-of-procurement.php` same middleware                                                                                                                            | OK      |
| Newest first (`latest()`)                                                                                        | Default sort `latest()` then `procID` desc                                                                                                                                  | OK      |
| Search: PR number, program/project, or IB number of the current mode (Per Lot PR, or any item's current mode)    | `make()` search + `currentIb()`                                                                                                                                             | OK      |
| BAC Category filter (category's `bac_type_id`)                                                                   | `filter[bac]`                                                                                                                                                               | OK      |
| Category filter; its list narrows to the chosen BAC Category                                                     | `filter[category]`; `options()` narrows; front end resets Category when BAC changes                                                                                         | OK      |
| IB Number filter (exact, current mode)                                                                           | `filter[ib]` via `currentIb()`                                                                                                                                              | OK      |
| Current Mode filter (Per Lot current mode, or any item's current mode)                                           | `filter[mode]`                                                                                                                                                              | OK      |
| IB Number options: distinct, non-empty, sorted by first number                                                   | `options()['ib_numbers']`                                                                                                                                                   | OK      |
| Mode options by id; BAC types by name; categories by name                                                        | `options()`                                                                                                                                                                 | OK      |
| Query string `search`, `bacCategoryFilter`, `categoryFilter`, `ibNumberFilter`, `currentModeFilter`, `perPage`   | `LEGACY_FILTERS`: old links redirect to `filter[...]` + `per_page`                                                                                                          | OK      |
| Per page 5 / 10 / 25 / 50 / 100, default 10                                                                      | `PER_PAGE_OPTIONS`, `DEFAULT_PER_PAGE`                                                                                                                                      | OK      |
| A filter, search or per-page change goes back to page 1                                                          | `data-table.tsx` `setFilters()` / per-page: `visit({…, page: 1})`                                                                                                           | OK      |
| Current mode = highest `mode_order`                                                                              | `Pmr::latest()`                                                                                                                                                             | OK      |
| IB number = first bid schedule of the current mode (any mode)                                                    | `bids()` keeps the lowest id per `ref_uid`                                                                                                                                  | OK      |
| Status: none for mode 1; `bidding_result` for modes 2–6; "COMPLETED" for SVP 7–24 if `pr_svps.resolution_number` | `current()`. v1's SVP check reads `resolution_number`, renamed to `resolution_number_mop` by v1's own 2026_01_15 migration, so v1 always shows "Pending". v2 does the same. | Known   |
| Per Item PR row: IB / Mode / Status show "See items ↓"                                                           | Changed (user, 2026-12-23): Current Mode shows "N items" (opens the items), IB / Status "—"                                                                                 | Changed |
| Empty values: "N/A" (IB), "No Mode", "Pending"; green status for SUCCESSFUL / COMPLETED, red otherwise           | `Ib`, `Mode`, `Status` components                                                                                                                                           | OK      |
| `mount()`: shows a flashed `alert` as a toast                                                                    | Global flash alert (`use-flash-alert`)                                                                                                                                      | OK      |

### Actions

| v1                                                                                                                                                                         | v2                                                                                                                                                                                                          | Status   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Row menu "Update" (`@can('update_mode::of::procurement')`) → `update-per-lot` / `update-per-item`, carrying search, perPage, page                                          | `RowMenu`, same permission; carries the whole list query                                                                                                                                                    | OK       |
| PR number links to the Procurements View (new tab) only with `view_procurement`; plain text otherwise                                                                      | `PrChip`, same rule. Since 2026-12-10, `/procurements/{id}/view` opens the Procurements list with the View modal (v1-quirks, Procurements › Index). Phase 6 upgrade: open the modal over this list instead. | Known    |
| Checkbox only on Per Lot PRs (Per Item disabled)                                                                                                                           | same                                                                                                                                                                                                        | OK       |
| Selection survives paging and filter changes                                                                                                                               | page state (`preserveState`)                                                                                                                                                                                | OK       |
| "N PR(s) Selected" panel: collapsible, remove one, "Clear All"                                                                                                             | `SelectedPanel`                                                                                                                                                                                             | OK       |
| "Edit (N)" → `/mode-of-procurement/bulk-edit?items[]=…`                                                                                                                    | `bulkHref`                                                                                                                                                                                                  | OK       |
| "Edit (N)" shown to anyone with a selection (the bulk-edit route then gives 403 without `update_mode::of::procurement`)                                                    | shown only with `update_mode::of::procurement`                                                                                                                                                              | Diff     |
| `bulkEdit()` with no selection: toast "No Items Selected"                                                                                                                  | can't happen: the button shows only when something is selected (also true in v1)                                                                                                                            | OK (N/A) |
| **Select-all header box**: ticking _replaces_ the selection with this page's Per Lot PRs (selections on other pages are dropped); unticking clears the **whole** selection | ticking _adds_ this page's Per Lot PRs to the selection; unticking removes only this page's                                                                                                                 | FIXED    |
| Expand a Per Item PR: items table (Item #, Description, IB Number, Current Mode, Status, Amount), "No items found"                                                         | `ItemsPanel`, loaded on expand                                                                                                                                                                              | OK       |
| **Items per page selector** (5 / 10 / 25 / 50, default 10), shown when the PR has more items than that                                                                     | fixed 10 per page, no selector                                                                                                                                                                              | FIXED    |
| Items paging links (`?itemsPage_{procID}=`)                                                                                                                                | Prev / Next inside the panel. v1's links reloaded the whole page, which collapsed the row (`expandedProcurementId` isn't in the query string), so they never worked.                                        | Diff     |

### Gaps: decided 2026-12-10 (user: A for both, follow v1) and FIXED

1. **Select-all header box**: now as v1 (`pages/mode-of-procurement/index.tsx`,
   `selectAll` state). Ticking replaces the selection with this page's Per Lot
   PRs; unticking clears the whole selection; the box resets to unticked when
   the page, filters, search, sort or per-page change.
2. **Items per page** in the expanded Per Item table: now as v1 (`ItemsPanel`).
   5 / 10 / 25 / 50, default 10, one value for every expanded PR, shown only
   while the PR has more items than the chosen number.

### Harmless differences (kept; logged in `docs/v1-quirks.md`)

- "Edit (N)" and the row menu show only with `update_mode::of::procurement`.
  v1 showed the bulk button anyway and then gave 403.
- The search is trimmed.
- Items paging inside the expanded row works. In v1 it reloaded the page and
  closed the row.

---

## Phase 2: Update per Lot (`/mode-of-procurement/{procID}/update-per-lot`)

v1: `ModeOfProcurementPerLotPage.php` (1,987 lines) + its blade (1,301).
v2: `LotController`, `LotPostController`, `ForwardLotToPmuController`,
actions `SaveLotModes`, `SaveLotPost`, `ForwardLotToPmu`, `UpdateLotStage`,
`Support/Mop/{MopRules,LotData}`, `lib/mop-rules.ts`, `per-lot.tsx`,
`mop-shared.tsx`.

Regression check: since the 9d parity check, the Per Lot files changed only
in CSS classes (`49d2981`). Inertia 3's `router.put/post` default to
`preserveState: true`, so a failed save keeps the user's input, as in v1.

### Page, tabs, rows

| v1                                                                                                                                                | v2                                                      | Status        |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------- |
| Route `can:update_mode::of::procurement`; a Per Item PR goes to Update per Item                                                                   | route middleware; `LotController@edit` redirect         | OK            |
| Header: PR number links to the Procurements View only with `view_procurement`                                                                     | `Header`                                                | OK            |
| Modes listed newest first; history rows hidden until "Toggle History" (not shown for `MOP-1-1`)                                                   | `per-lot.tsx`                                           | OK            |
| Mode select disabled for: history rows, a row with any schedule data, `MOP-1-1`, or a forwarded PR without `edit_mode::of::procurement`           | `disableSelect`                                         | OK            |
| Inputs disabled for: history rows, the current row once award details exist (no `edit_mode…`), a forwarded PR (no `edit_mode…`)                   | `disableInputs`                                         | OK            |
| Schedule inputs only on saved rows; bidding fields for modes 2–6, SVP fields for 7–24, PhilGEPS / Ads only when ABC ≥ 200,000 for SVP             | `saved && fieldShown()`                                 | OK            |
| Bidding Result also locked when SUCCESSFUL + award details exist (no `edit_mode…`)                                                                | `lockedByPost()`                                        | OK            |
| "Add New Row" (`canAddRebidForItem`): after a Pending row, or a scheduled UNSUCCESSFUL bidding while the Post tab is closed                       | `canAddRebid()` (PHP + TS)                              | OK            |
| History pencil: history rows, mode ≠ 1, `@can('edit_mode::of::procurement')`; SUCCESSFUL + award details → "Permission Denied" toast              | same                                                    | OK            |
| `removeItem()`: exists in v1 but no button calls it                                                                                               | v2 shows a Remove (X) on a new, unsaved current row     | FIXED (Gap 5) |
| Post tab: blocked until `isPostAvailable` ("Cannot Access Post Tab"), then the ABC ≥ 200,000 PhilGEPS / Ads check ("Validation Error!")           | `goToPost()`, `postAvailable()`, `abcThresholdError()`  | OK            |
| `isPostAvailable`: a complete SUCCESSFUL bidding (15 fields + Resolution # MOP) or a complete SVP (5 fields, + PhilGEPS / Ads when ABC ≥ 200,000) | `MopRules::postAvailable()`                             | OK            |
| Cancel → the list with the query the user came from                                                                                               | `backQuery` (since Phase 1 this is the full list query) | OK            |

### Loading the rows (`loadPerLotData`)

| v1                                                                                                 | v2                                     | Status        |
| -------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------- |
| Modes by `mode_order`; bid schedule and SVP row by `mop_uid` (last one wins)                       | `LotData::rowsFor()`                   | OK            |
| SVP row's PhilGEPS / Ads: from `pr_svps`, falling back to the bid schedule                         | same                                   | OK            |
| SVP row's Resolution # (MOP), RFQ, canvass dates: from `pr_svps` **even when empty** (no fallback) | falls back to the bid schedule's value | FIXED (Gap 7) |
| Award details: amount shown with thousands commas                                                  | `LotData::post()`                      | OK            |

### Save modes (`saveTab1`)

| v1                                                                                                                                                                                                                                                                                                                                                           | v2                                                                                    | Status        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------- |
| 1. Every row needs a mode: toast "Validation Failed", "Please check the following errors: The form.items.0.mode_of_procurement_id field is required."                                                                                                                                                                                                        | `SaveLotModes`: same check, text "Please select a Mode of Procurement for every row." | FIXED (Gap 6) |
| 2. Schedule rules on the current row (and the history row being edited): bidding-number sequence (by saved uid, or next in sequence), "at least one bidding/SVP field" for a saved schedule, Bidding Result needs Bidding # / IB No. / Sub & Open (or Pre-Proc Conf), SUCCESSFUL needs Bid Evaluation + Post Qualification; all messages joined in one toast | `scheduleErrors()`, same texts                                                        | OK            |
| 3. No `edit_mode…` + a SUCCESSFUL row + award details → "Permission Denied!" / "You do not have permission to edit procurement with post-procurement data."                                                                                                                                                                                                  | same                                                                                  | OK            |
| 4. `validateScheduleDeletion()`: can never fire (it needs the same fields both filled and empty)                                                                                                                                                                                                                                                             | not ported                                                                            | OK (dead)     |
| Save in one transaction: new row → `MOP-{mode}-{order}`; saved row → updateOrCreate by uid; schedule saved only when it has data; new schedule uid `{mopUid}-{n}`; blank dates → NULL                                                                                                                                                                        | same                                                                                  | OK            |
| Messages: "Mode Added Successfully!" › "Schedule Added!" › "Updates Saved!" › "No Changes"                                                                                                                                                                                                                                                                   | same order and texts                                                                  | OK            |
| Then stage updates: mode placeholder (2→3, 3–6→31, 7–24→32), SVP data (15/29/16/8/17), bidding pre-bid (4, never down); never replaces 7; each adds an "Ongoing" remark                                                                                                                                                                                      | `UpdateLotStage`                                                                      | OK            |
| History edit modal (`updateHistoryItem`): bidding rows show every bidding field, SVP rows the five SVP fields; "Bidding Result Locked" banner and locked result when SUCCESSFUL + award details (no `edit_mode…`); validate with the edited row, save, close; errors keep the modal open                                                                     | `HistoryDialog` + `editing_index`                                                     | OK            |
| An unexpected error: logged, toast "Save Failed" / "An error occurred while saving. Please try again or contact support.", page stays                                                                                                                                                                                                                        | the branded error page replaces the page (unsaved input is lost)                      | FIXED (Gap 3) |

### Award details (`savePost`)

| v1                                                                                                                                                | v2                                                                                                                                           | Status        |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Post not available → "Invalid Action" / "Cannot save post-procurement data. Prerequisites not met."                                               | `LotPostController`: same text, toast title "Validation Failed". The check uses the saved modes; v1 used the page's (possibly unsaved) rows. | Diff          |
| Rules: any field filled → Resolution Award Number + Date required; dates, supplier exists, amount regex; same custom messages and attribute names | same                                                                                                                                         | OK            |
| Save: updateOrCreate by `ref_id`, amount commas removed; "Post-Procurement Added!" / "Updated!" / "No Changes"                                    | `SaveLotPost`                                                                                                                                | OK            |
| Then SVP + bidding stage updates                                                                                                                  | `afterPost()`                                                                                                                                | OK            |
| Inputs disabled once forwarded (no `edit_mode…`)                                                                                                  | `PostTab disabled`                                                                                                                           | OK            |
| Unexpected error: "Save Failed" / "Failed to save post-procurement data. Please try again."                                                       | error page                                                                                                                                   | FIXED (Gap 3) |

### Forward to PMU

| v1                                                                                                                                                                                                                                            | v2                                                                                                         | Status        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------- |
| Button only when all 7 award fields are saved; else a disabled button with the field list                                                                                                                                                     | `canForward` + tooltip                                                                                     | OK            |
| Forwarded: "Forwarded to PMU" + Manila date; pencil only with `@can('edit_mode…')`; the dialog is pre-filled with the saved date (else now, Manila)                                                                                           | same                                                                                                       | OK            |
| Date required / valid ("Please enter the actual date and time forwarded." / "Please enter a valid date and time."); Manila → UTC                                                                                                              | same                                                                                                       | OK            |
| Latest stage 7 → update its date + previous-stage history, "Date Updated!"; else add stage 7 + "Awarded" remark, "Forwarded to PMU!"; `pmus` by NOA number gets the date; `pmu_po.po_date_deadline` = NOA receipt + 10 days, weekend → Friday | `ForwardLotToPmu`                                                                                          | OK            |
| No server check on the award fields (only the button hides)                                                                                                                                                                                   | v2 refuses when the 7 fields are not complete, even when only changing the date of an already forwarded PR | FIXED (Gap 4) |
| Unexpected error: "Forward Failed" / "Failed to forward to PMU. Please try again."                                                                                                                                                            | error page                                                                                                 | FIXED (Gap 3) |

### Gaps: decided 2026-12-10 (user: A for all, module-wide) and FIXED

3. **Unexpected errors.** v1 catches any error while saving the modes, the
   award details or the forward. It logs the error, shows a toast ("Save
   Failed" / "Forward Failed") and keeps the page and its input. v2 shows the
   error page instead, and the user's unsaved input is lost.
    - **A, v1 (default):** catch, log and toast with v1's texts in the three
      Per Lot actions.
    - B: keep v2.
4. **Re-forwarding (changing the date) when the award details are no longer
   complete.** v1 allows it: the pencil shows whenever the PR is forwarded.
   v2 refuses with "Complete all required award fields…".
    - **A, v1 (default):** check the award fields only on the first forward.
    - B: keep the check always.
5. **Remove (X) on a new, unsaved row.** v1 has no such button. To drop an
   unsaved row there, you reload the page.
    - **A, v1 (default):** remove the X.
    - B: keep it. It only drops an unsaved row.
6. **"Every row needs a mode" message.** v1's text is Laravel's raw message:
   "Please check the following errors: The form.items.0.mode_of_procurement_id
   field is required." v2 says "Please select a Mode of Procurement for every
   row."
    - **A, v1 (default):** copy v1's text exactly: one "The
      form.items.N.mode_of_procurement_id field is required." per empty row (N
      counts from 0, oldest first), after "Please check the following errors: ".
    - B: keep v2's clearer text.

7. **Resolution # (MOP) and the SVP fields of a row that has both a bid
   schedule and an SVP row.** This happens when a saved bidding row's mode is
   changed to an SVP mode: the uid stays, so the old bid schedule stays too.
   v1 reads these fields from the SVP row only, so a blank on the SVP row
   shows blank. v2 falls back to the bid schedule's value. This changes what
   the page shows, the "Post tab available" check, and the stage update.
    - **A, v1 (default):** read them from the SVP row only (PhilGEPS / Ads
      keep their fallback, as in v1).
    - B: keep v2.

### Unreachable v1 messages (nothing to port)

- "Cannot Save" / "Complete Mode of Procurement details in Tab 1 first.":
  `save()` on tab 2, which only opens once the Post tab is available.
- "History record not found." and "Unable to update record.": guards for an
  index that the page itself always sends correctly.
- "Cannot Clear Existing Data": `validateScheduleDeletion()` (see above).

Fixed in Phase 2 (all v1):

- Gap 3: `App\Support\Mop\SaveFailure::guard()` wraps the save in `SaveLotModes`
  and `SaveLotPost` and the whole of `ForwardLotToPmu`. The error is logged
  and returned under `save_failed` / `forward_failed`, which `errorToast`
  titles "Save Failed" / "Forward Failed". The page keeps its input and the
  forward dialog stays open.
- Gap 4: `ForwardLotToPmuController` checks the award fields only when the PR
  is not forwarded yet.
- Gap 5: the Remove (X) button is gone from Update per Lot.
- Gap 6: `SaveLotModes` returns v1's exact message.
- Gap 7: `LotData::rowsFor()` reads a row's SVP fields from `pr_svps` only;
  PhilGEPS and Ads still fall back to the bid schedule.

The same decisions apply to Update per Item and Bulk Edit (Phases 3 and 4).
Tests: `PerLotTest` (35 MOP tests, 418 assertions).

---

## Phase 3: Update per Item (`/mode-of-procurement/{procID}/update-per-item`)

v1: `ModeOfProcurementPerItemPage.php` (3,807 lines) + its blade (2,662).
v2: `ItemController`, `ItemBulkEditController`, `ItemPostController`,
`ItemPostBulkEditController`, `ForwardItemsToPmuController`, actions
`SaveItemModes`, `BulkEditItems`, `SaveItemPosts`, `ForwardItemsToPmu`,
`UpdateItemStage`, `Support/Mop/ItemData`, `per-item.tsx`.

Regression check: since the 9e parity check, `per-item.tsx` changed only in
CSS classes (`49d2981`).

### 3a. Items, modes, Bulk Edit

| v1                                                                                                                                                                                                                                                                                                                                                                                                  | v2                                                                                | Status           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------- |
| Items by the first number in `item_no`; modes newest first per item; an item without a mode gets an empty `new_` row                                                                                                                                                                                                                                                                                | `ItemData::items()` (modes oldest first, same content)                            | OK               |
| Schedules by item + mop uid; SVP PhilGEPS / Ads fall back to the bid schedule, other SVP fields from `pr_svps` only                                                                                                                                                                                                                                                                                 | `ItemData::schedules()`                                                           | OK               |
| Paging by item: 10 / 20 / 50 / 100                                                                                                                                                                                                                                                                                                                                                                  | same                                                                              | OK               |
| Row: inputs locked when the item has award details (no `edit_mode…`); mode select locked when the row has schedule data or is Pending; fields only on saved rows                                                                                                                                                                                                                                    | `disableInputs`, `disableSelect`, `shown`                                         | OK               |
| Add mode (`canAddNewModeForItem`): Pending, or a scheduled UNSUCCESSFUL bidding without award details; history toggle; history pencil `@can('edit_mode…')`; SUCCESSFUL + award details → "Permission Denied"                                                                                                                                                                                        | same                                                                              | OK               |
| Save: every row needs a mode ("Item N: Mode of Procurement is required.")                                                                                                                                                                                                                                                                                                                           | `SaveItemModes`                                                                   | OK               |
| Schedule rules on each item's current row (and the edited history row): bidding-number sequence, "at least one … field", result needs Bidding # / IB / Sub & Open or Pre-Proc ("Cannot set Bidding Result to '…' without …"), SUCCESSFUL needs the two dates, SVP "at least one SVP field"                                                                                                          | `scheduleErrors()`, same texts                                                    | OK               |
| Toast for a schedule error: title **"Schedule Validation Failed"**; several errors listed as "• " lines (`formatValidationErrors`, also used for the missing-mode and Post errors)                                                                                                                                                                                                                  | title "Validation Failed"; errors joined with spaces                              | FIXED (Gap 8)    |
| New row: `mode_order` = the item's saved max + 1, uid `MOP-{mode}-{order}`; changed mode relabels the uid in place; schedule saved only with data; new schedule uid `{mopUid}-{n}`                                                                                                                                                                                                                  | `saveRow()`, `saveSchedule()`                                                     | OK               |
| Messages "Mode Added Successfully!" › "Schedule Added!" › "Updates Saved!" › "No Changes"; no try/catch around this save in v1                                                                                                                                                                                                                                                                      | same (no catch, as v1)                                                            | OK               |
| Stage updates per item from its current row (placeholder 3/31/32, SVP 15/29/16/8/17 with its award details, bidding 4), never over 7, "Ongoing" remark                                                                                                                                                                                                                                              | `UpdateItemStage`                                                                 | OK               |
| Bulk Edit: "No Items Selected"; same mode + identical schedule ("Bulk Edit Validation Failed"); fields pre-filled with common values; bidding-number per item; result rules + "Resolution Number is required when Bidding Result is set."; "Permission Required"; "Cannot Clear Existing Data"; "No Changes"; mode change clears the other type's fields; filled fields copied; "Bulk Edit Applied" | `BulkEditItems`, `BulkDialog`                                                     | OK               |
| Bulk Edit modal: mode select **also** locked while every selected item is locked, and while the "Add Mode" button shows (until it's clicked); the Add button is disabled while inputs are locked                                                                                                                                                                                                    | mode select locked only when an item has schedule data; Add button never disabled | FIXED (Gap 9)    |
| `bulkAddMode()` messages ("Cannot Add Mode", "No items selected."): the button only shows when every item can take a mode, so they can't appear                                                                                                                                                                                                                                                     | not ported                                                                        | OK (unreachable) |
| `validateAbcThreshold()`: never called                                                                                                                                                                                                                                                                                                                                                              | not ported                                                                        | OK (dead)        |

### 3b. Award details, Post Bulk Edit

| v1                                                                                                                                                                                                                                                                           | v2                                                  | Status |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------ |
| Post tab lists items whose current row is a SUCCESSFUL bidding or a complete SVP                                                                                                                                                                                             | `SaveItemPosts::eligible()`, `itemPostEligible`     | OK     |
| Save: an item with any award field needs its Resolution Award Number ("Item N (desc): Resolution Award Number is required."), amount regex, supplier exists; nothing filled → "No Changes" / "No post-procurement data to save."; title "Post-Procurement Validation Failed" | `handle()`                                          | OK     |
| ABC check: bidding by item amount, SVP by PR ABC ("Item #N: PhilGEPS Posting Ref # and Ads/Post IB are required for … (>= ₱200,000.00).")                                                                                                                                    | `checkAbc()`                                        | OK     |
| Save only items with data (v1's check misses the two PhilGEPS fields); "Post-Procurement Added!" / "Updated!" / "No Changes"; then stage updates                                                                                                                             | `SAVED_WHEN`, same                                  | OK     |
| v1 does not check the NOA-receipt date's format                                                                                                                                                                                                                              | v2 checks it is a date (the input only gives dates) | Diff   |
| Post Bulk Edit: identical award details required; at least one field; all nine values written, blanks included; "Post Procurement Bulk Edit Applied"                                                                                                                         | `bulk()`, `PostBulkDialog`                          | OK     |

### 3c. Forward to PMU

| v1                                                                                                                                                   | v2                                  | Status                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------- |
| Button once one selected item has all 7 award fields; forwarded rows show "Forwarded to PMU" + Manila date, no checkbox, pencil `@can('edit_mode…')` | `PostTab`                           | OK                         |
| Every selected item needs 6 award fields ("Cannot Forward to PMU …"), **also on the pencil** (`openForwardModalForItem` → `openForwardModal`)        | `ForwardItemsToPmuController`       | OK (Gap 4 is Per Lot only) |
| "Already Forwarded" warning; date pre-filled when all share one; Manila → UTC                                                                        | `openForward()`                     | OK                         |
| Stage 7 per item (update or add + "Awarded" remark); `pmus` by NOA; `pmu_po.po_date` (not deadline, kept); counts message; "No Items Forwarded"      | `ForwardItemsToPmu`                 | OK                         |
| try/catch: "Forward Failed" / "Failed to forward to PMU. Please try again."                                                                          | FIXED (Gap 3, module-wide decision) | OK                         |

### Gaps: decided 2026-12-10 (user: A) and FIXED

8. **Schedule error toast.** For a schedule error, v1's toast title is
   "Schedule Validation Failed"; v2's is "Validation Failed". When there are
   several errors (missing modes, schedule rules, Post validation), v1 puts
   each on its own "• " line; v2 joins them with spaces.
    - **A, v1 (default):** v1's title, and the "• " list when there is more
      than one error.
    - B: keep v2.
9. **Bulk Edit modal locks.** v1 also locks the mode select when every
   selected item is locked (SUCCESSFUL + award details, no `edit_mode…`). It
   locks it too while the "Add Mode" (+) button is showing, so changing the
   mode first needs a click on +. And it disables the + button while the
   inputs are locked. v2 only locks the select when an item has schedule
   data.
    - **A, v1 (default):** copy v1's three locks.
    - B: keep v2.

### Diff (no decision needed)

- A history row that is a SUCCESSFUL bidding / complete SVP while the
  item's current row is not: v1 still counts its award details for the
  stage update; v2 counts only the current row's. v1 only allows a new mode
  after an UNSUCCESSFUL bidding or Pending, so this can't happen through the
  page.

Fixed in Phase 3 (all v1):

- Gap 3 (module-wide): `ForwardItemsToPmu` is wrapped in
  `SaveFailure::guard()` (v1's only try/catch on this page); `per-item.tsx`
  titles `forward_failed` "Forward Failed".
- Gap 8: `SaveItemModes` returns schedule errors under `schedule`, which the
  page titles "Schedule Validation Failed". From the history modal they stay
  under `modes` ("Validation Failed", v1's `updateHistoryItem()`).
  Several errors are formatted as v1's `formatValidationErrors()` does
  ("\n• a\n• b"), on the server for the modes and on the page for the Post
  errors. SweetAlert collapses the line breaks, so the bullets show inline,
  as in v1.
- Gap 9: in the Bulk Edit modal the mode select is also locked while the
  inputs are locked and while the + (Add Mode) button shows, and the +
  button is disabled while the inputs are locked.

Tests: 36 MOP tests, 423 assertions.

---

## Phase 4: Bulk Edit per Lot (`/mode-of-procurement/bulk-edit?items[]=`)

v1: `ModeOfProcurementBulkEditPerLotPage.php` (3,295 lines) + its blade (1,739).
v2: `BulkEditController`, `BulkEditCheckController`, `BulkEditSaveController`,
`BulkPostCheckController`, `BulkPostSaveController`, `BulkForwardController`,
actions `BulkEditLots`, `BulkEditLotPosts`, `ForwardLotsToPmu`,
`Support/Mop/BulkLotData`, `bulk-edit.tsx`.

Regression check: since the 9f parity check, `bulk-edit.tsx` changed only in
styling (`49d2981`).

| v1                                                                                                                                                                                                                                                                                                                                                                              | v2                                                                                     | Status         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------- |
| No `items[]` → back to the list; Per Lot PRs only, by PR number; Cancel keeps the list query without `items`                                                                                                                                                                                                                                                                    | `BulkEditController`, `backQuery`                                                      | OK             |
| Schedules by PR + mop uid. **SVP row: PhilGEPS / Ads / resolution / RFQ / canvass dates all from `pr_svps`, no fallback** (this page's own `buildScheduleMap`, unlike Update per Lot)                                                                                                                                                                                           | `LotData::rowsFor()` (PhilGEPS / Ads fall back to the bid schedule, as Update per Lot) | FIXED (Gap 10) |
| Open the Edit modal: "No Items Selected"; same mode, all-or-none with data, identical fields ("Items have different modes: …", "Data mismatch: …", "Field mismatch: PR(s) … has/have …", "Mixed amount thresholds: …") → "Bulk Edit Validation Failed"; SVP + mixed ABC → "Inconsistent ABC Thresholds"                                                                         | `BulkEditLots::check()`                                                                | OK             |
| "No valid mode selected for PRs: 2026-0001" (no final period)                                                                                                                                                                                                                                                                                                                   | adds a final "."                                                                       | FIXED (Gap 11) |
| Save: SVP + mixed ABC → "ABC Threshold Mismatch" (v1's `₱` fixed to ₱, approved 2026-12-09); "Permission Required"; "Cannot Clear Existing Data"; then "Validation Failed": mode required, bidding-number sequence per PR (rebid: next sequence), result rules, "Resolution Number is required when Bidding Result is set.", SVP PhilGEPS / Ads both or neither (ABC ≥ 200,000) | `BulkEditLots::handle()`                                                               | OK             |
| Add Mode (+): "Cannot Add Rebid" (SVP, or not Pending / scheduled UNSUCCESSFUL); clears the form                                                                                                                                                                                                                                                                                | `guardRebid()` at save + modal                                                         | OK             |
| Modal locks: inputs when every PR is SUCCESSFUL with award details (no `edit_mode…`); mode select also while + shows or any PR has schedule data; + disabled while inputs locked                                                                                                                                                                                                | `BulkDialog`                                                                           | OK             |
| Save per PR: mode changed with no schedule → changed in place; + or from Pending → new mode row (`mode_order` + 1); else schedule update. Schedule row written even blank ("Schedule Added!" kept). Message order as Update per Lot                                                                                                                                             | `saveGroup()`, `saveSchedule()`                                                        | OK             |
| Stage updates per PR from the saved data (placeholder, SVP 15/29/16/8/17, bidding 4); no try/catch around this save in v1                                                                                                                                                                                                                                                       | `UpdateLotStage::afterModes()`                                                         | OK             |
| Post tab: "Cannot Access Post Tab" until one PR is eligible (current mode, ABC rule for SVP)                                                                                                                                                                                                                                                                                    | `BulkLotData::eligible()`                                                              | OK             |
| `savePost()` (one award for every eligible PR, "Invalid Action"): nothing on the page calls it                                                                                                                                                                                                                                                                                  | not ported                                                                             | OK (dead)      |
| Post Bulk Edit: "No Items Selected"; PRs with award details must all have them and identical ("Some items do not have …", "Selected items have different values for: … Details: …") → "Post-Procurement Validation Failed"; "No Data to Save"; only filled fields written; no stage update; "Success!" / "N post-procurement record(s) updated successfully."                   | `BulkEditLotPosts`                                                                     | OK             |
| Post Bulk Edit try/catch: "Error!" / "Failed to update post-procurement data: " + the error text (not logged)                                                                                                                                                                                                                                                                   | FIXED (Gap 3, module-wide)                                                             | OK             |
| Forward: "No Items Selected"; six award fields per PR ("Cannot Forward to PMU …"); all already forwarded → "Already Forwarded … No action needed." (blocked), some → warning; date pre-filled when shared; skip incomplete; stage 7 add / update; `pmus`; `pmu_po.po_date_deadline`; counts message                                                                             | `ForwardLotsToPmu` → `ForwardLotToPmu`, page                                           | OK             |
| Forward try/catch: "Forward Failed"                                                                                                                                                                                                                                                                                                                                             | FIXED (Gap 3, through `ForwardLotToPmu`)                                               | OK             |

### Gaps: decided 2026-12-10 (user: A) and FIXED

10. **SVP PhilGEPS / Ads on this page.** Bulk Edit per Lot has its own loader
    in v1. For a mode that has an SVP row, it takes PhilGEPS and Ads from the
    SVP row even when they're empty. Update per Lot's loader falls back to the
    bid schedule's values instead. v2 uses the Update per Lot loader on both
    pages. This only matters for a row that has both a bid schedule and an SVP
    row: a saved bidding row whose mode was later changed to SVP.
    - **A, v1 (default):** give this page v1's own rule (no fallback).
    - B: keep v2 (same rule as Update per Lot).
11. **"No valid mode selected for PRs: …"**: v2 ends the message with a full
    stop; v1 has none.
    - **A, v1 (default):** drop the full stop.
    - B: keep it.

Fixed in Phase 4 (all v1):

- Gap 3 (module-wide): Post Bulk Edit is wrapped in `SaveFailure::guard()`
  (`post_bulk_failed`, "Error!", v1's text plus the error's own text, not
  logged); the bulk forward fails through `ForwardLotToPmu`'s guard
  ("Forward Failed"). `bulk-edit.tsx` titles both.
- Gap 10: `LotData::rowsFor(..., philgepsFallback: false)` for this page.
- Gap 11: no final full stop.

Tests: 38 MOP tests, 446 assertions.

---

## Phase 5: Leftovers

| v1                                                                                                                                                                                     | v2                                                                                          | Status                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `/mode-of-procurement/create` (`create_mode…`): the mop_groups / mops Create page                                                                                                      | redirects to the list (signed in)                                                           | Known (not ported, user 2026-12-07)          |
| `/{procurement}/update` (`update_mode…`) and `/{procurement}/edit` (`edit_mode…`): generic pages reached only from Create                                                              | redirect to the PR's Update per Lot / per Item page (`update_mode…`, which that page needs) | Known (not ported, user 2026-12-07)          |
| `SelectModal` (MOP): used only by the Create page                                                                                                                                      | not ported                                                                                  | OK (N/A)                                     |
| Filament `ModeOfProcurementResource`: name (required, max 255), slug (required, unique), Active toggle; name / slug searchable, Active icon, timestamps hidden; View / Edit, no delete | `App\Admin\Registry` `mode-of-procurements` (`self::simple`)                                | OK                                           |
| Models `Mop`, `MopLot` (`mop_lot`, audited), `MopItem` (`mop_item`, audited), `ModeOfProcurement`, `BidModeOfProcurement` (soft deletes): same fields, relations, `Mop::boot()` hooks  | same                                                                                        | OK (broken v1 relations listed in v1-quirks) |
| `ModeOfProcurementPolicy`: Shield placeholders (`'{{ DeleteAny }}'` …) that match no permission, so always false                                                                       | `return false`                                                                              | OK                                           |

No gaps. The audit of v1's processes, functions and validation is complete
(Phases 1–5). Phase 6 (upgrades from `docs/modal-pattern.md`) is next.

---

## Phase 6: Upgrades from `docs/modal-pattern.md` (user, 2026-12-10)

- **6a, done:** the PR number on the list (and in the Selected panel) opens
  the Procurements View Details modal (`?pr=`). See modal-pattern.md.
- **6b, done (section 7):** v1's confirm questions are now nested Radix
  dialogs (`ConfirmDialog` / `useConfirm` in `mop-shared.tsx`).
    - Bulk Edit per Lot: its two "Apply Changes?" were SweetAlerts over the
      open modal.
    - Update per Item: v1 asked "Apply Changes?" (Bulk Edit and Post Bulk
      Edit) and "Forward to PMU?", but v2 had no question. The Phase 3 audit
      missed this, because these are `onclick` JavaScript in v1's blade, not
      `wire:` actions. Added as v1.
    - The other section 7 rules already held.

---

## Phase 7: re-check after the UI rework (2026-12-14)

The Phase 1–6 audit predates the 2026-12-11 UI rework (commits 8df1868, 5b7ec7c,
71e6160). Server changes since the audit: only `BulkEditItems` / `ItemBulkEditController`
(`add_mode`) and `SaveLotModes` ("Saved!" on a first save), both logged in `v1-quirks.md`.

- MOP tests: 48 pass (542 assertions), Pint clean. New tests: `add_mode` appends a
  round (`MOP-{mode}-{order}`, history kept), `add_mode` still needs a mode, and
  `add_mode` after a SUCCESSFUL item with award details is refused without
  `edit_mode::of::procurement`.
- Every action still reaches its v1 endpoint (`/modes`, `/post`, `/bulk`, `/post/bulk`,
  `/forward`, bulk-edit `/post/check`); the history-row pencil still opens the Edit
  History Record form (`/modes` with `editing_uid`).
- **Fixed 2026-12-14 (user chose v1): clearing one field on a Per Item PR with 2+
  items.** v1 edited rows inline and saved through `/modes`, so a field could be
  blanked. The reworked modal sent every edit to `/bulk`, which copies filled fields
  only, so a cleared field came back. Now one item's per-card Edit saves through
  `/modes` ("Updates Saved!" / "No Changes"); several items ticked together still use
  Bulk Edit. Add Mode is unchanged. Test: `test_a_single_item_edit_can_clear_a_field`
  (49 MOP tests).
- **Changed 2026-12-14 (user):** Bulk Edit says "No Changes" when nothing changes
  (v1: always "Bulk Edit Applied"); a rejected save still says "Bulk Edit Applied".
  Test: `test_bulk_edit_with_nothing_to_change_says_no_changes` (50 MOP tests).
- **Note:** with `edit_mode::of::procurement`, the server has no `canAddRebid` guard on
  `add_mode` (only the UI hides the button).

**Changed (user, 2026-12-23):** the toasts written above as "Bulk Edit Applied"
and "Post Procurement Bulk Edit Applied" now say "Saved".

2026-12-23 (user): a rejected Per Item Bulk Edit now shows the save's own error
instead of "Bulk Edit Saved" (a deliberate difference from v1).
