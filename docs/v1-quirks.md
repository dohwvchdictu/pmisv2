# PMIS v1 quirks carried into v2

PMISv2 reproduces PMIS v1's behavior exactly. v1's bugs and oddities are
**kept as they are** unless the user approves a fix. This list records them,
so each module port knows what not to rely on. Mark an entry _fixed (approved
YYYY-MM-DD)_ if one is ever changed.

## Timezone (applies everywhere)

_Changed (user, 2026-12-25)_: PMISv2 stores **Manila time**, because the
database is queried and corrected directly in MySQL Workbench. v1 stored UTC
and is retired at the same cutover, so the two can't share a database.
`config/app.php` (`Asia/Manila`) and `config/database.php` (`+08:00`) are fixed
values, not `.env` settings. The v1 data is converted by the import steps in
`deploy/README.md` B.5 and the migration
`2026_12_25_000000_convert_utc_datetimes_to_manila_time`.

## Models (Phase 1)

### Relations that cannot run

Each relation below was run once against the real schema. All of them fail
in v1 as well. No v1 page uses them, which is why v1 works. Don't build on
them; query explicitly instead.

| Relation                                                                                                | Problem                                                                                              |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `BACType::procurements()`                                                                               | guesses `procurements.b_a_c_type_id` (real: `bac_type_id`)                                           |
| `CategoryVenue::procurements()`                                                                         | guesses `procurements.category_venue_id` (column doesn't exist; `category_venue` is text)            |
| `EndUser::procurements()`                                                                               | guesses `end_user_id` (real: `end_users_id`)                                                         |
| `FundClass::procurements()`                                                                             | `procurements.fund_class_id` doesn't exist                                                           |
| `ModeOfProcurement::procurements()`                                                                     | `procurements.mode_of_procurement_id` doesn't exist                                                  |
| `ModeOfProcurement::bidModeOfProcurements()`, `Procurement::bidModeOfProcurement()`                     | table `bid_mode_of_procurements` doesn't exist                                                       |
| `ProcurementStage::procurements()`                                                                      | `procurements.procurement_stage_id` doesn't exist (stages are in `pr_lot_prstage`/`pr_item_prstage`) |
| `ProvinceHuc::procurements()`                                                                           | guesses `province_huc_id` (real: `venue_province_huc_id`)                                            |
| `Remarks::procurements()`                                                                               | `procurements.remarks_id` doesn't exist (remarks are in `pr_lot_remark`/`pr_item_remark`)            |
| `Supplier::procurements()`                                                                              | `procurements.supplier_id` doesn't exist (the supplier is on `post_procurements`)                    |
| `MopLot::bidSchedules()`, `MopLot::ntfBidSchedules()`, `MopLot::prSvp()`, `Procurement::bidSchedules()` | join on `procID`; those tables use `ref_id`                                                          |
| `Procurement::scheduleItems()`, `PrItem::scheduleItems()`                                               | `itemable_id` doesn't exist (the column is `itemable_UID`)                                           |
| `ScheduleForProcurementItems::itemable()`                                                               | `itemable_type` holds `perLot`/`perItem`, not class names                                            |
| `Mop::procurable()`                                                                                     | can't resolve on existing rows                                                                       |
| `Supply::details()`                                                                                     | table `supply_details` doesn't exist                                                                 |

### Models without a table

`Administrator`, `Dashboard` (by name), `Province`, `BidModeOfProcurement` and
`SupplyDetail` have no table. Most exist only so Filament Shield could
generate a policy and permissions (e.g. `view_any_administrator`). They're
kept for the policies.

### Other

- **`Mop::boot()`** logs mode changes through a `MopModeChange` class that
  doesn't exist. That logging never runs.
- **Policies.** The `deleteAny`, `forceDelete(Any)`, `restore(Any)`,
  `replicate` and `reorder` abilities check unfilled Shield names such as
  `'{{ DeleteAny }}'`, so v1 always denies them. Ported as `return false;`.
  `RolePolicy::deleteAny` does check `delete_any_role`.
- **Audits.** v1's `config/audit.php` tried to switch off the IP, user-agent
  and URL resolvers under a key the package never read, so v1 records all
  three on every audit row. v2 records them too.
- **`ScheduleForProcurement`** has both `$fillable` and `$guarded = []`. Only
  `$fillable` matters. Keep it: Rector's
  `EmptyGuardedPropertyToUnguardedAttributeRector` is skipped for this reason.

## Opening a modal over a list

- **Changed (user, 2026-12-23): loading indicator.** Opening a modal over a
  list or report (View, Create, Edit, Update, the PR number) shows
  "Loading…" if the server takes longer than 150 ms, and a second click is
  ignored until the first open has finished (before, it cancelled the first
  request and sent another). Closing is unchanged.

## Dashboard (Phase 3)

- **Year filter uses the PR-number prefix** (`pr_number LIKE '2026-%'`), not the
  receipt date. In the current data every PR number starts with `2026-`, so
  "2026" and "All Years" show the same 1,203 PRs. The quarter filter does use
  `date_receipt`.
- **Monthly trend includes early procurement** (2026-12-26): a PR year's chart
  follows the receipt dates, including the year before. It used to cut them to
  the PR year and dropped those PRs.
- **Charts (UI redesign)**: v1 drew the category and fund source doughnuts
  side by side with Chart.js and a right-hand legend. v2 uses Recharts: the
  two are tabs of one breakdown card (default tab: Mode of Procurement, new
  in v2), each with a count and percent list under the doughnut. The data is
  the same. v1's tooltip quirk (percentage set under `legend`, so ignored) no
  longer applies.
- **Unused queries** (not carried over): v1's `HomePage::render()` also
  computed stage/remark (per lot and per item), venue-specific,
  venue province/HUC, category-type and a by-BAC-type duplicate count on every
  load, but the page never displayed them. Its "recent 10 procurements"
  getter was never called at all. v2 only computes what the page shows.
- **Reloading after "All Years"**: v1 drops `selectedYear` from the URL for
  "all" and then defaults back to the current year on reload. v2 keeps
  `selectedYear=all` in the URL, so a reload shows the same view.

## Administrator (Phase 4)

- **BAC Category abbreviation, FIXED**: in v1 the `unique` rule on
  `abbreviation` didn't ignore the record being edited. So saving a BAC
  Category without changing its abbreviation failed with "already been
  taken". v2 ignores the record itself, like every other unique field.
- **BAC Category slug**: optional and never generated, unlike the other
  tables. Kept.
- **Fund Source → Fund Source Group** is optional. v1's dropdown only
  offered active groups; v2 does too, and also keeps the saved one on edit
  (see "Inactive records" below).
- **Supply**: v1's "Supply" admin entry was an empty placeholder (no form, no
  columns). Not ported; supplies are managed in the Supply module (Phase 7).
- **Roles, Permissions, Audit Trail**: Shield's own `view_any_role` etc.
  were never granted outside `super_admin`, so in practice only super admins
  saw them. v2 makes that explicit (super_admin only).
- **UI changes (approved)**:
    - The admin opens in the same tab, inside the normal PMIS layout. Its sidebar link is the last menu item (after BAC), not pinned to the bottom as in v1. The overview page is the hub; dialogs use an emerald header and a light emerald backdrop.
    - Create, edit and view open in a dialog instead of separate pages. v1's
      `/{slug}/create` and `/{slug}/{id}/edit` URLs still work: they open the
      dialog.
    - Every table with an active flag gets an All / Active / Inactive filter.
      v1 only had this filter on BAC Categories.
    - Bidding Statuses have an Active flag (added column
      `bidding_status.is_active`); v1 had none.
    - **Inactive records, CHANGED (user's choice)**: entry forms no longer
      offer them, and the server refuses a newly picked one. v1 listed them,
      except in the MOP create modes, Update Status stages and remarks, and
      the Fund Source Group select. A record that already holds one still shows
      and saves it (`App\Rules\ActiveOrSaved`, `lib/pickable.ts`; for modes,
      any mode already on the PR). Automatic values (mode 1 on a new PR,
      stages 7 and 14 on forwarding) are still set.
    - **Filters and reports, CHANGED (user's choice)**: they list inactive
      values too, so old records stay findable. v1 showed only active ones in
      the dashboard's divisions, the BAC PRs Received stages, fund source
      groups and remarks, and the Procurement Status categories.
- **Users**: v1's three fields (HRIS ID, Employee Name from HRIS, one Role)
  and no delete. Changes from v1:
    - **Employee name comes from HRIS on the server.** v1 saved whatever name
      the picker showed and called a hard-coded HRIS address
      (`192.168.100.162:8081/public/get-employees`) twice per pick. v2 looks the
      employee up through `HrisClient` (configured base URL, cached list).
    - **Editing a super admin, FIXED**: v1 hid `super_admin` from the role
      list for non-super admins, but still let them open a super admin's
      account and save, which silently demoted it. v2 only lets a super admin
      edit a super admin's account.
    - **HRIS down**: a role-only edit still saves (the employee is unchanged);
      picking a new employee needs HRIS.
- **Roles** (`/administrator/shield/roles`, Shield RoleResource):
    - **Who can open it**: v1 checks `hasAnyRole(['super_admin', 'BAC ADMIN'])`.
      Role names are compared exactly and the stored role is "BAC Admin" (a
      second "BAC ADMIN" can't exist: the name is unique, case-insensitive), so
      only super admins could open Roles in v1. Kept as is.
    - **Saving permissions, FIXED**: v1's own CreateRole / EditRole pages
      replace Shield's pages, which are the ones that sync the checked
      permissions. v2 saves the checked permissions as Shield intends, and
      keeps v1's rule that a role named `super_admin` gets every permission.
    - **Guard**: always `web` (the only guard). v1 showed an editable Guard
      Name; any other value would have failed when saving permissions.
    - **Delete, REMOVED (user's choice)**: v1 could delete roles. v2 has no
      delete anywhere in the Administrator module. The `delete_role`
      permission stays, as v1 shares the permission names.
- **Permissions** (`/administrator/permissions`): super_admin only even if
  another role has `view_any_permission`; name required and unique, guard
  `web`, no delete. **Moved (user's choice)**: v1 listed it under System
  Management; v2 shows it under Settings with Users and Roles.
- **Audit Trail** (`/administrator/audits`, v1 AuditResource, read-only):
    - **Who can open it**: v1 checks `hasRole('super_admin') || hasRole('Admin')`.
      There is no "Admin" role, so in practice super admins only. Kept.
    - **Menu**: v1 had its own "System Administration" group; v2 lists it last
      under Settings with Users, Roles and Permissions.
    - **"This Month" tab, FIXED**: v1 used `whereMonth()` alone, which also
      counted the same month of earlier years (e.g. December 2025 in
      December 2026). v2 counts the current month of this year only.
    - **Today / This Week** use UTC day boundaries, as v1 did.
    - v1's 30-second auto refresh and Refresh button are kept; v1's separate
      view page (`/audits/{id}`) opens the details modal.
    - **No Excel export** on Users, as in v1. The v2 starter export was removed;
      the background-export feature stays for later reports (its `/exports` page was removed 2026-12-14: see Reports).
- **Changed (user, 2026-12-23): admin modals.** Shared header and footer. A
  create / edit modal with unsaved changes asks "Discard changes?" on X, Esc,
  an outside click or Cancel. A rejected save on a record form scrolls to and
  focuses the first field with an error.

## Procurements (Phase 5)

- **Changed (user, 2026-12-23): one modal header and footer.** Every
  Procurements modal (the review and Bulk Edit dialogs too) has the light
  green header and the same footer. The Mode of Procurement
  history stays amber.
- **Changed (user, 2026-12-23): View Details modal header.** The same green
  title bar as the other modals ("Procurement Details", "PR No. · type ·
  ABC") with the stage (opens its history), remark and last update at its
  right, then the project and View PR, then the steps. It replaces the chip
  header, on every list that opens the modal.
  The full-page View is unchanged.
- **Changed (user, 2026-12-23): jump to the first error.** A rejected save on
  New / Edit Procurement scrolls to and focuses the first field with an error
  (a dropdown stays closed). The error toast is unchanged.
- **Changed (user, 2026-12-23): "Save", not "Apply".** "Apply to N items" is
  now "Save N items". In Mode of Procurement the Apply buttons are "Save" and
  the question is "Save Changes?" / "Yes, Save". The toasts are
  "Bulk Edit Saved" and "Post Procurement Bulk Edit Saved" (v1 said
  "Applied").
- **Changed (user, 2026-12-23): Mode of Procurement window header.** Update
  per Lot / per Item and Bulk Edit per Lot have the same green title bar as
  the other modals, with "PR No. · type · ABC" (or "N PRs selected"), in
  place of the chips; the project name and the steps are below it.
- **Index**:
    - **Edit link**: shown to users with `edit_procurement`, but the Edit form
      itself needs `update_procurement` (as in v1). A BAC Encoder has
      `update_procurement` only, so they get no Edit link but can open the URL.
      Kept.
    - **Changed (user, 2026-12-10): the screens open over the list.** Create,
      Edit and Update Status are modals and View is a wide modal, instead of
      separate pages. The URL keeps the list's filters and page plus one of
      `?create=1` (with `&early=1`), `?edit=`, `?status=` or `?view=`
      (`&history=` for a stage history), so a reload, Back and shared links
      work. Each modal checks the same permission as v1's page. Saving closes
      the modal and returns to the same list page and filters (v1's Create
      went back to page 1); "Save" (review) and validation errors keep it open.
      v1's page URLs (`/procurements/create`, `/{procID}/edit`,
      `/{procID}/update_status`, `/{procID}/view`) redirect to the list with
      the modal open, so links from MOP, PMU and the reports still work. A
      user with `view_procurement` but not `view_any_procurement` still gets
      the full View page. The Create/Edit "Review before saving" is now shown
      in the form's place instead of a second dialog; fields, rules and
      messages are unchanged.
    - **Remarks filter (changed)**: a PR matches only on its current remark
      (the lot's, or any item's for Per Item). v1 also matched past remarks,
      so "Ongoing" listed PRs since awarded or cancelled. BAC Approved PR
      filters the same way.
    - **"Last Updated"** is the latest of the PR, its stages, remarks and
      post-procurement rows, as in v1.
    - **Changes (UI)**: you can sort by PR Number, Date Receipt, ABC and Last
      Updated; v1 always sorted by PR number, newest first, which is still the
      default. Old v1 links (`?divisionFilter=3&search=…`) still work.
- **Create**:
    - **Success message, FIXED (user, 2026-12-10)**: v1 said "Your Mode of
      Procurement has been created successfully." (a copy-paste slip). v2 says
      "Your Procurement has been created successfully.", like Edit's message.
    - **Per Item**: items are saved in reverse order, so the _last_ item gets
      `{procID}-1`. Kept, since other modules read these IDs.
- **Create / Edit**:
    - v1 wrote the PR, items, mode and stage rows one at a time, so a failure
      left a partial PR. v2 writes them in one transaction.
    - **Changes (UI)**: v1 listed validation errors only in a toast. v2 shows
      the same toast and also marks each field.
- **Edit**:
    - **Blank PR number**: a new one is generated on save; Early Procurement
      uses next year's series. Kept.
    - **New items** get `{procID}-{item_no}` after renumbering. If that ID
      still belongs to another item of the PR (e.g. after deleting one), v1
      overwrites that row instead of adding one. The row keeps its old stage
      and mode rows. Kept.
    - **Removing an item** deletes only its `pr_items` row. Its `mop_item`
      and `pr_item_prstage` rows stay. An item that has a remark can't be
      removed (the `pr_item_remark` foreign key blocks it): v1 errored, v2
      rolls the whole save back. Kept.
- **Update Status**:
    - **Duplicate remarks**: the current remark is pre-selected, so every save
      adds the same remark again as a new history row (Per Lot and Per Item).
      Kept.
    - **Messages**: Per Lot always says "Saved!", even when nothing changed.
      Per Item says "No Changes" only when no stage changed and no remark or
      notes were given.
    - **Validation (Per Item)**: v1 didn't check item values; v2 checks that
      the stage and remark exist, so a bad value gives an error instead of a
      server error.
- **View** (read-only):
    - **Date fields**: "Immediate Date Needed" and "Date Needed" are free text,
      but v1 runs them through its date formatter. Text that looks like a date
      is reformatted ("2026-05-04" → "May 4, 2026", "January 2027" →
      "Jan 1, 2027"); anything else shows as typed. Kept.
    - **Per Item list**: the Details table shows an item once for each Mode of
      Procurement it went through, so an item with two modes appears twice.
      Kept.
    - **Step rules**: PMU opens once the PR (or any of its items) has an award
      and has ever reached stage 7. Supply opens once it has reached stage 14
      and only shows a "Forwarded to Supply" note. Kept.
    - **Mode history, FIXED under the UI permission**: v1's history cards
      mislabelled fields (PhilGEPS as "IB No.", the observers as "Pre-Proc
      Conf", evaluation dates as "Sub/Open Bids"). They also decided what to
      show from the _current_ mode's data. v2 shows past modes with the same
      labels and rules as the current mode. The data shown is unchanged.
    - **Supplier contact modal**: v1 has one, but nothing opens it. Not ported.

## BAC Approved PR and Schedule for PR (Phase 6)

- **BAC Approved PR**:
    - **`pdf.proxy`**: the edit page's `viewPdf()` called a route that doesn't
      exist, but nothing on the page called `viewPdf()`. The page only links
      to the document, and so does v2. Nothing to fix.
    - **View page** (`/bac-approved-pr/{procID}`): empty in v1. v2 shows the
      record read-only.
    - **Changed (user, 2026-12-10): New, Edit and View open as one modal over
      the list** (`?create=1`, `?edit=procID`, `?view=procID`; see
      `docs/modal-pattern.md`). v1's page URLs redirect to the list with the
      modal open. Each modal checks the same permission as v1's page. Saving
      returns to the same list page and filters (v1's Create went to page 1);
      errors, including "already been saved", keep the modal open. View always
      redirects: every role with `view_` also has `view_any_` (checked
      2026-12-10), so there is no full-page fallback. The row menu's "View PR"
      still opens the document itself.
    - **Changed (user, 2026-12-10): the PR number opens the Procurements View
      Details modal** over this list (`?pr=procID`, with the same steps and
      stage history; needs `view_procurement`). In v1 the PR number was plain
      text.
    - **Filters**: every filter option is limited to PRs that have an approved
      PR. The Remarks filter matches a lot remark or an item remark, whatever
      the PR type (unlike the Procurements list). Kept.
    - **Edit**: only the document URL and remarks can change, as in v1.
- **Schedule for PR**:
    - **Changed (user, 2026-12-23): list filters and columns.** New Bidding
      Status and Framework (Yes / No) filters (`filter[status]`,
      `filter[framework]`; other values are ignored), and a "Columns" menu with
      2%, 5% and 30% hidden by default (remembered in the browser).
    - **Picker search**: v1 adds the search with an ungrouped `OR`, so a project
      (Per Lot) or PR-number (Per Item) search can also list PRs or items of
      the other type. Kept.
    - **No selection**: a schedule can be saved without any PR (v1's check is
      commented out); its ABC is then 0. Kept.
    - **Edit**: the type comes from the first linked row. Links whose PR or
      item no longer exists are dropped when the schedule is saved. Kept.
    - **PR No. of picked items, FIXED (display only)**: v1 grouped the picked
      items by a column that doesn't exist, so every item showed the first
      item's PR number until the page was reloaded. v2 shows each item's own
      PR number. The saved links were always right.
    - **Totals**: ABC, 2%, 5% and 30% are recomputed on the server from the
      picked PRs and items, not taken from the page.
    - **Changed (user, 2026-12-10): New and Edit open as a modal over the
      list** (`?create=1&type=perLot|perItem`, `?edit=id`; see
      `docs/modal-pattern.md`). The Per Lot / Per Item choice still comes
      first and now opens the modal. The Select picker loads its results from
      the list, for the open form's type. v1's page URLs redirect to the list
      with the modal open; each modal checks the same permission as v1's page.
      Saving returns to the same list page and filters (v1's Create went to
      page 1); errors keep the modal open.
- **Supply**:
    - **Changed (user, 2026-12-10): Edit opens as a modal over the list**
      (`?edit=supplies.id`), with the same table, Edit / Remarks modals,
      checks, messages and saves as v1's page; it stays open after an
      action, as v1's page did. v1's `/supply/{id}/edit` URL redirects to the
      list's Received tab with the modal open (the list's query is kept).
      Same permission (`update_supply`); an unknown id is a 404.
    - **`supply_po` columns**: the local copy of the v1 database had not run
      v1's `2026_04_13_000001_alter_supply_po_replace_batch_no_with_new_fields`,
      so it had no `description`, `deadline`, `date_of_delivery` or
      `date_of_acceptance` columns. v2's
      `2026_12_07_000000_add_v1_supply_detail_columns_to_supply_po_table` adds
      them when they are missing (a database where v1 already ran its migration
      is left alone). v1's drop of `batch_no` and `soa_amount` is not repeated.
    - **Date Forwarded from PMU, FIXED (display only)**: v1's list printed the
      stored UTC `pmu_po.forwarded_to_supply_at` as-is, 8 hours early. v2 shows
      Manila time, like the PMU edit page.
      The edit page header shows the same timestamp as a Manila date (v1 showed
      `supplies.date_forwarded`, the UTC date, which can be a day earlier).
    - **Date Received from End User, FIXED**: v1's bulk edit filled this
      date-and-time field with a plain date, which the input can't show, so
      saving blanked it unless it was typed again. v2 fills it correctly. The
      value is stored as typed (Manila wall time), as v1 does.
    - **Date Forwarded to Budget, FIXED**: v1's bulk edit has no field for it
      and set it to empty on every save. v2 leaves it alone.
    - **Bulk edit scope**: v2 only saves the selected rows that belong to the
      record's own PO / Contract No.
    - **Not ported**: the "Supply Category" / "Sub Category" boxes and their
      panels (marked "Sample UI Only" in v1; they saved nothing), the single
      "Mark as Received" modal and the edit page's `save()` (nothing on v1's
      pages opened or called them).
    - **Bulk receive**: the date is a plain date and overwrites the remarks of
      every selected record, as in v1.
    - **Changed (user, 2026-12-14): list UI rework, step 1** (page body only;
      same data, permissions, endpoint and messages as v1; the 15 s poll is
      kept). A ticked Pending Receipt row is green. The inline "N selected /
      Clear / Receive" block is a floating pill at the bottom of the page
      (count, red Clear, green Receive (N); only with `update_supply`, on the
      Pending tab, with 1+ ticked). Switching tabs clears the ticks (v1 kept
      them). No amber tint: Supply has no overdue data.
    - **Changed (user, 2026-12-14): list UI rework, step 2.** The pill's
      count opens a "Selected PO / Contracts (N)" dialog: a card per PO /
      Contract No. with its Date Forwarded and a red X to remove it, Clear
      all / Close / Receive (N). Client-only; same endpoint as v1.
    - **Changed (user, 2026-12-14): Bulk Mark as Received dialog, step 3**
      (same fields, `POST /supply/receive`, messages and permission). Fixed
      emerald header, scrolling body, fixed footer with the record count,
      rounded corners. New review step: "Receive" opens a review (PO /
      Contract Nos., Date Received, Remarks), then "Confirm Receive" or "Go
      Back & Edit" (v1 saved straight away). A server error returns to the
      form.
    - **Changed (user, 2026-12-14): list UI rework, step 4.** The per-page
      choices are 5, 10, 25, 50 (v1: 10, 25, 50; default still 10). The
      Pending tab has a Status column: an amber "Awaiting receipt" pill and
      "Forwarded today" / "N days since forwarded" (whole Manila calendar
      days from Date Forwarded, computed in the browser). Display only.
    - **Changed (user, 2026-12-14): list UI rework, step 5.** Pending
      Receipt is amber and Received emerald: solid when selected, white with
      a coloured border when not. **The list opens on Received** (v1 opened
      on Pending Receipt): `SupplyController::index` treats a missing
      `filter[tab]` as Received; Pending is `filter[tab]=pending`, which the
      tab button sends. Test:
      `SupplyTest::test_received_is_the_default_tab_and_pending_is_one_filter_away`.
    - **Changed (user, 2026-12-14): Edit modal, step 6** (layout only; same
      fields, conflict check, `PUT /supply/{id}/po`, messages and
      permission). The inline "Ready for bulk editing" strip is a floating
      pill inside the modal (count, red Clear, Edit); selected rows are
      green. No summary chips or lock notes: `SaveSupplyPo` has no state
      rule to show (it saves the same six fields on every selected row).
    - **Changed (user, 2026-12-14): the PO / Contract No. opens a modal**
      with its PRs / items (the chevron and expanded row are gone; v1
      expanded the row). Same table, columns and pager as v1's expanded
      table; Title / Description and Description / Item(s) clamp to two
      lines (full text on hover). Same data and permission (list access).
    - **Changed (user, 2026-12-14): a PR number opens the Procurements View
      Details modal** over the list (`?pr=procID`, with its steps and stage
      history; needs `view_procurement`), in the PO / Contract modal and in
      the Edit modal (v1 opened the View page in a new tab; Ctrl / Cmd /
      middle-click still do). `?edit=` is kept while it is open. Test:
      `SupplyTest::test_the_pr_number_opens_the_procurements_view_details_modal`.
    - **Changed (user, 2026-12-14): Edit modal dialogs layout, step 7**
      (layout only). The Edit — Supply Details and Edit Remarks dialogs use
      the fixed emerald header / scrolling body / fixed footer layout, with
      rounded bottom corners (the old layout left them square).
    - **Changed (user, 2026-12-23): date filter.** A From / To range beside
      the tabs filters the open tab's own date: Date Forwarded from PMU on
      Pending (Manila calendar days), Date Received on Received. Both ends are
      included and either may be blank (`filter[from]`, `filter[to]`). Only
      the open tab's count follows it, and switching tabs clears it.
    - **Changed (user, 2026-12-23): pinned columns.** On the Pending tab the
      PO / Contract No. now stays put beside the checkbox when the table scrolls sideways
      (tablet width up).
    - **Changed (user, 2026-12-23): unsaved-changes warning.** The Edit —
      Supply Details, Edit Remarks and Bulk Mark as Received dialogs ask
      "Discard changes?" on X, Esc, an outside click or Cancel when something
      was typed or changed (the prefilled date alone does not count). Not
      while a save is running; a successful save closes without asking.
    - **Changed (user, 2026-12-23): Supply modals.** All use the shared header
      and footer; Close buttons are outlined like Cancel. A rejected save on
      Edit — Supply Details also scrolls to and focuses the first field with an
      error. The error toast is unchanged.
- **Reports (Phase 8)**:
    - **Exports run in the background**: v1 built the Excel file while the
      user waited. v2 queues it; the report page shows a loading overlay
      ("Preparing your export"; it can only be closed if it fails or has not started after 15 s) and downloads the file as soon as it
      is ready (changed, user, 2026-12-14: it used to redirect to an Exports
      page; that page and `/exports` are gone; `GET /exports/{id}/status` and
      `/download` remain, owner only). The queue worker needs about 200 MB for the
      largest file (PMR CAT A, a full year): run it with
      `php -d memory_limit=512M artisan queue:work --memory=512`.
    - **PMR CAT A**: the page reads the mode of Per Lot PRs only (a Per Item
      PR shows "Multiple" and no bidding / SVP dates); the export reads every
      PR's lot modes. Kept.
    - **PMR CAT B and PR's Received CAT B**: paged by PR, but a Per Item PR is
      shown as one row per item. v1 loaded every PR of the report on every page
      to count rows; v2 counts them in SQL.
    - **Changed (user, 2026-12-14): PMR (CAT A and B) list UI rework**
      (page body only; same 71 columns, filters, page sizes, permission and
      background export). Full-width page with the shared list look (search,
      Filters button with chips and Clear all, pinned PR Number column,
      bottom pager); Year is a box in the toolbar and Export sits at the
      right. Filters travel as `filter[...]` (v1's flat `?year=&mode=` links and
      the export request still work). No sorting (v1 had none). A PR number
      opens the Procurements View Details modal over the report
      (`?pr=procID`, needs `view_procurement`; without it the chip is plain;
      v1 had no link). A CAT B item row opens its PR. A row menu / row-detail
      modal was tried and removed: the report has no actions beyond filter and
      Export. Tests: `PmrTest` (`filter[...]` params, the `?pr=` modal). The
      shared pieces (`reportDataColumns()` in `report-table.tsx`) are for the
      other reports.
    - **Changed (user, 2026-12-14): PR's Received (CAT A / B) list UI rework**
      (same columns, filters, page sizes, permission, export). Same list look
      as PMR: full width, search, a Date received from–to pair, the Filters
      panel (Cluster, PR Stage, Fund Source, Fund Source Group, Current Mode,
      Remarks) with chips, pinned PR Number, Export at the right. Filters
      travel as `filter[...]` (flat v1 links still work); a PR number opens
      the Procurements View Details modal (`?pr=`, `view_procurement`; v1
      opened a new tab).
    - **Changed (user, 2026-12-14): Procurement Status UI rework** (same
      data, totals, summary, filters and export). Full width; the toolbar
      matches the lists (search, Year, Quarter, the Filters panel with chips
      for PMO/End-User, Source of Funds and Category, Export). The two tables
      keep their grouped headers and pagers (a DataTable can't draw them); the
      Code (PAP) column is pinned and a Code (PAP) opens the Procurements View
      Details modal (`?pr=`, `view_procurement`; v1 opened a new tab).
      The filters stay flat in the URL (names, not ids).
    - **Changed (user, 2026-12-14): every report's Export waits on the page**
      (see Exports above): the same overlay for PMR, PR's Received and
      Procurement Status.
    - **PR's Received CAT B, IB No of Per Lot PRs, FIXED**: v1's page looked
      up the bid schedule by the mode's uid alone (not unique across PRs), so
      it could show another PR's IB No. v2 matches PR and uid, as v1's export
      does.
    - **PR's Received**: the page limits the Remarks filter to Per Lot PRs;
      the exports don't. CAT A's export puts Current Mode before Remarks and
      writes Immediate Date Needed as entered; CAT A export item rows take the
      PR's remark, award and PO. Approved PPMP shows the stored value ("0")
      when not approved (the export's cell is empty). Date Forwarded to Supply
      is the date of the stored UTC time. All kept.
    - **Procurement Status export, FIXED**: v1 started the data at A6 with a
      custom start cell. A6 (the blank section row) was never written, so
      Laravel Excel restarted every 1,000-row chunk at A6: in a report of more
      than 1,000 rows, rows 1,006 on overwrote rows 6 on, mixing two PRs' cells
      in one row and dropping rows (2026 Q4 on the dev data: 1,440 rows instead
      of 1,451). v2 writes every row. Up to 1,000 rows v1 and v2 match cell for
      cell (2026 Q1: 677 rows), except the totals, which v2 rounds to cents (v1's
      float sums showed e.g. 40372587.399999976; the printed figure is the same).
    - **Procurement Status**: a completed Per Item PR lists all its items,
      while the totals count only items whose latest stage is 7 (the others
      go to the on-going budget); "Showing X to Y" counts PRs while "of N"
      counts rows. Kept. The totals and summary are loaded after the page.
    - **Sorting**: lists sorted by date received or PR number also sort by
      procID, so paging (and export chunks) are stable when values repeat.
    - **Parity (2026-12-07, dev data)**: PMR A, PMR B, PMR A mode=2 and PR's
      Received A/B (all, Mar–Jun, mode=2) exports are cell-for-cell identical to
      v1's export classes (sorted rows).
- **Changed (user, 2026-12-23): BAC Approved PR modal.** New, Edit and View
  use the shared header and footer.
- **Changed (user, 2026-12-23): Schedule for PR modals.** New / Edit Schedule,
  Select and Select Procurement Type use the shared header and footer. A
  rejected save also scrolls to and focuses the first field with an error. The
  error toast is unchanged.

## PMU

- **Changed (user, 2026-12-10): Update opens as a modal over the list**
  (`?edit=NOA number`), with the same table, Edit / Forward to Supply /
  Remarks modals, checks, messages and saves as v1's page; it stays open
  after an action, as v1's page did. v1's `/pmu/{NOA}/edit` URL redirects to
  the list's Received tab with the modal open (the list's query is kept).
  Same permission (`update_pmu`); an unknown NOA is a 404.
- **Changed (user, 2026-12-14): list UI rework, steps 1 and 2** (page body
  only; same data, permissions, endpoint and messages as v1; the 10 s poll is
  kept).
    - **Row tints:** a ticked Pending Receipt row is green; a Received NOA
      with any PO whose issuance badge tone is red or orange (Exceeded /
      Overdue) is amber (matched on `tone`, since labels carry counts, e.g.
      "2 Overdue").
    - **Floating selection bar** (as on the MOP list) replaces v1's inline
      "N selected / Clear / Receive" block: shown only with `update_pmu`, on
      the Pending Receipt tab, with at least one NOA ticked.
    - **Selected NOAs dialog** (opens from the bar's "N NOAs selected", as
      MOP's Selected PRs): a card per NOA with remove (X), Clear all, Close
      and Receive (N); its "N PRs" opens the existing View Details modal.
    - **Mark as Received** (`POST /pmu/receive`, unchanged) gained a review
      step: the "Receive" button shows the NOAs, Date Received and Remarks,
      then "Confirm Receive" saves ("Go Back & Edit" returns). v1 saved
      straight away.
    - **Tabs:** switching tab clears the ticked NOAs (v1 kept the selection
      across pages only, which is still the case).
    - **Pagination:** added 5 per page (options 5 / 10 / 25 / 50, default 10) in `PmuIndexQuery::PER_PAGE_OPTIONS`; it was 10 / 25 / 50 before.
    - **View Details modal:** fixed header with a scrolling body and rounded
      corners (layout only).
- **Changed (user, 2026-12-14): status labels per NOA row on the list**
  (display only; no server change, same data as v1).
    - **Pending Receipt** has a Status column: an amber "Awaiting receipt"
      pill and "Forwarded today" / "N days since forwarded" (whole Manila
      calendar days from Date Forwarded).
    - **Received, PO Status:** the labels stay ("2/5 Ready to Forward", ...).
      A thin progress bar with "N/total forwarded" is added, shown only
      while a NOA is partly forwarded (not with none or all forwarded). The
      counts are read from the server's "{n}/{total} {label}" badge labels.
    - **Received, PO Issuance:** shows the most urgent label only (the
      server lists Exceeded, Overdue, Due Soon in that order) with "+N" for
      the others; hovering lists them all. v1 listed every label.
- **Changed (user, 2026-12-14): expanded PO table** (`pmu-rows.tsx`, used
  by the expanded NOA row and View Details; display only, same columns and
  data). A row with an Exceeded / Overdue PO is tinted amber. In the
  expanded row the issuance pill is no longer repeated under PO Date
  Deadline (the PO Issuance column shows it); View Details has no status
  columns, so it keeps the pill there. Long titles are cut to two lines
  (full text on hover).
- **Changed (user, 2026-12-14): Mark as Received dialog layout** (layout
  only; same fields, `POST /pmu/receive`, messages and permission). Fixed
  emerald header, scrolling body, fixed footer with the record count,
  rounded corners (as the Update modal's dialogs). Its review step is
  recorded under the selection bar entry above.
- **Changed (user, 2026-12-14): list tabs.** Pending Receipt is amber and
  Received emerald: solid when selected, white with a coloured border when
  not.
- **Changed (user, 2026-12-14): the list opens on Received** (v1 opened on
  Pending Receipt). `PmuController::index` treats a missing `filter[tab]` as
  Received; the Pending tab is `filter[tab]=pending`, which the tab button
  sends. Test: `PmuTest::test_received_is_the_default_tab_and_pending_is_one_filter_away`.
- **Changed (user, 2026-12-14): Update modal UI rework, steps 3a and 3c**
  (`pmu-edit-dialog.tsx`; layout only: same fields, checks, endpoints and
  messages as v1; Edit, Forward to Supply and Remarks rules unchanged).
    - **3a:** v1's inline "N item(s) selected / Clear Selection / Edit /
      Forward to Supply" strip is a floating bar at the bottom of the modal
      (sticky in its scrolling body). Rows are green when ticked and amber
      when the PO is Exceeded / Overdue (`issuance`). Forward to Supply still
      shows only when every chosen row is complete and at least one is not
      forwarded.
    - **3c:** the Edit PO / Contract Details, Forward to Supply and Edit NOA
      Remarks modals share one layout: fixed emerald header, scrolling body,
      fixed footer, rounded corners.
    - **3b:** "Linked PRs / Items" header shows summary chips (Ready to
      Forward, Forwarded, Overdue / Exceeded counts). An amber lock note on
      the floating bar says why Forward to Supply is hidden (an item's PO
      details are incomplete, or all selected are already forwarded). The
      Edit modal hints that items already Forwarded to Supply keep that
      status when PO Status is set to Auto (what `SavePmuPo` already does).
    - **Changed: Forward to Supply has a review step.** The "Forward to
      Supply" button after the date shows the NOA, date and items (and the
      "already forwarded" note), then "Confirm Forward" posts the same
      `POST /pmu/{noa}/forward` with the same payload and messages ("Go Back
      & Edit" returns). v1 confirmed straight from the date.
    - **Changed: Contract Amount** (Edit modal) shows as `1,234.50` once the
      field is left; the value sent stays a plain number (server rule
      `numeric` unchanged).
- **Changed (user, 2026-12-14): the NOA row no longer expands.** v1 expanded
  a NOA row (chevron) to show its PRs / items; now a click on the Notice of
  Award Number opens them in the "Linked PRs / Items" modal (the one View
  Details opens), on both tabs. The chevron, the expanded row and the
  separate "PRs" column are gone. Same data and permission as v1's expand
  (list access only). The server's `expanded` prop (and its `?noa=` load)
  was removed; the modal's rows come from `noaDetails`.
- **Changed (user, 2026-12-14): a PR number opens the Procurements View
  Details modal** over the list (`?pr=procID`, with its steps and stage
  history; needs `view_procurement`), in the "Linked PRs / Items" modal and
  in the Update modal (v1 opened the View page in a new tab; Ctrl / Cmd /
  middle-click still do). `?edit=` is kept while it is open. The NOA modal's
  prop is now `noaDetails` (`details` is the PR modal, from
  `ProcurementViewData::modalProps`). Tests:
  `PmuTest::test_the_pr_number_opens_the_procurements_view_details_modal`.
- **Changed (user, 2026-12-23): unsaved-changes warning.** The Edit PO /
  Contract Details, Edit NOA Remarks, Forward to Supply and Mark as Received
  dialogs ask "Discard changes?" on X, Esc, an outside click or Cancel when
  something was typed, changed or a PDF was picked (prefilled dates alone do
  not count). Not while a save is running; a successful save closes without
  asking. A save refused with "Contract Amount Mismatch" still counts as
  unsaved.

- **Changed (user, 2026-12-23): pinned columns.** On the Pending tab the
  Notice of Award Number now stays put beside the checkbox when the table scrolls sideways
  (tablet width up).
- **Changed (user, 2026-12-23): PMU modals.** All use the shared header and
  footer; Close buttons are outlined like Cancel. A rejected save on Edit PO /
  Contract Details also scrolls to and focuses the first field with an error.
  The error toast is unchanged.

## Mode of Procurement (Phase 9)

- **Not ported (user, 2026-12-07)**: v1's Create page (mop_groups / mops,
  both empty) and its generic Update / Edit / View pages. Their URLs go to the
  list, or to the PR's Update per Lot / per Item page.
- **Update per Lot, Add Mode below the card (user, 2026-12-11)**: as in the
  Per Item Edit modal, Add Mode of Procurement sits on its own row under the
  mode card (was inside it). For BAC decision (mode 1) shows only the
    - Add Mode of Procurement button, with no card, as v1; the same in the Per
      Item Edit modal and the single-item modal (user, 2026-12-11). Same rules for
      when Add shows. UI only.
- **Update per Lot history (user, 2026-12-11)**: the "History (N)" toggle
  and inline list are replaced by the amber History icon (count badge) in
  the mode card's header (next to Add for For BAC decision), which opens the
  same History modal as Per Item (`HistoryListDialog`). Pencil rules, the
  "Permission Denied" toast and the `editing_index` save are unchanged. UI
  only.
- **Update per Lot lock note (user, 2026-12-11)**: when v1's rule greys out
  the mode card (post-procurement data or forwarded, without
  edit_mode::of::procurement), an amber note above the card says why and
  that the permission is needed; the Post step shows the same note when it
  is greyed out after forwarding. UI only.
- **Update per Lot Remove (user, 2026-12-11)**: while a mode added with Add
  is not saved yet, a red Remove button in the mode card header drops it
  (as the single-item modal), instead of Cancel → Discard. UI only.
- **Update per Item single-item modal, as Per Lot (user, 2026-12-11)**: Add
  Mode of Procurement below the card; History icon opening the History modal
  (now with v1's pencil for edit_mode::of::procurement, saving with
  `editing_uid` as the multi-item modal); an amber note when the inputs are
  locked by award data. UI only.
- **Update per Item with ONE item (user, 2026-12-10)**: a Per Item PR with a
  single item opens `single-item-update-dialog.tsx` (the Per Lot single-card
  layout) instead of the multi-item list. UI only: it saves through the same
  Per Item endpoints and rules (mop_item, award per item, item stages). PRs
  with 2+ items keep `ItemUpdateDialog` (selection, Bulk Edit, paging).
- **Update per Item, one item's Edit saves like v1 (user, 2026-12-14)**: the
  per-card Edit of one item saves through `/modes` (v1's row save), not
  `/bulk`, so a field can be cleared again. Several items together still use
  Bulk Edit (filled fields only, "Cannot Clear Existing Data"). Add Mode of
  Procurement still uses `/bulk` with `add_mode`.
- **Update per Item, Bulk Edit "No Changes" (user, 2026-12-14)**: when the
  save finds nothing to change, Bulk Edit says "No Changes" (v1 always said
  "Bulk Edit Applied"). A rejected save shows its own error and keeps the
  window open (changed, user, 2026-12-23; v1 and v2 before said "Bulk Edit
  Saved").
- **Update per Item, per-card Edit (user, 2026-12-11)**: each item card has
  an Edit button that opens Bulk Edit for that item only (For BAC decision
  items show Add Mode of Procurement, which opens Bulk Edit's add form), and
  each not-yet-forwarded Post card has an Edit button that opens Post Bulk
  Edit for that item. UI only: same endpoints, checks and confirm questions
  as selecting the item and clicking Edit; the checkbox selection is left as
  it was.
- **Update per Item Edit modal layout (user, 2026-12-11)**: the Bulk Edit
  modal is titled by what it does: "Edit Mode of Procurement" (one item),
  "Bulk Edit Mode of Procurement" (several) or "Add Mode of Procurement"
  (add form). It is laid out as Update per Lot: the item (or the items as
  chips) on top, then one card with the mode select in its green header and
  the schedule fields below, and the Add Mode of Procurement button on its
  own row under the card (right); Close / Apply in a fixed footer. Same rules, values, confirm and saves as v1. UI only.
- **Post Procurement edit modal layout (user, 2026-12-11)**: the Post Bulk
  Edit modal (`PostBulkDialog`, shared by Update per Item and the list's
  Bulk Edit per Lot) is titled "Edit Post Procurement" for one item / PR and
  "Bulk Edit Post Procurement" for several. It is laid out as Update per
  Lot's Post step: what is edited on top (`EditTargets`: one as a strip with
  description and amount, several as chips), then one "Post-Procurement
  Data" card with the nine award fields. Same values, confirm and saves.
  UI only.
- **Update per Item footer (user, 2026-12-11)**: the 2+ item modal has only
  **Close** (was Cancel + Save). Its cards are read-only, so Save had nothing
  of its own to send; every change is saved by its Edit / Forward dialog.
  The single-item modal and Update per Lot keep Save. It also has no
  "Discard changes?" check and no card Remove (×) button any more: nothing
  is edited inline, so there are never unsaved changes or unsaved mode rows
  (user, 2026-12-11). The single-item modal and Update per Lot keep both.
- **Update per Item status chips and filter (user, 2026-12-11)**: each item
  card shows its status from the current mode row: Needs mode (none, or For
  BAC decision), "x/y required" (fields Post Procurement needs, filled),
  or Ready for Post (`itemPostEligible`). A strip above the list counts each
  status and filters the cards (All / one status). Forwarded shows only on
  the Post Procurement tab's cards, and the Mode of Procurement tab's card
  header has no IB No. (it is in the expanded card) (user, 2026-12-11). UI
  only.
- **Update per Item search (user, 2026-12-11)**: a PR with more than 10
  items gets a search box above the strip (item no. or description, any
  case). The strip counts what the search found; the status filter applies
  on top. The Post Procurement tab has the same search (from 11 eligible
  items); its paging and "Select all" follow what the search found, and
  items ticked before searching stay ticked. UI only.
- **Update per Item selection guidance (user, 2026-12-11)**: with items
  ticked, cards Bulk Edit would not accept together with them are dimmed
  (still selectable), and a hint offers "Select all matching (N)". A selection
  Bulk Edit would refuse shows v1's reasons in an amber note before Edit is
  clicked (Edit still shows v1's toast). "Select all N items" ticks every
  item in the list (all pages, current filter). Same checks as v1's
  validateBulkEditSelection(), shared with the Edit button. UI only.
- **Update per Item card body (user, 2026-12-11)**: an expanded item card
  shows its current mode as text and its schedule as read-only label /
  value pairs (`RoundSummary`: same groups and show rules as the form; dates
  as "Dec 1, 2026"; empty fields Post Procurement needs read "Not set"),
  instead of a form of disabled inputs. UI only.
- **Update per Item Post card body (user, 2026-12-11)**: an expanded Post
  Procurement card shows the nine award fields read-only (`PostSummary`:
  same sections as the form, supplier by name, amount with ₱, dates as
  "Dec 1, 2026"). On items not yet forwarded, the six fields per-item Forward
  to PMU needs read "Not set" while empty. Changes go through the card's
  Edit (Post Bulk Edit). UI only.
- **History rounds read-only (user, 2026-12-11)**: an expanded history round
  (`HistoryItem`) shows its schedule as read-only label / value pairs
  (`RoundSummary`) instead of disabled inputs, in Update per Lot, the
  single-item modal and the per-item History modal alike. The pencil still
  opens the Edit History Record form. UI only.
- **Update per Item history (user, 2026-12-11)**: in the 2+ item modal,
  each card with earlier modes has an icon-only History button (with the
  count) in its header that opens a History modal (`HistoryListDialog`,
  newest first); the inline History toggle is gone. Items whose current mode
  is For BAC decision can now show their history too. In that modal a round
  (not For BAC decision) shows v1's pencil for users with
  edit_mode::of::procurement; it opens the Edit History Record modal over it
  and saves with `editing_uid`, as v1 and Update per Lot.
- **List** (parity audit 2026-12-10, `docs/mop-parity.md`):
    - **SVP status** is always "Pending": v1 reads `pr_svps.resolution_number`,
      which v1's own 2026_01_15 migration renamed to `resolution_number_mop`.
      Kept.
    - **Select-all box, v1 (user, 2026-12-10)**: ticking replaces the
      selection with this page's Per Lot PRs; unticking clears the whole
      selection (picks from other pages too); it resets after any page,
      filter or per-page change.
    - **Expanded Per Item table, v1 (user, 2026-12-10)**: 5 / 10 / 25 / 50
      items per page (default 10), one value for every expanded PR; the
      selector shows only while the PR has more items than that.
    - **Changed (user, 2026-12-10): Update opens as a modal over the list**
      (`?update=procID`), Update per Lot or Update per Item by the PR's type.
      Same fields, rules, messages, saves and permission as v1's pages; the
      modal stays open after a save, as v1's page did. v1's page URLs
      (`/{procID}/update-per-lot`, `/update-per-item`, `/update`, `/edit`)
      redirect to the list with the modal open. New: closing with unsaved
      changes asks "Discard changes?" (v1 had no such question).
    - **Changed (user, 2026-12-10): Bulk Edit ("Edit (N)") opens as a modal
      over the list** (`?bulk[]=procID…`), with the same tabs, checks,
      messages and saves as v1's page; it stays open after an action, as
      v1's page did. v1's `/mode-of-procurement/bulk-edit?items[]=` URL
      redirects to the list with the modal open.
    - **Changed (user, 2026-12-10): Current Mode is plain text** in the list,
      the expanded Per Item rows and the Selected panel (was a blue badge).
    - **Changed (user, 2026-12-10): the PR number opens the Procurements View
      Details modal** over the list (`?pr=procID`, with the stage history;
      needs `view_procurement`). v1 opened the View page in a new tab;
      Ctrl/middle-click still opens a new tab.
    - **Changes (UI)**: "Edit (N)" and the row menu show only with
      `update_mode::of::procurement` (v1 showed the bulk button and then gave
      403); the search is trimmed; paging inside an expanded row works (v1's
      links reloaded the page and closed the row).
- **Whole module, v1 (user, 2026-12-10, parity audit)**:
    - **Unexpected errors**: a save or forward that fails is logged and shown
      as v1's toast ("Save Failed" / "Forward Failed", v1's texts); the page
      keeps the user's input (`App\Support\Mop\SaveFailure`). Before, v2
      showed the error page.
    - **Re-forwarding** (changing the date of an already forwarded PR) is
      allowed whatever the award details are now; only the first forward
      needs them complete.
    - **No Remove (X)** on a new, unsaved row: v1 had none (reload to drop
      it).
- **Update per Lot (parity audit 2026-12-10)**:
    - **"Every row needs a mode"**: v1's exact text, "Please check the
      following errors: The form.items.N.mode_of_procurement_id field is
      required." (one per empty row, N from 0, oldest first).
    - **A row with both a bid schedule and an SVP row** (a saved bidding row
      changed to an SVP mode keeps its uid): its SVP fields come from the
      SVP row only, blanks included; PhilGEPS / Ads fall back to the bid
      schedule. As in v1.
    - **Award details "Prerequisites not met"**: checked against the saved
      modes (v1 used the page's unsaved rows); toast titled "Validation
      Failed" (v1: "Invalid Action"). Kept.
- **Changed (user, 2026-12-23):** "Apply" is now "Save" (buttons and the
  questions below: "Save Changes?" / "Yes, Save").
- **Confirm questions, v1 (user, 2026-12-10)**: Bulk Edit per Lot asks
  "Apply Changes?" before both modals' Apply; Update per Item asks "Apply
  Changes?" (Bulk Edit), "Apply Changes?" / "Apply post-procurement changes
  to selected items?" (Post Bulk Edit) and "Forward to PMU?" (Forward), as
  v1. Update per Lot and Bulk Edit's Forward ask nothing, as v1. They are
  nested dialogs (No, Cancel / Yes, …), not SweetAlerts, so they work over
  the open modal.
- **Update per Item (parity audit 2026-12-10), v1 (user)**:
    - **Schedule errors** are titled "Schedule Validation Failed" (from the
      history modal: "Validation Failed"); several errors are written as
      v1's "• " list (shown inline, as SweetAlert drops line breaks).
    - **Bulk Edit modal**: the mode select is also locked while the inputs
      are locked and while the + (Add Mode) button shows; + is disabled
      while the inputs are locked.
    - **Re-forwarding** an item still needs its six award fields: v1's
      pencil runs the same check as the first forward.
    - **The NOA receipt date** must be a date (v1 didn't check; the input
      only gives dates). Kept.
- **Bulk Edit per Lot (parity audit 2026-12-10), v1 (user)**:
    - **A row with both a bid schedule and an SVP row**: on this page its
      SVP fields, PhilGEPS / Ads included, come from the SVP row only (v1's
      Bulk Edit has its own map; Update per Lot falls back for PhilGEPS /
      Ads).
    - **Post Bulk Edit failure**: "Error!" with "Failed to update
      post-procurement data: " and the error's own text, not logged, as v1.
    - **"No valid mode selected for PRs: …"** has no final full stop.
    - **`savePost()`** (one award for every eligible PR): nothing on v1's
      page calls it; not ported.
- **Error toasts**: v1 listed every schedule error in one toast. Inertia
  passes one message per field, so v2 joins the messages into one.
- **Update per Item (9e)**, kept as v1 does:
    - **PMU PO date (changed 2026-12-26, user approved; kept as v1 until then)**:
      per-item Forward to PMU writes the ten-days-after-NOA date to
      `pmu_po.po_date_deadline`, as Update per Lot does. v1 wrote it to
      `po_date`, so forwarding again replaced a PO date entered in PMU. Rows
      forwarded before the change keep their `po_date` and have no deadline
      until forwarded again (dev data then: all 37 per-item PMU POs).
    - **Bulk Edit "Add Mode"** (user, 2026-12-10, differs from v1): adds a new
      round after each selected item's current one (v1 changed the current row
      in place, so a second bidding number was rejected).
    - **A mode change** on a saved row rewrites the mop_item uid
      (MOP-{mode}-{order}). Its old bid schedule / SVP row stays under the old
      uid and is no longer shown.
    - **A new mode row** takes the item's highest saved mode_order plus one.
    - **Award details**: only the award resolution number is required (per
      lot also needs its date). The supplier's NOA receipt date alone does not
      trigger validation, but it is still saved when another item has data.
    - **Post Bulk Edit** writes all nine values to every selected item, blanks
      included. It does not update stages.
    - **Forward to PMU**: needs six award fields per item (no NOA receipt
      date). The button shows once one selected item has all seven.
    - **Inline inputs** lock once an item has award details (no
      edit_mode::of::procurement). Inline inputs do not lock after forwarding.
    - **Every item must have a mode** to save, Bulk Edit included.
- **Update per Item: v1 kept on purpose (user, 2026-12-07: "just replicate
  what the v1 has")**:
    - The PMU PO date above stays as v1 writes it.
    - The server does not check which rows the page locked (history rows; an
      item's current row once it has award details). v1 only disables those
      inputs and hides the history pencil from users without
      edit_mode::of::procurement.
    - Re-forwarding an already forwarded item is not checked on the server;
      v1 only shows the pencil to edit_mode::of::procurement.
    - Post Bulk Edit saves its values unchecked.
    - When Bulk Edit's save is rejected (e.g. another item has no mode),
      nothing is saved but "Bulk Edit Saved" is still shown (v1; changed in v2,
      user, 2026-12-23: the save's own error is shown).
    - Items are paged 10 / 20 / 50 / 100, as in v1.

### List columns

- **Changed (user, 2026-12-23):** the row controls and PR Number stay pinned
  while the list scrolls sideways; a "Columns" menu hides columns (hidden by
  default: Date Receipt, Early Procurement, Source of Funds, Last Updated;
  remembered in the browser). A Per Item PR shows "N items" under Current
  Mode, which opens its items, and "—" under IB Number and Status (v1
  repeated "See items ↓" in all three).

### Modal header and footer

- **Changed (user, 2026-12-23):** every MOP window uses the shared header and
  footer (the confirm popups are unchanged); Close / Cancel buttons are all
  outlined.

### Unsaved changes

- **Changed (user, 2026-12-23): unsaved-changes warning.** These dialogs ask
  "Discard changes?" on X, Esc, an outside click or Cancel / Close when
  something was changed and not saved: Update per Item's Edit / Add Mode of
  Procurement, Post Bulk Edit (also from Bulk Edit per Lot), Edit History
  Record, both Forward to PMU dialogs (a changed date), and the Bulk Edit per
  Lot window itself (its Edit form). After a successful Apply / Save they do
  not ask; after a rejected one they do. Not while a save is running. The
  Update per Item list window still never asks (nothing is edited in it).

### Bulk Edit per Lot

- A mode-only change (no schedule fields) still writes a blank `bid_schedules`
  or `pr_svps` row for the mode, and says "Schedule Added!". Kept.
- The re-forward date change is not checked on the server (as Per Item).
- v1's "ABC Threshold Mismatch" toast was written with `'₱'` in a single
  quoted PHP string, so it showed the text `₱200K` instead of the peso
  sign. _Fixed (approved 2026-12-09)_: v2 shows ₱200K.

## Reports: dates in the Excel exports

- "Date Forwarded to PMU" and "Date Forwarded to Supply" are printed as the
  stored date (`M d, Y`). _Fixed (2026-12-25)_: the stored value is now Manila
  time, so these are Manila dates.

## API

- **`GET /api/spr-per-lot-prs`** (v1 `Api\PerLotContractController`): ported
  2026-12-10 with the same query, order and `{"data": [...]}` shape. Like v1 it
  needs **no sign-in**: anyone who can reach the server can read Per Lot PR
  numbers, projects, categories, PO/contract numbers and suppliers. Kept for
  the systems that already call it. No rate limit, as in v1. CORS is
  Laravel's default (`api/*`, any origin), the same as v1's `config/cors.php`.
- **`GET /api/procurements` and `GET /api/procurements/{procID}`** (v1
  `Api\ProcurementController` + `ProcurementResource`): ported 2026-12-10,
  same fields, nested lookups and `{"data": ...}` wrapping. Also public, no
  rate limit, as in v1: every PR (soft-deleted excluded), unpaginated. v1's
  small lookup resources are inlined into one resource; the venue-specific
  object's key is `venue_province_huc` in v1 too (copy-paste there), kept.
  v1 also registered `POST`/`PUT`/`DELETE` on these URLs as empty stubs that
  answered 200 with no body and changed nothing; in v2 they are 404.
- **`/api/user`: not ported (user, 2026-12-10).** It is Laravel's starter
  route (`auth:sanctum`) and never worked in v1: v1 creates no Sanctum tokens
  (`personal_access_tokens` had 0 rows on 2026-12-10) and the stateful-SPA
  middleware is commented out in v1's `app/Http/Kernel.php`, so it always
  answered 401. v2 has no Sanctum; the URL is a 404.

## Changed before go-live (2026-12-24, user approved)

These differ from v1, or add a safeguard v1 never needed.

- **Procurement edit, new items:** a new item gets the highest used
  `{procID}-n` suffix plus one, counting rows left behind by removed items. v1
  (and v2 until now) used `{procID}-{item_no}`, which could overwrite another
  item. Replaces the "New items … Kept" note above.
- **Generated PR number:** numbers already used by a PR (typed by hand, or
  soft-deleted) are skipped. v1 took the counter's next number as it was.
- **PMU PO edit:** rows that are not part of the Notice of Award are ignored,
  and a row forwarded to Supply keeps its PO / Contract document link unless a
  new PDF is uploaded.
- **DMAS upload:** folders are created and the upload retried only when DMAS
  refuses it; an unreachable server or a failed sign-in fails at once.
- **DMAS replace:** an existing document takes a new version only when checked
  out, so a refused upload is retried with check-out and then released (someone
  else's check-out is never forced).
- **HRIS directory:** an empty employee list counts as HRIS being unavailable.
- **Excel exports:** text starting with `=` is stored as text, not a formula.
- **Not changed:** the Per Lot "edit mode" check still looks at the submitted
  rows, as v1's `canModifySuccessfulBids()` does.
- **Server error while saving:** a signed-in user stays on the form with their
  typed values and a "Not saved" toast, instead of the 500 page.

## Changed after the system review (2026-12-26, user approved)

- **Forwarded to Supply stays.** The automatic stage updates skip a PR or item
  whose latest stage is 14, and changing the forwarded-to-PMU date then only
  updates the existing stage 7 row. v1 added an earlier stage on top.
- **PO / Contract No. and Notice of Award No. are locked** once forwarded to
  Supply and to PMU respectively. A super admin may correct them; the Supply or
  PMU record moves with the number, and is never merged into one that already
  has its own data. v1 let anyone change them and the record left the lists.
- **Bulk Edit per Lot, Post tab:** every selected PR must have a successful mode,
  as the single save requires. v1 did not check.
- **API:** `/api/*` needs `Authorization: Bearer <API_TOKEN>` and is limited to
  300 requests a minute. With no token set it is closed. v1's was public.
- **PDF uploads run after the save.** If DMAS fails, the PR stays saved and a
  warning says the PDF is missing (before, the whole save was undone). On the
  PMU form a PO PDF that uploaded is kept when the NTP PDF then fails.
- Editing a PR is refused if someone else saved it after the form was opened (v1 overwrote, and could delete items added since).
- "Mark as Received" in PMU and Supply skips records already received and keeps their first date.
- A Per Lot save, post or forward is refused when the PR is now Per Item.
- A user can have at most two exports in progress; ones older than an hour don't count.
- A super_admin correction of a PO / NOA number is also refused when it would give other records this one's receipt, including several different numbers changed into one in a single save.
- Only a super_admin can edit the `super_admin` role (nobody can rename it); others don't see its edit button.
- The PMU list's linked-PR details need `view_pmu`; the Schedule for PR picker needs the create or edit permission.
- Responses carry a partial Content-Security-Policy (`frame-ancestors 'self'; object-src 'none'; base-uri 'self'`). HSTS is not turned on.
- The Audit Trail shows times inside v1-era rows (stored as UTC) in Manila time, for display only; stored data is unchanged.
- Clean-up: failed jobs are kept 30 days, expired cache rows are removed daily, MySQL binary logs are kept 7 days, and a deploy removes Docker build cache older than 7 days. Audit rows are never deleted.

## Modal restyle (2026-12-26, user approved)

Look only: no data, validation or behaviour changes, and no fields moved.

- **Changed (user):** every modal has a solid Malunggay header on one line
  (title, then description), a page-colour body with each section as a lifted
  white card (icon tile and deep green heading), and a white footer with an
  outlined Cancel and a Malunggay Save. Read-only history windows keep their
  amber header.
- **Changed (user):** fields, checkboxes and Yes / No switches inside modals
  use the brand colours. Per Lot / Per Item is a segmented control.
- **Changed (user):** "New Procurement" has no "+" before its title.
- **Changed (user):** the backdrop behind dialogs, confirm popups and slide-out
  panels is deep green, and dialogs have a deeper shadow.
- **Changed (user):** the login page is in the brand greens: a 384px card
  with a lock tile beside "Login" and a light green bar on top. Same wording,
  fields and sign-in.
- **Changed (user):** list and report filters sit in their own card under the
  search row, with a green heading holding the applied filters and one "Reset
  all" ("Clear all" is gone).
- Table columns, status colours and amber warnings are unchanged.
- **Added (user):** a PR Type filter (Per Lot / Per Item) on Procurements and
  Mode of Procurement. v1 had none. Light and dark
  mode both have their own values.

## Report pages and main green (2026-12-26, user approved)

Look only: no data, validation or behaviour changes, and no fields moved.

- **Changed (user):** the main colour (`--primary`) is Malunggay instead of
  emerald, app-wide: primary buttons, the current page number, the shared checkbox, tooltips, loading skeletons and the
  popups' confirm button.
- **Changed (user):** on the Procurement Status report, Completed (green) and
  On-Going (amber) have a top stripe, a tinted title band and matching totals.
  Rows are striped, the Completed summary bar is Sambong green, and the doubled
  line above each pager is gone.
- **Changed (user):** the year, quarter and date inputs on the report pages use
  the brand field style.

## Report dropdown lists (2026-12-26)

- **FIXED (user, 2026-12-26):** opening Procurement Status from PMR or PR's
  Received showed a white page until a refresh (v2 bug: the three reports
  cached their dropdown lists under one name, so one reused another's).

## Leftover emerald (2026-12-26, user approved)

Look only: no data, validation or behaviour changes, and no fields moved.

- **Changed (user):** tick boxes, selected and expanded rows, selection bars,
  PMU and Supply tabs, links, hover colours, field focus and keyboard focus
  rings use the brand greens instead of emerald.
- Status colours are unchanged (Awarded, status pills, Yes / No, success).
  The dashboard and error page are left for their own steps.

## Loading skeletons (2026-12-26, user picked L1 from the mockup)

Look only: no data, validation or behaviour changes, and no fields moved.

- **Changed (user):** the loading blocks use their own colour
  (`--pmis-skeleton`), visible on cards and on the page in light and dark, and
  stop pulsing when the computer asks for reduced motion.
- **Changed (user):** the loading screen keeps the page colour; the list
  skeleton matches the list pages (no title row, their toolbar, green table head
  and striped rows); opening the dashboard shows the same skeleton as its
  figures loading.

## Empty messages (2026-12-26, user picked N1 from the mockup)

Look only: the wording is unchanged.

- **Changed (user):** every "no records" message has its icon in a pale brand
  green circle (dark: the band green).
- **Changed (user):** the messages that were plain text now look the same:
  Procurement Status (also centred in what is on screen), Supply's linked
  records, the item list in New / Edit Procurement, Stage History, and
  Administrator's blocked sign-ins and failed jobs.

## Error page (2026-12-26, user picked E3 from the mockup)

Look only: the wording and both buttons are unchanged.

- **Changed (user):** the 403, 404, 429, 500 and 503 page is a card with an icon
  for the error and the number in a small "Error 404" tag (it was a large
  emerald number). Signed out, the two logos and "PMIS" sit above the card.

## Toasts, popups and dropdown highlight (2026-12-26, user picked T1 and C1)

Look only: wording, buttons, timers and keyboard behaviour are unchanged.

- **Changed (user):** toasts have a solid round icon in their status colour, a
  matching edge and timer bar, and a brand border and shadow. The animated
  icons are gone.
- **Changed (user):** centred messages (Page expired, Saved without the PDF,
  NTP not uploaded) have the icon on the left like the confirm popups, and now
  follow dark mode.
- **Changed (user):** the question icon on a confirm popup is pale brand green;
  on "Forward to PMU?" it is pale blue, like its button. Forward stays blue.
- **Changed (user):** dropdown lists and menus highlight in brand green, not
  indigo or grey, and field focus borders are brand green. Plain browser
  dropdowns keep the browser's own highlight.
- Removed unused code: the SweetAlert confirm prompt and the old report frame.

## Dashboard colours (2026-12-26, user picked D2 from the mockup)

Look only: the same cards, order, charts and wording.

- **Changed (user):** division bars, the selected and hovered division rows,
  and the division side panel (green header, green count chips) use the brand
  greens instead of emerald, indigo and grey.
- **Changed (user):** the Total ABC card and the monthly PRs trend line are
  brand green (they were indigo and blue). The ABC trend line stays orange.
- **Changed (user):** the dashboard's "no data" messages (the donut, the monthly
  chart and the side panel) look like the other empty messages.
