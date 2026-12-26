# Modal pattern: opening a module's screens over its list

Reference for converting a PMISv2 module's Create / Edit / View / action pages
into modals over its list, as done for **Procurements** and **BAC Approved
PR** (2026-12-10). Copy their code; this note explains the pattern, the order
of work, and the mistakes already made once. Keep it up to date after each
module (the "Modules converted" table, new pitfalls in section 7).

Business behaviour does not change: same fields, validation, messages,
permissions and saves as v1. Only how the screens open changes. Record the UI
change in `docs/v1-quirks.md` under the module.

---

## 1. The pattern in one paragraph

The list page stays loaded. A URL param on the list (`?create=1`, `?edit=ID`,
`?status=ID`, `?view=ID`) opens a modal. The list controller sends that modal's
data in a **prop that is `null` unless its param is set**. Opening and closing
are Inertia partial visits that fetch only that prop, so the list, its
filters, page and scroll stay put. Reload, browser Back and shared links work
because the state is in the URL. v1's old page URLs redirect to the list with
the param added.

This is the same mechanism the Admin lookups, Audit Trail, PMU details and the
dashboard division panel already use.

## Modules converted

| Module                   | Date       | Modals                                                                               | Notes                                                                                                                                                                                                                                                            |
| ------------------------ | ---------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Procurements             | 2026-12-10 | Create, Edit, Update Status, View (wide)                                             | Reference implementation (below). View keeps a full-page fallback.                                                                                                                                                                                               |
| BAC Approved PR          | 2026-12-10 | New, Edit, View in **one** modal; PR number → Procurements View Details              | Small-module variant (section 2b) and another module's modal (2c). No View fallback (no role has `view_` without `view_any_`). PR No. locked on Edit; no autofocus.                                                                                              |
| Schedule for Procurement | 2026-12-10 | New, Edit in one modal (with the Select picker inside)                               | Section 2d: type chosen first, picker results served by the list. No View screen.                                                                                                                                                                                |
| Supply                   | 2026-12-10 | Edit (`?edit=supplies.id`)                                                           | `SupplyEditData::for()` (also builds the expanded rows); old `/supply/{id}/edit` lands on the Received tab. Same as PMU: actions keep the modal open; the window has no discard check, its Edit / Remarks / Receive modals do (2026-12-23).                      |
| PMU                      | 2026-12-10 | Update (`?edit=NOA number`); View Details was already a modal (`?view=`)             | `PmuEditData::for()`; old `/pmu/{NOA}/edit` lands on the Received tab. Actions `back()` keep the modal open (v1 stayed on the page). No discard check on the window: edits live in its Edit / Forward / Remarks modals, which have one (2026-12-23, as Receive). |
| Mode of Procurement      | 2026-12-10 | Update per Lot / per Item in one `?update=` param; PR number → View Details (`?pr=`) | The PR's type picks the modal. Saves `back()` keep the modal open (v1 stayed on the page). Bulk Edit (Edit (N)) is a modal too (`?bulk[]=`).                                                                                                                     |

## 2. Reference implementation (Procurements)

| Piece                                                                           | File                                                                                                     |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| List page: props, `DIALOGS`, `openDialog` / `closeDialog` / `listQuery`, modals | `resources/js/pages/procurements/index.tsx`                                                              |
| Create / Edit form (modal, review step, discard check)                          | `resources/js/components/pmis/procurement/procurement-form.tsx`                                          |
| Small action modal (Update Status)                                              | `resources/js/components/pmis/procurement/status-dialog.tsx`                                             |
| Read-only details body (title bar + steps as fixed header with `inModal`)       | `resources/js/components/pmis/procurement/procurement-details.tsx`                                       |
| View Details modal wrapper (shared by every list)                               | `resources/js/components/pmis/procurement/procurement-details-dialog.tsx`                                |
| "Discard changes?" confirm (shared, reuse as is)                                | `resources/js/components/pmis/discard-changes-dialog.tsx`                                                |
| Server: lazy props, permission checks, redirects                                | `app/Http/Controllers/Procurements/ProcurementController.php` (`statusDialog`, `formDialog`, `editForm`) |
| Server: View Details props for any list (`modalProps`, `opened`, `historyFor`)  | `app/Support/ProcurementViewData.php`                                                                    |
| Server: action save closes the modal                                            | `app/Http/Controllers/Procurements/ProcurementStatusController.php` (`toList`)                           |
| Shared data builder (used by list prop)                                         | `app/Support/ProcurementStatusData.php`                                                                  |
| Full-page fallback (no list permission)                                         | `resources/js/pages/procurements/view.tsx`                                                               |
| Tests                                                                           | `tests/Feature/Procurements/Procurement{Save,Status,View}Test.php`                                       |

URL params used: `create=1` (+ `early=1`), `edit`, `status`, `view` (+ `history`
for the stage history inside the View modal).

## 2b. Small-module variant (BAC Approved PR)

For a module whose Create / Edit / View share one short form, use **one modal
component and one `form` prop** with a `mode`:

- Component: `resources/js/components/pmis/bac-approved-pr/approved-pr-dialog.tsx`
  (`mode: 'create' | 'edit' | 'view'`; no scrolling body, so dropdowns are not
  clipped; `DiscardChangesDialog` except in view mode).
- Server: `formDialog()` in `BacApprovedPrController` handles `?create=1`
  first, then loops over `['edit' => ability, 'view' => ability]`.
- List page: `DIALOGS = { edit: 'form', create: 'form', view: 'form' }`; the
  modes match the param names, so `onClose={() => closeDialog(form.mode)}`.
- No review step (v1 had none for this module) — don't add one.

## 2c. Showing another module's modal (PR number → View Details)

Any list can show the Procurements View Details modal over itself:

- Server: spread `...ProcurementViewData::modalProps($request, '<param>')`
  into the list's props. It adds `details` (null unless `?<param>=procID`,
  checks `view_procurement`, 404 for an unknown PR) and `stageHistory`
  (on demand, `?history=`). Pick a param the list doesn't use already
  (BAC Approved PR uses `pr`, because `view` is its own record).
- Front end: `DIALOGS[<param>] = 'details'`, strip `history` in
  `listQuery()`, render `<ProcurementDetailsDialog details stageHistory
  onClose={() => closeDialog('<param>')} />`
  (`components/pmis/procurement/procurement-details-dialog.tsx`), and make the
  PR-number chip an `<a href="/<list>?<param>=ID">` with the plain-click
  intercept (only when `can('view_procurement')`).
- Never copy the modal or its data code: both live in one place for every list.
- **PMU and Supply** (2026-12-14) also use it (`?pr=`), from their PO / NOA
  modal and their Edit modal. Pitfalls found there: PMU's own `details` prop
  clashed with `modalProps()`'s, so its NOA modal prop is `noaDetails`; opening
  the PR modal must keep `?edit=` (use a query helper that drops only `pr` /
  `history`, not the list's `listQuery()`); render the PR modal inside the
  open modal's `DialogContent` (pass it down as a `prModal` node); `PrLink`
  takes an optional `onOpen` and keeps the new-tab link without it.

- **PMR (CAT A / B)** (2026-12-14) also uses it (`?pr=`), from the PR Number
  chip of a read-only report on `DataTable` (`reportDataColumns(columns, tone,
  onOpenPr)` in `components/pmis/report-table.tsx`). Reports have no create /
  edit / row actions, so only the PR modal applies. Its rows carry `proc_id`
  (the link) and `row_key` (unique per row: a Per Item PR has several).

## 2d. A choice before the modal, and a picker inside it (Schedule for Procurement)

- **Choice first** (Per Lot / Per Item): keep the small choice dialog; its
  buttons call `openDialog('create', '1', { type })` — `openDialog` takes an
  `extra` params object. `listQuery()` and the server's success redirect also
  drop `type`.
- **A picker inside the modal** (v1 SelectModal) reloads an `Inertia::optional`
  prop. The reload hits the **list** URL, so the list must serve it:
  `'picker' => Inertia::optional(fn () => $this->picker($request, $this->dialogType($request)))`,
  where `dialogType()` reads the open form (the edited record's type, or
  `?type=` on create). Its params (`picker_search`, `picker_page`) land in the
  URL, so strip them in `listQuery()` and the success redirect too
  (`DIALOG_PARAMS` in `ScheduleForPrController`).
- The picker dialog is nested: render it inside the form modal's
  `DialogContent`, next to `DiscardChangesDialog`.
- "Unsaved changes" includes the picked rows, not just `form.isDirty`
  (compare the selected IDs with the initial ones).
- Files: `components/pmis/schedule/schedule-form-dialog.tsx`,
  `app/Http/Controllers/Schedules/ScheduleForPrController.php`.

## 3. Server side

**List controller (`index`)** — one prop per modal, a closure that returns
`null` when its param is absent:

```php
'status' => fn (): ?array => $this->statusDialog($request),
```

```php
private function statusDialog(Request $request): ?array
{
    $procID = $request->query('status');
    if (! is_string($procID) || $procID === '') {
        return null;
    }

    abort_unless(Gate::allows('update_procurement'), 403); // same ability as v1's page

    return ProcurementStatusData::for(Procurement::query()->findOrFail($procID));
}
```

- Use a **plain closure**, not `Inertia::optional`: a reload or shared link
  with the param must render the modal on the first full load. (A closure only
  runs on partial reloads when it is in `only`.) Use `Inertia::optional` only
  for data fetched on demand inside a modal (e.g. `stageHistory`).
- **Check the permission inside the prop.** The list route only checks
  `view_any_*`; each modal needs its own v1 ability.
- Unknown ID → `findOrFail` → 404.
- Move the data-building code out of the old page action into a private method
  or an `App\Support\*Data` class, so there is one copy.

**Old page actions** become redirects that keep the list's query:

```php
public function edit(Request $request, Procurement $procurement): RedirectResponse
{
    return to_route('procurements.index', [...$request->query(), 'edit' => $procurement->procID]);
}
```

Keep the route names and their `can:` middleware; links from other modules keep
working.

**Save actions:**

- "Review" (`review=1`) and validation errors: `return back();` — the referer
  still has `?edit=…`, so the modal stays open with the user's input.
- Success: return to the list **without** the modal params, so it closes and
  the list keeps its filters and page:

```php
return to_route('procurements.index', Arr::except($request->query(), ['edit']));
```

(Create also drops `create` and `early`; actions drop their own param.)

**View with a permission fallback.** Other modules link to the View URL for
users who may not have the list permission. Redirect only when they do. First
check whether any role really has `view_*` without `view_any_*` (query
`roles` / `role_has_permissions` / `model_has_permissions` read-only): if none
does, always redirect and skip the fallback page (as BAC Approved PR did), and
say so in a comment and in `docs/v1-quirks.md`.

```php
if (Gate::allows('view_any_procurement')) {
    return to_route('procurements.index', [...$request->query(), 'view' => $procurement->procID]);
}
return Inertia::render('procurements/view', [...]); // thin page around the same component
```

## 4. Front-end side

**List page helpers** (copy from `pages/procurements/index.tsx`):

```ts
const DIALOGS = {
    status: 'status',
    view: 'details',
    edit: 'form',
    create: 'form',
} as const; // param -> prop

function listQuery(); // current query minus every modal param (+ 'history', 'early')
function openDialog(p, id); // openModal({...listQuery(), [p]: id}, [DIALOGS[p]])
function closeDialog(p); // router.get(path, listQuery(), { only: [DIALOGS[p]], preserveState: true, preserveScroll: true, replace: true })
```

- **Always open through `openModal()`** (`components/pmis/modal-visit.tsx`):
  it makes the partial visit, shows the shared "Loading…" indicator and
  ignores a second open. **Close with a plain `router.get`**, so closing is
  never blocked.
- Row-menu items call `openDialog(...)` (`DropdownMenuItem onSelect`), not
  `<Link href>`.
- A record link that should open the modal (the PR-number chip) stays an
  `<a href="/list?view=ID">` but intercepts a plain left click:
  `if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); openDialog('view', id);`
  — Ctrl/middle-click still open a new tab.
- Render each modal only when its prop is set, keyed by the record ID so a new
  record gets fresh form state: `{status && <StatusDialog key={…procID} … />}`.
- Submit URLs carry the list's query: `` `/procurements/${id}${window.location.search}` ``
  — the server strips the modal param on success.
- Forms: `useForm(...).put/post(url, { preserveScroll: true, preserveState: true, onError: toast })`.

**Modal layout** (wide forms and details):

```text
DialogContent  "flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-7xl"
├─ <ModalHeader> title, description, icon                            fixed
├─ <div>         "pmis-scrollbar min-h-0 flex-1 overflow-y-auto …"   scrolls
└─ <ModalFooter> the buttons                                         fixed
```

- **Header and footer:** always `ModalHeader` / `ModalFooter` from
  `components/pmis/modal-frame.tsx` (2026-12-23); pass `padded` when the
  `DialogContent` keeps its own padding (short forms). Moved so far:
  Procurements and the four Mode of Procurement windows (Update per Lot / per
  Item, Bulk Edit per Lot), PMU, BAC Approved PR, Schedule for PR, Supply, the
  smaller MOP modals and Administrator (`AdminDialog`).
- **Long forms:** after a failed save, `focusFirstError(ref)`
  (`components/pmis/focus-first-error.ts`) scrolls to and focuses the first
  error; call it from an effect, once the errors have rendered. An inline
  error needs `data-field-error` (`FieldError` has it).

- Small forms (a few fields): no scrolling body, so `PmisSelect` dropdowns are
  never clipped. Only scroll when there is a long table (Per Item).
- Read-only details: the shared `ModalHeader` (status chips in its `aside`),
  the record's project line and the step bar are the modal's fixed header
  (`ProcurementDetails inModal`). For a PR, just render
  `<ProcurementDetailsDialog>` (section 2c).
- Width used: forms and details `sm:max-w-7xl`, Per Lot status `sm:max-w-4xl`,
  Per Item status `sm:max-w-6xl`.

**Brand look** (2026-12-26). Colours are the `--pmis-*` tokens in
`resources/css/app.css`; don't hard-code new ones.

- `ModalHeader` is brand by default (solid Malunggay, one line). Pass
  `tone="amber"` only for read-only history. A header not built on it needs
  `data-modal-tone="brand"` for the white close button.
- Body: `bg-pmis-page`; each section a `rounded-xl border border-border bg-card`
  card headed by `SectionHeading` / `SectionTile`
  (`components/pmis/section-tile.tsx`).
- Brand styling is opt-in, so list pages stay as they are. Put
  `pmis-brand-fields` (inputs, selects, checkboxes, switches) and
  `pmis-brand-buttons` (primary and outline buttons) on the body wrapper.
  `ModalFooter` already styles its buttons.
- A shadcn `Input` inside the wrapper needs `className="bg-card"`: transparent
  inputs are skipped, so search boxes don't get a second border.
- `AdminDialog` does all of this for its children.
- The backdrop (`--pmis-overlay`) and shadow come from `components/ui/dialog.tsx`
  and `sheet.tsx`; don't set them per modal.

**Review before saving** (Create / Edit): not a second dialog. `reviewing`
state swaps the body between the form and the review, and the footer between
Cancel/Save and "Go Back & Edit"/"Confirm & Save". Key the scrolling body
(`key={reviewing ? 'review' : 'form'}`) so each switch starts at the top.

**Unsaved changes**: the form component renders its own `<Dialog>` so X, Esc,
outside click and Cancel all go through one `requestCancel()`:
`form.isDirty ? setConfirmingClose(true) : onCancel()`, and
`<DiscardChangesDialog open={confirmingClose} …/>` is rendered **inside** that
`DialogContent`.

**Other places to update:**

- `components/pmis/pmis-page-loading.tsx`: add the module's old page URLs to
  `OPENS_A_MODAL_ON_THE_LIST`, so they show the **list** skeleton.
- Delete page components that nothing renders any more (check with grep for
  `Inertia::render('<module>/…')`).

## 5. Tests to write / update

- Old URL redirects with the query kept:
  `->get("/procurements/{$id}/edit?page=2")->assertRedirect("/procurements?page=2&edit={$id}")`.
- List without the param: `->where('form', null)`.
- List with the param: `->component('<module>/index')->where('form.mode', 'edit')->…`.
- Modal permission: a user with only `view_any_*` gets 403 on both the old URL
  and `?edit=`; unknown ID → 404.
- Review / validation error: `->from('/list?edit=ID')->put(...)->assertRedirect('/list?edit=ID')`.
- Success: `->put('/x/ID?page=2&edit=ID', …)->assertRedirect('/list?page=2')`.
- View fallback: user with `view_*` but not `view_any_*` gets the full page.
- On-demand data inside a modal (`?view=ID&history=lot`) via `reloadOnly(...)`.
- Another module's modal on this list (`?pr=ID`): `details` null by default,
  403 without `view_procurement`, data + `stageHistory` with it, 404 for an
  unknown PR (see `BacApprovedPrTest`).
- Locked fields: send a different value for them and assert it isn't saved.

## 6. Order of work (one step at a time)

Do one screen per step; after each: `npm run types:check`, the module's tests,
then the user checks it in the browser before the next step.

1. The smallest action modal (e.g. Update Status / Receive / Remarks).
2. View (wide modal, fixed header, fallback page).
3. Edit (form modal with the in-place review).
4. Create (same form component, `?create=1`).
5. Cleanup: delete dead pages, `pmis-page-loading` paths, `docs/v1-quirks.md`
   entry ("Changed (user, date)"), full test run.

Small module with one shared form (BAC Approved PR): 1. Edit (builds the
modal component), 2. Create, 3. View + cleanup. Before keeping a full-page
View fallback, check the roles (section 3).

After the last step: `npm run build`, `php artisan optimize` (when the user
asks), and update this file.

## 7. Mistakes to avoid (all happened once)

**Git**

- **Never `git mv`** (or any staging git command). It stages the change; the
  user does all git. Move files with `mv`/`cp`. If it happens: `git restore
  --staged <paths>` and tell the user.

**Formatting**

- **Don't run `npx prettier`.** This project formats with vite-plus
  (`npx vp fmt --threads=1 <files>`, or `npm run check:fix`). Prettier has no
  config here and switches to double quotes across the whole file.
- Check with `npm run check` (format + lint) and `npm run types:check`.

**Dialogs**

- **No SweetAlert (`confirmAlert`) while a Radix dialog is open.** The dialog
  blocks clicks and focus outside itself, so the SweetAlert may not be
  clickable. Use a nested Radix dialog (`DiscardChangesDialog`). Toasts
  (`showAlert({ toast: true })`) for errors are fine.
- **A dialog focuses its first field on open, and `PmisSelect` opens on
  focus**, so a select as the first field pops open with an option
  highlighted (looks pre-selected; one Enter picks it). Use
  `onOpenAutoFocus={(e) => { e.preventDefault(); … }}` and focus the first
  field the user should type in instead (BAC Approved PR).
- Show locked fields as `PmisReadonlyInput` (grey, not-allowed cursor), not
  `PmisInput disabled` — that looks editable. And make sure the server ignores
  them.
- Nested dialogs (discard confirm, stage history) must be rendered **inside**
  the parent's `DialogContent`, so Radix treats them as children.
- Don't use a toast for a decision (discard / delete): toasts are for
  notifications.
- A side sheet at ~92% width gives no benefit over a centered modal (the list
  is hidden anyway); the user chose a wide centered modal for View.
- Don't put filters in a modal: they apply live while the list is visible, and
  `FilterPanel` is shared by every list (user decision: keep as is).

**Inertia**

- Strip **all** modal params (and helpers like `history`, `early`) in
  `listQuery()` and in the server's success redirect, or the modal reopens.
- Pass `preserveState: true` on form submits, or a validation error remounts
  the list and the user loses their input.
- Use `onSelect` on dropdown items that open modals, not a `Link`.

**PHP / tests**

- **`php artisan optimize` caches config.** Without the guard, tests then read
  the cached dev config and `RefreshDatabase` wipes `pmisv2_dev`.
  `phpunit.xml` now sets `APP_CONFIG_CACHE=bootstrap/cache/config.testing.php`
  (force) — never remove it. Re-run `php artisan optimize` after changing
  `.env`, config or routes while caches exist.
- Bulk `sed` on test files: re-read every hit. A blanket
  `procurement.` → `details.` replacement also changed the fallback-page test
  that should stay `procurement.`.
- PHPStan on a controller needs `--memory-limit=1G`. Fix new errors properly
  (e.g. `Gate::allows()` instead of `user()?->can()`, which can be `null`);
  don't touch older errors unasked — list them.
- Use `Gate::allows()` for the per-modal checks; controllers may not use the
  `DB` facade (`ArchTest`).

**Local environment**

- PMISv2 runs on PHP 8.5. Herd's `PMISv2.test` is isolated to 8.5 and secured
  (`APP_URL=https://pmisv2.test`). Before the site was secured, an **https**
  request went to Herd's default 8.4 site and looked like a PHP-version error —
  check the URL scheme before "fixing" PHP.
- Git Bash `curl` doesn't trust Herd's certificate; use
  `C:\Windows\System32\curl.exe --ssl-no-revoke`.
- Stopping the background `npm run dev` task leaves the `vp dev` node process
  running: stop that PID too (find it by port 5173) and delete `public/hot`,
  or the site keeps loading the dead dev server.
- While `public/hot` exists, the site uses the dev server, not `npm run build`.

**v1 parity**

- Keep v1 behaviour unless the user decides otherwise, and record every
  decision in `docs/v1-quirks.md` ("Kept", "FIXED (user, date)",
  "Changed (user, date)"). Example: v1's Create toast said "Mode of
  Procurement"; fixed only after the user asked.
- Don't add things v1/v2 never had (e.g. an "Early Procurement?" prompt) —
  ask first.

## 8. Checklist for the next module

- [ ] List controller: one lazy prop per modal, permission check inside, `findOrFail`.
- [ ] Data builders moved to private methods / `App\Support\*Data` (one copy).
- [ ] Old page actions redirect to the list with the param, keeping the query.
- [ ] View: roles checked; redirect only with `view_any_*` and keep a full-page fallback, unless no role needs it.
- [ ] Saves: review/errors `back()`; success to the list minus modal params.
- [ ] List page: `DIALOGS`, `listQuery`, `openDialog` (via `openModal()`), `closeDialog`; menu items use `onSelect`.
- [ ] Modal layout: fixed header/footer, scrolling body only when needed.
- [ ] Brand look (section 4): page-colour body, section cards, wrapper classes; checked in light and dark.
- [ ] No autofocus on a `PmisSelect`; locked fields as `PmisReadonlyInput` (and ignored by the server).
- [ ] `DiscardChangesDialog` on every form; Create/Edit review in place (only where v1 had one).
- [ ] PR numbers in the list open `ProcurementDetailsDialog` (section 2c), if the user wants it.
- [ ] `OPENS_A_MODAL_ON_THE_LIST` in `pmis-page-loading.tsx`; dead pages deleted.
- [ ] Tests: redirect, prop null/set, 403/404, review keeps open, save closes, fallback.
- [ ] `npm run check`, `npm run types:check`, `php artisan test`, Pint, PHPStan (new errors only).
- [ ] `docs/v1-quirks.md` entry; this file's "Modules converted" table; browser check by the user after each step.

---

## Appendix: change log (2026-12-10)

**Procurements**

- Create, Edit, Update Status and View moved into modals (steps 1–5), then:
  View became a wide centered modal (not a side sheet) with the PR card and
  steps as its fixed header; the PR-number chip opens it in place
  (Ctrl/middle-click: new tab).
- "Discard your unsaved changes?" moved from an inline footer bar to the
  centered `DiscardChangesDialog` (Create, Edit, Update Status).
- Create toast: "Your Procurement has been created successfully." (v1 said
  "Mode of Procurement").
- Create/Edit form: Source of Funds spans two columns (wider).

**BAC Approved PR**

- New, Edit and View in one modal (`approved-pr-dialog.tsx`); old URLs
  redirect; View always redirects (role check).
- New: no autofocus, so PR No. is not pre-selected. Edit: PR No. locked
  (`PmisReadonlyInput`); only the document URL and remarks change.
- PR number opens the Procurements View Details modal (`?pr=`).

**Schedule for Procurement**

- New and Edit in one modal (`schedule-form-dialog.tsx`); the Per Lot / Per
  Item choice opens it; the Select picker is served by the list; old URLs
  redirect; saving returns to the same list page.

**Mode of Procurement**

- The PR number (list rows and the "PR(s) Selected" panel) opens the
  Procurements View Details modal over the list (`?pr=procID`, needs
  `view_procurement`); v1 opened the View page in a new tab. Tests:
  `IndexTest::test_the_pr_number_opens_the_procurements_view_details_modal`.
- **Update per Lot / per Item open as one wide modal over the list**
  (`?update=procID`; the PR's `procurement_type` picks
  `components/pmis/mop/lot-update-dialog.tsx` or `item-update-dialog.tsx`).
    - Server: the list's `update` prop (`ModeOfProcurementController::updateDialog()`,
      `update_mode::of::procurement`, `findOrFail`) built by
      `LotData::page()` / `ItemData::page()`. `LotController::edit` /
      `ItemController::edit` redirect to the list with `update` and the
      query kept.
    - **Saves stay open** (unlike section 3): every save / post / forward
      still returns `back()`, whose referer is the list with `?update=`, so
      the modal re-renders with the saved data on the same tab (keyed by
      procID only) and the list updates behind it. v1 stayed on its page
      after a save. MOP alerts are toasts, so they work over the open modal.
    - "Unsaved changes" compares the local rows / items / posts with the
      **current** `update` prop, so Cancel right after a save doesn't ask.
    - Layout: `Header` + `Stepper` fixed on top, the tab scrolls, Cancel /
      Save in the footer; every nested dialog (history, forward, bulk, post
      bulk, confirm, discard) is inside the `DialogContent`.
    - Tests: `PerLotTest`, `PerItemTest` (`modal()` helper; old URL
      redirects; `?update=` 403 / 404; save returns to the modal).
- **Bulk Edit per Lot ("Edit (N)") opens as a modal over the list too**
  (`?bulk[]=procID…`, `components/pmis/mop/bulk-edit-dialog.tsx`, data from
  `BulkLotData::page()`, `update_mode::of::procurement`).
  `/mode-of-procurement/bulk-edit?items[]=` redirects to the list with
  `bulk[]=` and the rest of the query. Its actions return `back()` and keep
  the modal open, as Update does. It asks "Discard
  changes?" for unsaved values in its Edit form, as its Post and Forward
  modals do (`useDiscardGuard` in `use-discard-guard.tsx`, 2026-12-23).
  `listQuery()`
  strips array params by their base name (`bulk[]`), and the list's
  legacy-filter redirect keeps `update` / `bulk` / `pr`.
- The list's **Current Mode** column is plain text (was a blue badge).
- Section 7 check of the MOP windows: v1's "Apply Changes?" / "Forward to
  PMU?" questions are nested Radix dialogs (`ConfirmDialog` + `useConfirm()`
  in `components/pmis/mop-shared.tsx`, rendered inside the parent's
  `DialogContent`). Bulk Edit per Lot had them as SweetAlerts over its open
  modals; Update per Item didn't have them at all (v1 did). The other rules
  were already met (native selects, no autofocus problem; Inertia 3 keeps
  state on put/post; skeletons right for MOP URLs).

**Shared code**

- `ProcurementViewData::modalProps()` / `opened()` / `historyFor()` and
  `ProcurementDetailsDialog`: one copy of the View Details modal for every list.
- `OPENS_A_MODAL_ON_THE_LIST` in `pmis-page-loading.tsx`.

**Other**

- **API**: `GET /api/spr-per-lot-prs` and `GET /api/procurements[/{procID}]`
  ported from v1 (public, same JSON); `/api/user` not ported (never worked in
  v1). See `docs/v1-quirks.md` "API".
- **Docs**: Dashboard notes in `docs/v1-quirks.md` corrected (v1's extra counts
  were never shown; Chart.js notes no longer apply).
- **phpunit.xml**: `APP_CONFIG_CACHE` guard (see section 7).
- **Formatting**: `npm run check:fix` reformatted 14 existing files (layout
  only, checked against HEAD).
- **Local**: Herd site secured (`https://pmisv2.test`).
