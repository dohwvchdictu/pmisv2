# PMIS v1 quirks carried into v2

PMISv2 reproduces PMIS v1's behavior exactly. v1's bugs and oddities are
**kept as they are** unless the user approves a fix. This list records them,
so each module port knows what not to rely on. Mark an entry _fixed (approved
YYYY-MM-DD)_ if one is ever changed.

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

## Dashboard (Phase 3)

- **Year filter uses the PR-number prefix** (`pr_number LIKE '2026-%'`), not the
  receipt date. In the current data every PR number starts with `2026-`, so
  "2026" and "All Years" show the same 1,203 PRs. The quarter filter does use
  `date_receipt`.
- **Chart tooltips**: v1's percentage tooltip was nested under `legend`, where
  Chart.js ignores it, so v1 shows the default "Name: count" tooltip. Kept.
- **Crowded charts**: with ~40 categories and ~80 fund sources, the right-hand
  legend takes most of the chart area and the doughnut is drawn very small.
  The Chart.js settings are the same as v1's.
- **Unused queries** (not carried over): v1's `HomePage` also computed
  stage/remark/venue/category-type counts and recent PRs on every load but
  never displayed them. v2 only computes what the page shows.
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
- **Fund Source → Fund Source Group** is optional, and the dropdown only
  offers active groups. Kept.
- **Supply**: v1's "Supply" admin entry was an empty placeholder (no form, no
  columns). Not ported; supplies are managed in the Supply module (Phase 7).
- **Roles, Permissions, Audit Trail**: Shield's own `view_any_role` etc.
  were never granted outside `super_admin`, so in practice only super admins
  saw them. v2 makes that explicit (super_admin only).
- **UI changes (approved)**:
    - The admin opens in the same tab, inside the normal PMIS layout. The overview page is the hub; dialogs use an emerald header and a light emerald backdrop.
    - Create, edit and view open in a dialog instead of separate pages. v1's
      `/{slug}/create` and `/{slug}/{id}/edit` URLs still work: they open the
      dialog.
    - Every table with an active flag gets an All / Active / Inactive filter.
      v1 only had this filter on BAC Categories.

## Pages (later phases)

- **BAC Approved PR edit** calls `route('pdf.proxy')`, which doesn't exist (Phase 6).
