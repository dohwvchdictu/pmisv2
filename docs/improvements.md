# PMIS v2: improvements to review

What v2 improves over PMIS v1, as of 2026-12-23. Tick each item once you have
checked it in the running system. Full detail, including what was deliberately
kept as v1 had it, is in [v1-quirks.md](v1-quirks.md).

## Platform and security

- [ ] Rebuilt on Laravel 13 and PHP 8.5 with Inertia, React and TypeScript.
      Same database, additive changes only, same permission names.
- [ ] HRIS sign-in without stored passwords. Registration, profile editing and
      account deletion removed (accounts live in HRIS).
- [ ] Vulnerable packages updated, including the login throttle bypass fix in
      Fortify.
- [ ] CI checks on every push and pull request: formatting, types, static
      analysis, Rector, tests and a dependency audit.
- [ ] Docker Desktop deployment kit for Windows Server, with setup notes.
- [ ] Excel exports run in the background, with a progress window.
- [ ] Dashboard headline figures are loaded after the page and cached.

## Across the whole system

- [ ] Denser layout with 14px text, a new sidebar and top bar, consistent
      buttons, icons, badges and theme green; dark mode refined.
- [ ] Create, edit, view and update open as modals over the list, keeping
      filters and page. v1 page addresses still work.
- [ ] One modal header and footer style in every module.
- [ ] "Loading…" shows when a modal is slow to open; a second click is ignored.
- [ ] "Discard changes?" before unsaved work in a modal is lost.
- [ ] A rejected save jumps to the first field with an error (New / Edit
      Procurement, Schedule, PMU PO details, Supply details, Administrator
      records).
- [ ] Error messages stay on screen until dismissed.
- [ ] A PR number opens the View Details modal from the other lists and reports.
- [ ] "Save" is used everywhere instead of "Apply".

## Dashboard

- [ ] Charts redrawn as one tabbed card, with a new Mode of Procurement tab and
      counts and percentages under each chart.
- [ ] "All Years" is kept after reloading the page.

## Procurements

- [ ] Add and edit Per Item data, with PDF upload to DMAS.
- [ ] Per Lot to Per Item conversion, with restrictions.
- [ ] Bulk status update and mode history.
- [ ] Columns menu; the Remarks filter matches the current status only.
- [ ] View Details shows the stage, remark and last update in its title bar.
- [ ] Empty item amounts are rejected; the current mode's IB number is shown.

## BAC Approved PR

- [ ] New, Edit and View in one modal, with PDF upload to DMAS.

## Schedule for PR

- [ ] Bidding Status and Framework filters.
- [ ] Columns menu (2%, 5% and 30% hidden by default).

## Mode of Procurement

- [ ] Update per Lot and per Item redesigned: item cards with status chips,
      search, filter, history and read-only summaries.
- [ ] Guidance when picking items for Bulk Edit, and a note saying why a locked
      card is locked.
- [ ] Bulk Edit per Lot from the list, including Post Procurement.
- [ ] "Add Mode" in Bulk Edit adds a new round instead of changing the current
      one.
- [ ] A rejected Per Item Bulk Edit shows the real error (v1 reported success).
- [ ] Bulk Edit says "No Changes" when there is nothing to save.
- [ ] A failed save keeps what you typed and shows a message, not an error page.
- [ ] Pinned PR Number, Columns menu, and "N items" for Per Item PRs.

## PMU

- [ ] List opens on Received; status labels per Notice of Award.
- [ ] Forward to Supply has a review step before confirming.
- [ ] Exceeded or overdue POs are highlighted.
- [ ] Contract Amount is shown with thousands separators.
- [ ] PDF upload to DMAS.
- [ ] Notice of Award Number stays pinned on the Pending tab.

## Supply

- [ ] List redesigned with Pending Receipt and Received tabs and a Status column.
- [ ] Bulk Mark as Received, with the selection listed and removable.
- [ ] From / To date filter for the open tab.
- [ ] PO / Contract Number stays pinned on the Pending tab.

## Reports

- [ ] PMR, PR's Received and Procurement Status redesigned with shared search,
      filters and export.

## Administrator

- [ ] Sits inside the normal PMIS layout; records open in modals.
- [ ] Active / Inactive filter on every table that has an active flag.
- [ ] Employee names come from HRIS on the server.

## Bugs in v1 that are fixed

- [ ] Saving a BAC Category without changing its abbreviation failed.
- [ ] A non-super admin could silently demote a super admin by saving them.
- [ ] Role permissions were not saved as ticked.
- [ ] Audit Trail "This Month" included the same month of earlier years.
- [ ] Procurement mode history mislabelled several fields.
- [ ] Wrong success message after creating a procurement.
- [ ] Schedule showed the first item's PR number on every picked item.
- [ ] Supply "Date Forwarded from PMU" showed 8 hours early.
- [ ] Supply bulk edit blanked "Date Received from End User" and "Date
      Forwarded to Budget".
- [ ] PR's Received (CAT B) could show another PR's IB No.
- [ ] The Procurement Status export broke on large reports.

## Known limitations, not changed

- Changing the mode, Add Mode or Back in the Mode of Procurement windows
  replaces typed values.
- PMU Forward closes when it shows the "Incomplete Data" warning.
- Mode of Procurement update windows report save errors in a message only, not
  beside the field.
- On Supply Pending, the clear button of an empty list also switches to the
  Received tab.
- The date filters of PR's Received reload while the year is still being typed.
- An error on an item on another table page shows only in the message.
- Schedules with no bidding status appear only under "All".
- The Procurements IB column still says "See items".
