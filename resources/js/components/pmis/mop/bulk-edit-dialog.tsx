import { router } from '@inertiajs/react';
import type { Page as InertiaPage } from '@inertiajs/core';
import { Check, Layers, Lock, Pencil, Plus, Send } from 'lucide-react';
import { useState } from 'react';
import type { ConfirmAsk, Post, Supplier } from '@/components/pmis/mop-shared';
import {
    FIELDS,
    fieldShown,
    FORM_INPUT,
    ForwardManyDialog,
    Stepper,
    toast,
    useConfirm,
} from '@/components/pmis/mop-shared';
import type { EditTarget } from '@/components/pmis/mop/round-form';
import type { CardItem } from '@/components/pmis/mop/item-card';
import { ItemCard, ItemsFooter } from '@/components/pmis/mop/item-card';
import {
    ItemSearch,
    SEARCH_FROM,
} from '@/components/pmis/mop/item-update-dialog';
import {
    EditTargets,
    FieldSections,
    HistoryListDialog,
    PostBulkDialog,
} from '@/components/pmis/mop/round-form';
import { ItemPostCard } from '@/components/pmis/mop/item-post-card';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useCan } from '@/hooks/use-can';
import type { MopRow, ScheduleField } from '@/lib/mop-rules';
import {
    ABC_THRESHOLD,
    canAddItemMode,
    hasValue,
    itemHasSchedule,
    isDirectContracting,
    isSvp,
    postAvailable,
    postRequiredFields,
} from '@/lib/mop-rules';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

type Group = {
    procID: string;
    pr_number: string | null;
    procurement_program_project: string | null;
    abc: number | null;
    /** Oldest first; the last one is the PR's current mode. */
    modes: MopRow[];
};

/** The list's `bulk` prop (App\Support\Mop\BulkLotData::page()). */
export type BulkEditData = {
    groups: Group[];
    posts: Record<string, Post>;
    /** PRs with a saved post_procurements row. */
    withPost: string[];
    /** PRs whose seven award fields are saved (v1 canForwardToPmu). */
    canForward: string[];
    forwarded: Record<string, { at: string; input: string }>;
    now: string;
    modes: { id: number; name: string }[];
    suppliers: Supplier[];
    ids: string[];
};

type Props = BulkEditData;

/** v1's question before both modals' Apply (confirmBulkEditSave / confirmPostBulkEditSave). */
const APPLY_ASK: ConfirmAsk = {
    title: 'Apply Changes?',
    text: 'Apply changes to selected items?',
    confirmText: 'Yes, Apply',
};

/** v1's toast title and icon for each kind of server error. */
const TITLES: Record<string, { title: string; icon: 'error' | 'warning' }> = {
    bulk_selection: { title: 'Bulk Edit Validation Failed', icon: 'error' },
    bulk_abc_open: { title: 'Inconsistent ABC Thresholds', icon: 'error' },
    bulk_none: { title: 'No Items Selected', icon: 'warning' },
    bulk_abc: { title: 'ABC Threshold Mismatch', icon: 'warning' },
    permission: { title: 'Permission Required', icon: 'error' },
    bulk_clear: { title: 'Cannot Clear Existing Data', icon: 'error' },
    bulk_add: { title: 'Cannot Add Rebid', icon: 'warning' },
    bulk: { title: 'Validation Failed', icon: 'error' },
    post_bulk: {
        title: 'Post-Procurement Validation Failed',
        icon: 'warning',
    },
    post_bulk_none: { title: 'No Data to Save', icon: 'warning' },
    // v1's try/catch blocks (App\Support\Mop\SaveFailure).
    post_bulk_failed: { title: 'Error!', icon: 'error' },
    forward_failed: { title: 'Forward Failed', icon: 'error' },
};

const failed = (errors: Record<string, string>) => {
    const known = Object.keys(errors)
        .map((k) => TITLES[k])
        .find(Boolean);
    toast(
        known?.title ?? 'Validation Failed',
        Object.values(errors).join(' '),
        known?.icon ?? 'error',
    );
};

/** A PR as an item card: the PR number is its label, the project its description. */
const toCard = (group: Group): CardItem => ({
    prItemID: group.procID,
    item_no: group.pr_number,
    description: group.procurement_program_project,
    amount: group.abc ?? 0,
    modes: [...group.modes].sort((a, b) => a.mode_order - b.mode_order),
});

/** A PR as the top card of the Edit modal. */
const toTarget = (g: Group): EditTarget => ({
    key: g.procID,
    label: g.pr_number ?? '',
    description: g.procurement_program_project,
    amount: g.abc ?? 0,
});

/** Mirrors the server's check (BulkEditLots::selectionErrors): why these PRs can't be edited together. */
function bulkErrors(
    groups: Group[],
    modes: { id: number; name: string }[],
    ids: string[],
): string[] {
    const picked = groups.filter((g) => ids.includes(g.procID));
    const rows = picked.map(current);
    const errors: string[] = [];
    const used = [
        ...new Set(
            rows
                .map((r) => r.mode_of_procurement_id)
                .filter((m): m is number => m !== null),
        ),
    ];
    if (used.length > 1) {
        errors.push(
            `Items have different modes: ${used.map((m) => modes.find((x) => x.id === m)?.name ?? 'Unknown').join(', ')}. Bulk edit requires all selected PRs to have the same mode of procurement.`,
        );
    }
    if (used.length === 0) {
        errors.push('No valid mode selected for the selected PRs.');
    }
    if (used.length === 1) {
        const keys = FIELDS.map((f) => f.key);
        const withData = rows.filter((r) => keys.some((k) => hasValue(r[k])));
        if (withData.length > 0 && withData.length < rows.length) {
            errors.push(
                'Data mismatch: Some items have schedule data while others do not. All selected items must either all have data or all be empty for bulk editing.',
            );
        } else if (
            new Set(
                rows.map((r) => JSON.stringify(keys.map((k) => r[k] ?? null))),
            ).size > 1
        ) {
            errors.push(
                'Field mismatch: some PRs have different field values from the others. Bulk edit requires all selected PRs to have identical field values.',
            );
        }
        if (
            isSvp(used[0]) &&
            !isDirectContracting(used[0]) &&
            new Set(picked.map((g) => (g.abc ?? 0) >= ABC_THRESHOLD)).size > 1
        ) {
            errors.push(
                'Mixed amount thresholds: Bulk edit requires all PRs to have the same amount threshold (below / above ₱200,000) for SVP modes.',
            );
        }
    }

    return errors;
}

/** For BAC decision (mode 1) with a new mode allowed: the form is only the Add button. */
const bulkOnlyAdd = (bulk: Bulk, rows: MopRow[]) =>
    bulk.mode === 1 &&
    !bulk.addForm &&
    rows.length > 0 &&
    rows.every((r) => canAddItemMode(r, false, true));

/** The Edit form for every picked PR (null when they can't be edited together). */
const freshBulk = (
    groups: Group[],
    modes: { id: number; name: string }[],
): Bulk | null => {
    const ids = groups.map((g) => g.procID);
    if (ids.length === 0 || bulkErrors(groups, modes, ids).length > 0) {
        return null;
    }
    const rows = groups.map(current);
    const mode = rows[0]?.mode_of_procurement_id ?? null;

    return {
        ids,
        mode,
        values: bulkValues(rows, mode, modalAbc(groups)),
        addForm: false,
    };
};

const current = (group: Group): MopRow =>
    group.modes.reduce((a, b) => (b.mode_order > a.mode_order ? b : a));

const eligible = (group: Group) => postAvailable([current(group)], group.abc);

const BLANK_POST: Post = {
    resolution_award_number: null,
    resolution_award_date: null,
    notice_of_award_number: null,
    notice_of_award: null,
    awarded_amount: null,
    philgeps_notice_of_award_no: null,
    philgeps_posting_of_award: null,
    supplier_id: null,
    date_receipt_of_supplier_noa: null,
};

type Bulk = {
    /** The PRs being edited: the selection, or the one card whose Edit / Add was pressed. */
    ids: string[];
    mode: number | null;
    values: Partial<Record<ScheduleField, string>>;
    addForm: boolean;
};

/** The fields the Edit modal shows for a mode (v1 getShowBiddingFields / getShowSvpFields). */
const bulkKeys = (mode: number | null, abc: number | null): ScheduleField[] =>
    FIELDS.filter((f) => fieldShown(f, mode, abc)).map((f) => f.key);

/** v1 populateBulkEditData(): each field's common value across the rows, else blank. */
function bulkValues(
    rows: MopRow[],
    mode: number | null,
    abc: number | null,
): Bulk['values'] {
    return Object.fromEntries(
        bulkKeys(mode, abc).map((key) => {
            const values = new Set(rows.map((r) => r[key] ?? ''));

            return [key, values.size === 1 ? [...values][0] : ''];
        }),
    );
}

/** The ABC side the Edit modal works with: above if any picked PR is (v1 getAbcThresholdCategory). */
const modalAbc = (groups: Group[]): number =>
    groups.some((g) => (g.abc ?? 0) >= ABC_THRESHOLD) ? ABC_THRESHOLD : 0;

/** The six award fields v1 needs to forward. */
const FORWARD_KEYS = [
    'resolution_award_number',
    'resolution_award_date',
    'notice_of_award_number',
    'notice_of_award',
    'awarded_amount',
    'supplier_id',
] as const;

/**
 * v1 ModeOfProcurementBulkEditPerLotPage, as a modal over the Mode of
 * Procurement list (?bulk[]=procID; user, 2026-12-10). Its actions return
 * to the list with the modal still open, so `data` is always the saved state.
 * The page itself keeps no unsaved edits (they live in its Edit modals), so
 * closing never asks.
 */
export function BulkEditDialog({
    data: props,
    onClose,
}: {
    data: BulkEditData;
    onClose: () => void;
}) {
    const { groups, modes, suppliers, posts } = props;
    const can = useCan();
    const canEditMop = can('edit_mode::of::procurement');
    const base = '/mode-of-procurement/bulk-edit';

    const [tab, setTab] = useState<1 | 2>(1);
    const [history, setHistory] = useState<string | null>(null);
    // The Post tab acts on every eligible PR not yet forwarded.
    const pendingIds = groups
        .filter((g) => eligible(g) && !props.forwarded[g.procID])
        .map((g) => g.procID);
    // The PRs picked on the list are all edited together: the form opens
    // straight away (or why they can't be edited together is shown).
    const [bulk, setBulk] = useState<Bulk | null>(() =>
        freshBulk(groups, modes),
    );
    const [postBulk, setPostBulk] = useState<Post | null>(null);
    const [postBulkIds, setPostBulkIds] = useState<string[]>([]);
    const [forward, setForward] = useState<{
        ids: string[];
        at: string;
    } | null>(null);
    const [busy, setBusy] = useState(false);

    const withPost = new Set(props.withPost);
    const isPostAvailable = groups.some(eligible);
    const eligibleGroups = groups.filter(eligible);
    const forwardedIds = (ids: string[]) =>
        ids.filter((id) => props.forwarded[id]);

    const send = (
        method: 'put' | 'post',
        url: string,
        data: Record<string, unknown>,
        onDone?: (next: Props) => void,
    ) =>
        router[method](url, data as never, {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
            // The list re-renders; the modal's data is its `bulk` prop.
            onSuccess: (next: InertiaPage) =>
                onDone?.((next.props as unknown as { bulk: Props }).bulk),
            onError: failed,
        });

    const goTo = (t: 1 | 2) => {
        if (t === 2 && !isPostAvailable) {
            toast(
                'Cannot Access Post Tab',
                'Post-procurement tab is not yet available. Please complete the bulk edit first.',
                'warning',
            );

            return;
        }
        setTab(t);
    };

    // ---- Tab 1: Edit (bulk) --------------------------------------------------

    const rowsOf = (list: Group[], ids: string[]) =>
        list.filter((g) => ids.includes(g.procID));

    // v1 asks "Apply Changes?" first; the dialog does that (APPLY_ASK).
    const applyBulk = () => {
        if (!bulk) {
            return;
        }
        const ids = bulk.ids;
        send(
            'put',
            `${base}/modes`,
            {
                items: ids,
                mode_of_procurement_id: bulk.mode,
                add_form: bulk.addForm,
                ...bulk.values,
            },
            (next) => {
                // v1 keeps the modal open and reloads its values.
                const picked = rowsOf(next.groups, ids);
                const rows = picked.map(current);
                const mode = rows[0]?.mode_of_procurement_id ?? bulk.mode;
                setBulk({
                    ids,
                    mode,
                    values: bulkValues(rows, mode, modalAbc(picked)),
                    addForm: false,
                });
            },
        );
    };

    // ---- Tab 2: Post Procurement ---------------------------------------------

    /** Post Bulk Edit for the selection, or for one card's Edit button. */
    const openPostBulk = (ids: string[] = pendingIds) => {
        if (ids.length === 0) {
            toast(
                'No Items to Edit',
                'No PR is available for post-procurement edit.',
                'warning',
            );

            return;
        }
        // v1 openPostBulkEditModal(): the server checks the saved details first.
        send('put', `${base}/post/check`, { items: ids }, (next) => {
            setPostBulkIds(ids);
            setPostBulk(prefill(next.posts, ids));
        });
    };

    /** The saved details when every PR has some (the server made sure they match), else blank. */
    const prefill = (all: Record<string, Post>, ids: string[]): Post => {
        const first = all[ids[0] ?? ''];

        return first && ids.every((id) => all[id]) ? { ...first } : BLANK_POST;
    };

    const applyPostBulk = () => {
        if (!postBulk) {
            return;
        }
        send(
            'put',
            `${base}/post`,
            { items: postBulkIds, ...postBulk },
            (next) => setPostBulk(prefill(next.posts, postBulkIds)),
        );
    };

    /** Forward the selection, or one card (`edit`: change a forwarded PR's date). */
    const openForward = (ids: string[] = pendingIds, edit = false) => {
        if (ids.length === 0) {
            toast(
                'No Items Selected',
                'Please select at least one item to forward to PMU.',
                'warning',
            );

            return;
        }
        const label = (id: string) =>
            groups.find((g) => g.procID === id)?.pr_number ?? id;
        const missing = ids.filter((id) => {
            const p = posts[id];

            return !(p && FORWARD_KEYS.every((k) => hasValue(p[k])));
        });
        if (missing.length > 0) {
            showAlert({
                title: 'Cannot Forward to PMU',
                text: `The following PR(s) are missing required post-procurement fields (Resolution Award Number/Date, Notice of Award Number/Date, Awarded Amount, or Supplier): ${missing.map(label).join(', ')}. Please complete all fields before forwarding.`,
                icon: 'error',
                toast: true,
                position: 'top-end',
                timer: 8000,
            });

            return;
        }
        const done = forwardedIds(ids);
        if (done.length > 0 && !edit) {
            const all = done.length === ids.length;
            showAlert({
                title: 'Already Forwarded',
                text: all
                    ? `The following PR(s) are already forwarded to PMU: ${done.map(label).join(', ')}. No action needed.`
                    : `The following PR(s) are already forwarded to PMU: ${done.map(label).join(', ')}. Proceeding will update their forwarded date.`,
                icon: all ? 'error' : 'warning',
                toast: true,
                position: 'top-end',
                timer: 6000,
            });
            if (all) {
                return;
            }
        }
        const dates = [
            ...new Set(done.map((id) => props.forwarded[id]?.input)),
        ];
        setForward({
            ids,
            at: dates.length === 1 && dates[0] ? dates[0] : props.now,
        });
    };

    // The PRs the Edit modal works on (the selection, or one card's Edit / Add).
    const pickedGroups = rowsOf(groups, bulk?.ids ?? []);
    const pickedRows = pickedGroups.map(current);
    const historyGroup = groups.find((g) => g.procID === history);
    const confirmApply = useConfirm(APPLY_ASK, applyBulk);
    const canApply =
        tab === 1 &&
        !!bulk &&
        !bulkOnlyAdd(bulk, pickedRows) &&
        bulkErrors(
            groups,
            modes,
            groups.map((g) => g.procID),
        ).length === 0;
    const editErrors = bulkErrors(
        groups,
        modes,
        groups.map((g) => g.procID),
    );

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
                <DialogHeader className="sr-only">
                    <DialogTitle>Bulk Edit Mode of Procurement</DialogTitle>
                    <DialogDescription>
                        {groups.length} procurement(s) picked on the list.
                    </DialogDescription>
                </DialogHeader>
                <div className="shrink-0 border-b shadow-xs">
                    {/* As the single-PR modals' header, for the whole pick. */}
                    <div className="overflow-hidden bg-card">
                        <div className="h-1 bg-gradient-to-r from-emerald-600 to-emerald-400" />
                        <div className="flex flex-wrap items-center gap-2 px-6 pt-4 pr-14 pb-3">
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[13px] font-bold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                <Layers className="size-4" />
                                Bulk Edit Mode of Procurement
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-[13px] font-semibold text-blue-700 dark:border-blue-700/60 dark:bg-blue-900/30 dark:text-blue-300">
                                {groups.length} PR
                                {groups.length === 1 ? '' : 's'} picked on the
                                list
                            </span>
                        </div>
                    </div>
                    <Stepper
                        flat
                        tab={tab}
                        postAvailable={isPostAvailable}
                        onTab={goTo}
                    />
                </div>

                <div
                    key={tab}
                    className="pmis-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto bg-muted/30 p-4"
                >
                    {tab === 1 ? (
                        <>
                            {editErrors.length > 0 ? (
                                <>
                                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                                        <Lock className="mt-0.5 size-3.5 shrink-0" />
                                        <span>
                                            These PRs can't be edited together.{' '}
                                            {editErrors.join(' ')} Close this
                                            and pick PRs with the same mode and
                                            data on the list.
                                        </span>
                                    </div>
                                    <ul className="space-y-3">
                                        {groups.map((group) => (
                                            <ItemCard
                                                key={group.procID}
                                                plain
                                                item={toCard(group)}
                                                abc={group.abc}
                                                modes={modes}
                                                label={group.pr_number ?? ''}
                                                noun="PR"
                                                ready={eligible(group)}
                                                selected={false}
                                                canAdd={false}
                                                onOpenEdit={() => undefined}
                                                onOpenAdd={() => undefined}
                                                onSelect={() => undefined}
                                                onHistory={() =>
                                                    setHistory(group.procID)
                                                }
                                            />
                                        ))}
                                    </ul>
                                </>
                            ) : (
                                bulk && (
                                    <BulkForm
                                        bulk={bulk}
                                        rows={pickedRows}
                                        targets={pickedGroups.map(toTarget)}
                                        abc={modalAbc(pickedGroups)}
                                        modes={modes}
                                        canEditMop={canEditMop}
                                        withPost={pickedGroups.map((g) =>
                                            withPost.has(g.procID),
                                        )}
                                        onChange={setBulk}
                                        onReset={() =>
                                            setBulk(freshBulk(groups, modes))
                                        }
                                    />
                                )
                            )}
                        </>
                    ) : (
                        <>
                            <PostList
                                groups={eligibleGroups}
                                posts={posts}
                                suppliers={suppliers}
                                modes={modes}
                                forwarded={props.forwarded}
                                canForward={props.canForward}
                                canEditMop={canEditMop}
                                canView={can('view_procurement')}
                                pendingIds={pendingIds}
                                busy={busy}
                                onBulk={openPostBulk}
                                onForward={openForward}
                            />
                        </>
                    )}
                </div>

                <DialogFooter className="shrink-0 border-t border-border p-3">
                    <Button variant="secondary" onClick={onClose}>
                        Close
                    </Button>
                    {canApply && (
                        <Button
                            onClick={confirmApply.request}
                            disabled={busy}
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            {busy ? <Spinner /> : <Check />}
                            Apply
                        </Button>
                    )}
                </DialogFooter>
                {confirmApply.dialog}

                {historyGroup && (
                    <HistoryListDialog
                        title="Mode of Procurement History"
                        description={`PR Number: ${historyGroup.pr_number ?? 'N/A'}`}
                        rows={toCard(historyGroup).modes.slice(0, -1)}
                        abc={historyGroup.abc}
                        modes={modes}
                        canEditMop={false}
                        onEdit={() => undefined}
                        onClose={() => setHistory(null)}
                    />
                )}

                {postBulk && (
                    <PostBulkDialog
                        data={postBulk}
                        labels={eligibleGroups
                            .filter((g) => postBulkIds.includes(g.procID))
                            .map((g) => g.pr_number ?? '')}
                        noun="PR"
                        note="Only the fields you fill in are applied to every selected PR; blank fields leave each PR's value as it is."
                        suppliers={suppliers}
                        busy={busy}
                        ask={APPLY_ASK}
                        onChange={setPostBulk}
                        onApply={applyPostBulk}
                        onClose={() => setPostBulk(null)}
                    />
                )}

                {forward && (
                    <ForwardManyDialog
                        subtitle={`${forward.ids.length} PR(s) selected`}
                        initial={forward.at}
                        forwardedCount={forwardedIds(forward.ids).length}
                        pendingCount={
                            forward.ids.length -
                            forwardedIds(forward.ids).length
                        }
                        busy={busy}
                        onClose={() => setForward(null)}
                        onConfirm={(at) =>
                            send(
                                'post',
                                `${base}/forward`,
                                {
                                    items: forward.ids,
                                    actual_date_forwarded: at,
                                },
                                () => {
                                    setForward(null);
                                },
                            )
                        }
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

/** v1's Post Procurement tab: the PRs whose current mode opens it, as cards. */
function PostList({
    groups,
    posts,
    suppliers,
    modes,
    forwarded,
    canForward,
    canEditMop,
    canView,
    pendingIds,
    busy,
    onBulk,
    onForward,
}: {
    groups: Group[];
    posts: Props['posts'];
    suppliers: Supplier[];
    modes: Props['modes'];
    forwarded: Props['forwarded'];
    canForward: string[];
    canEditMop: boolean;
    canView: boolean;
    /** The PRs Edit and Forward act on: eligible, not yet forwarded. */
    pendingIds: string[];
    busy: boolean;
    onBulk: (ids?: string[]) => void;
    onForward: (ids?: string[], edit?: boolean) => void;
}) {
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const needle = query.trim().toLowerCase();
    const found = groups.filter(
        (g) =>
            !needle ||
            `${g.pr_number ?? ''} ${g.procurement_program_project ?? ''}`
                .toLowerCase()
                .includes(needle),
    );
    const ready = pendingIds.some((id) => canForward.includes(id));
    const done = groups.filter((g) => forwarded[g.procID]).length;
    const pageNo = Math.min(
        page,
        Math.max(1, Math.ceil(found.length / perPage)),
    );
    const shown = found.slice((pageNo - 1) * perPage, pageNo * perPage);

    return (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
            <div className="space-y-3 p-4">
                <p className="text-[13px] text-muted-foreground">
                    {`${groups.length} PR${groups.length === 1 ? '' : 's'} available for post-procurement`}
                </p>
                {groups.length > SEARCH_FROM && (
                    <ItemSearch
                        value={query}
                        placeholder="Search PR no. or project"
                        onChange={(v) => {
                            setQuery(v);
                            setPage(1);
                        }}
                    />
                )}
                {groups.length === 0 && (
                    <p className="py-6 text-center text-[13px] text-muted-foreground">
                        No PR is ready for post-procurement yet.
                    </p>
                )}
                {groups.length > 0 && found.length === 0 && (
                    <p className="py-6 text-center text-[13px] text-muted-foreground">
                        {`No PRs match "${query.trim()}".`}
                    </p>
                )}
                {pendingIds.length > 0 && (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                {pendingIds.length} PR(s) to edit or forward
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    size="sm"
                                    onClick={() => onBulk()}
                                    disabled={busy}
                                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                    <Pencil />
                                    Edit
                                </Button>
                                {ready ? (
                                    <Button
                                        size="sm"
                                        onClick={() => onForward()}
                                        className="bg-blue-600 text-white hover:bg-blue-700"
                                    >
                                        <Send />
                                        Forward to PMU
                                        {done > 0 && (
                                            <span className="rounded-full bg-blue-200 px-1.5 py-0.5 text-xs text-blue-800">
                                                {done} done
                                            </span>
                                        )}
                                    </Button>
                                ) : (
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <span tabIndex={0}>
                                                <Button
                                                    size="sm"
                                                    disabled
                                                    variant="outline"
                                                >
                                                    <Lock />
                                                    Forward to PMU
                                                </Button>
                                            </span>
                                        </TooltipTrigger>
                                        <TooltipContent className="max-w-72">
                                            <p className="mb-1 font-semibold">
                                                Complete all required fields to
                                                forward:
                                            </p>
                                            <p>
                                                Resolution Award Number,
                                                Resolution Award Date, Notice of
                                                Award Number, Notice of Award
                                                Date, Awarded Amount, Supplier.
                                            </p>
                                        </TooltipContent>
                                    </Tooltip>
                                )}
                            </div>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            <span className="font-semibold text-red-500">
                                *
                            </span>{' '}
                            Needed to forward to PMU. Not required to save: fill
                            in what you have now.
                        </p>
                    </>
                )}
                <ul className="space-y-3">
                    {shown.map((group) => {
                        const id = group.procID;

                        return (
                            <ItemPostCard
                                key={id}
                                item={toCard(group)}
                                post={posts[id]}
                                suppliers={suppliers}
                                modes={modes}
                                label={group.pr_number ?? ''}
                                noun="PR"
                                link={
                                    canView
                                        ? `/procurements/${id}/view`
                                        : undefined
                                }
                                sent={forwarded[id]}
                                plain
                                selected={false}
                                canEditMop={canEditMop}
                                onSelect={() => undefined}
                                onForward={() => onForward([id], true)}
                                onEdit={() => undefined}
                            />
                        );
                    })}
                </ul>
            </div>
            <ItemsFooter
                total={found.length}
                perPage={perPage}
                page={pageNo}
                onPage={setPage}
                onPerPage={(n) => {
                    setPerPage(n);
                    setPage(1);
                }}
            />
        </section>
    );
}

/**
 * v1's Edit modal as the Edit tab itself: the picked PRs, then one card with
 * the mode in its green header and the schedule fields below. For a PR still
 * at For BAC decision (mode 1) only the Add Mode of Procurement button shows.
 * Same rules as v1.
 */
function BulkForm({
    bulk,
    rows,
    targets,
    abc,
    modes,
    canEditMop,
    withPost,
    onChange,
    onReset,
}: {
    bulk: Bulk;
    rows: MopRow[];
    /** The PRs being edited, in list order (rows / withPost follow it). */
    targets: EditTarget[];
    abc: number;
    modes: Props['modes'];
    canEditMop: boolean;
    withPost: boolean[];
    onChange: (bulk: Bulk) => void;
    /** Leave the add form: back to the PRs' saved values. */
    onReset: () => void;
}) {
    const fields = FIELDS.filter((f) => fieldShown(f, bulk.mode, abc));
    // v1 getDisableInputsProperty() / getDisableModeSelectProperty() / getShowAddModeButtonProperty().
    const disableInputs =
        !canEditMop &&
        rows.length > 0 &&
        rows.every((r, i) => r.bidding_result === 'SUCCESSFUL' && withPost[i]);
    const disableMode = !bulk.addForm && rows.some(itemHasSchedule);
    const showAdd =
        !bulk.addForm &&
        rows.length > 0 &&
        rows.every((r) => canAddItemMode(r, false, true));
    const required = postRequiredFields(bulk.mode, abc);
    const single = targets.length === 1;
    const startAdd = () =>
        onChange({ ...bulk, mode: null, values: {}, addForm: true });
    const onlyAdd = bulkOnlyAdd(bulk, rows);

    return (
        <div className="space-y-3">
            <EditTargets
                targets={targets}
                summary={`Editing ${targets.length} PRs with the same mode and schedule data`}
            />

            {disableInputs && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                    <Lock className="mt-0.5 size-4 shrink-0" />
                    {single ? 'This PR has' : 'These PRs have'} a SUCCESSFUL
                    bidding result with post-procurement data. Editing{' '}
                    {single ? 'it' : 'them'} requires the Edit Mode of
                    Procurement permission.
                </div>
            )}

            {onlyAdd ? (
                <div className="flex justify-end">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={disableInputs}
                        onClick={startAdd}
                        className="border-emerald-300 bg-card text-emerald-700 hover:bg-emerald-50"
                    >
                        <Plus />
                        Add Mode of Procurement
                    </Button>
                </div>
            ) : (
                <>
                    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
                        <div className="border-b border-emerald-500 bg-gradient-to-r from-emerald-50 to-emerald-100 px-4 py-4 dark:border-emerald-600 dark:from-emerald-900/30 dark:to-emerald-900/20">
                            <label
                                htmlFor="bulk-mode"
                                className="mb-1 block text-xs font-semibold tracking-wide text-emerald-800 uppercase dark:text-emerald-300"
                            >
                                {bulk.addForm
                                    ? 'New Mode of Procurement'
                                    : 'Mode of Procurement'}
                            </label>
                            <div className="flex items-center gap-3">
                                <select
                                    id="bulk-mode"
                                    value={bulk.mode ?? ''}
                                    disabled={
                                        disableInputs || disableMode || showAdd
                                    }
                                    onChange={(e) => {
                                        const mode =
                                            e.target.value === ''
                                                ? null
                                                : Number(e.target.value);
                                        // v1: a new mode starts blank; otherwise the PRs' common values.
                                        onChange({
                                            ...bulk,
                                            mode,
                                            values: bulk.addForm
                                                ? {}
                                                : bulkValues(rows, mode, abc),
                                        });
                                    }}
                                    className={cn(
                                        FORM_INPUT,
                                        'min-w-0 flex-1 border-emerald-300 bg-card text-base font-semibold shadow-xs',
                                    )}
                                >
                                    <option value="">Select Mode...</option>
                                    {modes.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div className="space-y-4 p-4">
                            {required.length > 0 && (
                                <p className="text-xs text-muted-foreground">
                                    <span className="font-semibold text-red-500">
                                        *
                                    </span>{' '}
                                    Needed to unlock Post Procurement. Not
                                    required to save: fill in what you have now.
                                </p>
                            )}
                            <FieldSections
                                fields={fields}
                                values={bulk.values}
                                requiredKeys={required}
                                disabled={disableInputs}
                                onChange={(key, value) =>
                                    onChange({
                                        ...bulk,
                                        values: {
                                            ...bulk.values,
                                            [key]: value ?? '',
                                        },
                                    })
                                }
                            />
                        </div>
                    </section>
                    <div className="flex flex-wrap justify-end gap-2">
                        {showAdd && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={disableInputs}
                                onClick={startAdd}
                                className="border-emerald-300 bg-card text-emerald-700 hover:bg-emerald-50"
                            >
                                <Plus />
                                Add Mode of Procurement
                            </Button>
                        )}
                        {bulk.addForm && (
                            <Button variant="outline" onClick={onReset}>
                                Back
                            </Button>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
