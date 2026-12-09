import { Head, router } from '@inertiajs/react';
import type { Page as InertiaPage } from '@inertiajs/core';
import {
    Check,
    ChevronDown,
    ChevronRight,
    Lock,
    Pencil,
    Plus,
    Send,
} from 'lucide-react';
import { useState } from 'react';
import type { Post, Supplier } from '@/components/pmis/mop-shared';
import {
    FIELDS,
    FieldInput,
    fieldShown,
    ForwardManyDialog,
    INPUT,
    PostBulkDialog,
    SectionTitle,
    SelectionBar,
    Stepper,
    toast,
} from '@/components/pmis/mop-shared';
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
import { useCan } from '@/hooks/use-can';
import type { MopRow, ScheduleField } from '@/lib/mop-rules';
import {
    ABC_THRESHOLD,
    canAddItemMode,
    hasValue,
    itemHasSchedule,
    postAvailable,
} from '@/lib/mop-rules';
import { confirmAlert, showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

type Group = {
    procID: string;
    pr_number: string | null;
    procurement_program_project: string | null;
    abc: number | null;
    /** Oldest first; the last one is the PR's current mode. */
    modes: MopRow[];
};

type Props = {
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
    backQuery: string;
    ids: string[];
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

const peso = (n: number) =>
    `₱${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const current = (group: Group): MopRow =>
    group.modes.reduce((a, b) => (b.mode_order > a.mode_order ? b : a));

const eligible = (group: Group) => postAvailable([current(group)], group.abc);

/** v1's m/d/Y for a date. */
const mdy = (value: string | null | undefined) => {
    if (!value) {
        return '-';
    }
    const [y, m, d] = value.slice(0, 10).split('-');

    return y && m && d ? `${m}/${d}/${y}` : value;
};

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

/** v1 ModeOfProcurementBulkEditPerLotPage. */
export default function BulkEdit(props: Props) {
    const { groups, modes, suppliers, posts } = props;
    const can = useCan();
    const canEditMop = can('edit_mode::of::procurement');
    const base = '/mode-of-procurement/bulk-edit';

    const [tab, setTab] = useState<1 | 2>(1);
    const [history, setHistory] = useState<string | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [selectedPost, setSelectedPost] = useState<string[]>([]);
    const [bulk, setBulk] = useState<Bulk | null>(null);
    const [postBulk, setPostBulk] = useState<Post | null>(null);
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
            onSuccess: (next: InertiaPage) =>
                onDone?.(next.props as unknown as Props),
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
        setSelected([]);
        setSelectedPost([]);
        setTab(t);
    };

    // ---- Tab 1: Edit (bulk) --------------------------------------------------

    const rowsOf = (list: Group[], ids: string[]) =>
        list.filter((g) => ids.includes(g.procID));

    const openBulk = () => {
        if (selected.length === 0) {
            toast(
                'No Items Selected',
                'Please select at least one procurement to edit.',
                'warning',
            );

            return;
        }
        // v1 openBulkEditModal(): the server checks the selection first.
        send('put', `${base}/check`, { items: selected }, (next) => {
            const picked = rowsOf(next.groups, selected);
            const rows = picked.map(current);
            const mode = rows[0]?.mode_of_procurement_id ?? null;
            setBulk({
                mode,
                values: bulkValues(rows, mode, modalAbc(picked)),
                addForm: false,
            });
        });
    };

    const applyBulk = async () => {
        if (!bulk) {
            return;
        }
        const ok = await confirmAlert({
            title: 'Apply Changes?',
            text: 'Apply changes to selected items?',
            confirmText: 'Yes, Apply',
        });
        if (!ok) {
            return;
        }
        send(
            'put',
            `${base}/modes`,
            {
                items: selected,
                mode_of_procurement_id: bulk.mode,
                add_form: bulk.addForm,
                ...bulk.values,
            },
            (next) => {
                // v1 keeps the modal open and reloads its values.
                const picked = rowsOf(next.groups, selected);
                const rows = picked.map(current);
                const mode = rows[0]?.mode_of_procurement_id ?? bulk.mode;
                setBulk({
                    mode,
                    values: bulkValues(rows, mode, modalAbc(picked)),
                    addForm: false,
                });
            },
        );
    };

    // ---- Tab 2: Post Procurement ---------------------------------------------

    const openPostBulk = () => {
        if (selectedPost.length === 0) {
            toast(
                'No Items Selected',
                'Please select at least one procurement to bulk edit.',
                'warning',
            );

            return;
        }
        // v1 openPostBulkEditModal(): the server checks the saved details first.
        send('put', `${base}/post/check`, { items: selectedPost }, (next) =>
            setPostBulk(prefill(next.posts, selectedPost)),
        );
    };

    /** The saved details when every PR has some (the server made sure they match), else blank. */
    const prefill = (all: Record<string, Post>, ids: string[]): Post => {
        const first = all[ids[0] ?? ''];

        return first && ids.every((id) => all[id]) ? { ...first } : BLANK_POST;
    };

    const applyPostBulk = async () => {
        if (!postBulk) {
            return;
        }
        const ok = await confirmAlert({
            title: 'Apply Changes?',
            text: 'Apply changes to selected items?',
            confirmText: 'Yes, Apply',
        });
        if (!ok) {
            return;
        }
        send(
            'put',
            `${base}/post`,
            { items: selectedPost, ...postBulk },
            (next) => setPostBulk(prefill(next.posts, selectedPost)),
        );
    };

    const openForward = () => {
        const ids = selectedPost;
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
        if (done.length > 0) {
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

    const canForwardNow = selectedPost.some((id) =>
        props.canForward.includes(id),
    );

    const pickedGroups = rowsOf(groups, selected);
    const pickedRows = pickedGroups.map(current);

    return (
        <>
            <Head title="Mode of Procurement" />
            <div className="space-y-6 pb-20">
                <Stepper
                    tab={tab}
                    postAvailable={isPostAvailable}
                    onTab={goTo}
                />

                {tab === 1 ? (
                    <>
                        {selected.length > 0 && (
                            <SelectionBar
                                count={selected.length}
                                noun="procurement"
                                text="Click Edit to update mode of procurement data for all selected PRs"
                                onClear={() => setSelected([])}
                            >
                                <Button
                                    onClick={openBulk}
                                    disabled={busy}
                                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                    <Pencil />
                                    Edit
                                </Button>
                            </SelectionBar>
                        )}

                        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-md dark:border-neutral-700 dark:bg-neutral-800">
                            <SectionTitle
                                title="Selected Purchase Requests"
                                text="Select PRs and use Bulk Edit to update multiple records"
                            />
                            <div className="max-h-[60vh] overflow-auto">
                                <table className="w-full min-w-max text-xs">
                                    <caption className="sr-only">
                                        Selected Purchase Requests for Bulk
                                        Editing
                                    </caption>
                                    <thead className="sticky top-0 z-10 bg-gray-200 dark:bg-neutral-900">
                                        <tr>
                                            <th className="w-12 px-2 py-3 text-center">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Select all procurements"
                                                    checked={
                                                        groups.length > 0 &&
                                                        selected.length ===
                                                            groups.length
                                                    }
                                                    onChange={(e) =>
                                                        setSelected(
                                                            e.target.checked
                                                                ? groups.map(
                                                                      (g) =>
                                                                          g.procID,
                                                                  )
                                                                : [],
                                                        )
                                                    }
                                                    className="rounded border-gray-300 text-emerald-600"
                                                />
                                            </th>
                                            <th className="w-16 px-2 py-3" />
                                            <th className="w-32 px-2 py-3 text-left font-semibold">
                                                PR Number
                                            </th>
                                            <th className="w-64 px-2 py-3 text-left font-semibold">
                                                Procurement Program / Project
                                            </th>
                                            <th className="w-32 px-2 py-3 text-right font-semibold">
                                                ABC Amount
                                            </th>
                                            <th className="w-44 px-2 py-3 text-left font-semibold">
                                                Mode of Procurement
                                            </th>
                                            {FIELDS.map((f) => (
                                                <th
                                                    key={f.key}
                                                    className="px-2 py-3 text-left font-semibold whitespace-nowrap"
                                                >
                                                    {f.label}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200 dark:divide-neutral-700">
                                        {groups.length === 0 && (
                                            <tr>
                                                <td
                                                    colSpan={FIELDS.length + 6}
                                                    className="px-2 py-8 text-center text-gray-500"
                                                >
                                                    No Per Lot procurement
                                                    requests to display.
                                                </td>
                                            </tr>
                                        )}
                                        {groups.map((group) => {
                                            const head = current(group);
                                            const open =
                                                history === group.procID;
                                            const older = group.modes
                                                .filter((m) => m !== head)
                                                .sort(
                                                    (a, b) =>
                                                        b.mode_order -
                                                        a.mode_order,
                                                );

                                            return (
                                                <GroupRows
                                                    key={group.procID}
                                                    group={group}
                                                    head={head}
                                                    older={open ? older : []}
                                                    hasOlder={older.length > 0}
                                                    open={open}
                                                    selected={selected.includes(
                                                        group.procID,
                                                    )}
                                                    modes={modes}
                                                    canView={can(
                                                        'view_procurement',
                                                    )}
                                                    onSelect={(on) =>
                                                        setSelected((s) =>
                                                            on
                                                                ? [
                                                                      ...s,
                                                                      group.procID,
                                                                  ]
                                                                : s.filter(
                                                                      (id) =>
                                                                          id !==
                                                                          group.procID,
                                                                  ),
                                                        )
                                                    }
                                                    onHistory={() =>
                                                        setHistory(
                                                            open
                                                                ? null
                                                                : group.procID,
                                                        )
                                                    }
                                                />
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </>
                ) : (
                    <>
                        {selectedPost.length > 0 && (
                            <SelectionBar
                                count={selectedPost.length}
                                noun="procurement"
                                text="Click Edit to update post-procurement data for all selected PRs"
                                onClear={() => setSelectedPost([])}
                            >
                                <Button
                                    onClick={openPostBulk}
                                    disabled={busy}
                                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                    <Pencil />
                                    Edit
                                </Button>
                                <Button
                                    onClick={openForward}
                                    disabled={!canForwardNow}
                                    title={
                                        canForwardNow
                                            ? undefined
                                            : 'Select items and complete all required fields to forward: Resolution Award Number, Resolution Award Date, Notice of Award Number, Notice of Award Date, Awarded Amount, Supplier, Date Receipt of Supplier (NOA)'
                                    }
                                    className="bg-blue-600 text-white hover:bg-blue-700"
                                >
                                    {canForwardNow ? <Send /> : <Lock />}
                                    Forward to PMU
                                    {forwardedIds(selectedPost).length > 0 && (
                                        <span className="ml-1 rounded-full bg-white/20 px-1.5 py-0.5 text-xs">
                                            {forwardedIds(selectedPost).length}{' '}
                                            done
                                        </span>
                                    )}
                                </Button>
                            </SelectionBar>
                        )}

                        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-md dark:border-neutral-700 dark:bg-neutral-800">
                            <SectionTitle
                                title="Post-Procurement Data - Eligible PRs"
                                text="Select PRs with SUCCESSFUL bidding or complete SVP data to bulk edit"
                            />
                            <div className="max-h-[600px] overflow-auto">
                                <PostTable
                                    groups={eligibleGroups}
                                    posts={posts}
                                    suppliers={suppliers}
                                    forwarded={props.forwarded}
                                    selected={selectedPost}
                                    canView={can('view_procurement')}
                                    onSelect={setSelectedPost}
                                />
                            </div>
                        </section>
                    </>
                )}
            </div>

            <div className="fixed right-0 bottom-10 left-0 z-40 border-t border-gray-200 bg-white p-2 lg:left-48 dark:border-neutral-700 dark:bg-neutral-800">
                <div className="mx-auto flex w-full max-w-[110rem] justify-end gap-3 sm:px-6 lg:px-8">
                    <Button
                        variant="secondary"
                        onClick={() =>
                            router.get(
                                `/mode-of-procurement${props.backQuery ? `?${props.backQuery}` : ''}`,
                            )
                        }
                    >
                        Cancel
                    </Button>
                </div>
            </div>

            {bulk && (
                <BulkDialog
                    bulk={bulk}
                    rows={pickedRows}
                    prNumbers={pickedGroups.map((g) => g.pr_number ?? '')}
                    abc={modalAbc(pickedGroups)}
                    modes={modes}
                    canEditMop={canEditMop}
                    withPost={pickedGroups.map((g) => withPost.has(g.procID))}
                    busy={busy}
                    onChange={setBulk}
                    onApply={applyBulk}
                    onClose={() => setBulk(null)}
                />
            )}

            {postBulk && (
                <PostBulkDialog
                    data={postBulk}
                    labels={eligibleGroups
                        .filter((g) => selectedPost.includes(g.procID))
                        .map((g) => g.pr_number ?? '')}
                    noun="PR"
                    note="Only the fields you fill in are applied to every selected PR; blank fields leave each PR's value as it is."
                    suppliers={suppliers}
                    busy={busy}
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
                        forward.ids.length - forwardedIds(forward.ids).length
                    }
                    busy={busy}
                    onClose={() => setForward(null)}
                    onConfirm={(at) =>
                        send(
                            'post',
                            `${base}/forward`,
                            { items: forward.ids, actual_date_forwarded: at },
                            () => {
                                setForward(null);
                                setSelectedPost([]);
                            },
                        )
                    }
                />
            )}
        </>
    );
}

/** One PR: its current row, and its earlier modes when the history is open. */
function GroupRows({
    group,
    head,
    older,
    hasOlder,
    open,
    selected,
    modes,
    canView,
    onSelect,
    onHistory,
}: {
    group: Group;
    head: MopRow;
    older: MopRow[];
    hasOlder: boolean;
    open: boolean;
    selected: boolean;
    modes: Props['modes'];
    canView: boolean;
    onSelect: (on: boolean) => void;
    onHistory: () => void;
}) {
    const modeName = (row: MopRow) =>
        modes.find((m) => m.id === row.mode_of_procurement_id)?.name ?? 'N/A';
    const cell = (row: MopRow, key: ScheduleField, type: string) => {
        const field = FIELDS.find((f) => f.key === key);
        const value = row[key];

        if (
            !field ||
            !fieldShown(field, row.mode_of_procurement_id, group.abc)
        ) {
            return null;
        }

        return hasValue(value) ? (type === 'date' ? mdy(value) : value) : '-';
    };
    const chip =
        'inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';

    const rowCells = (row: MopRow) =>
        FIELDS.map((f) => (
            <td key={f.key} className="px-2 py-2 whitespace-nowrap">
                {cell(row, f.key, f.type) ?? (
                    <span className="text-gray-300">-</span>
                )}
            </td>
        ));

    return (
        <>
            <tr
                className={cn(
                    'hover:bg-gray-50 dark:hover:bg-neutral-700',
                    selected && 'bg-emerald-100 dark:bg-emerald-900/30',
                )}
            >
                <td className="px-2 py-2 text-center">
                    <input
                        type="checkbox"
                        aria-label={`Select PR #${group.pr_number}`}
                        checked={selected}
                        onChange={(e) => onSelect(e.target.checked)}
                        className="rounded border-gray-300 text-emerald-600"
                    />
                </td>
                <td className="px-2 py-2 text-center">
                    {hasOlder && (
                        <button
                            type="button"
                            onClick={onHistory}
                            title="Toggle History"
                            aria-expanded={open}
                            className={cn(
                                'rounded p-1 text-gray-500 hover:bg-emerald-100',
                                open && 'bg-emerald-100 text-emerald-600',
                            )}
                        >
                            {open ? (
                                <ChevronDown className="size-4" />
                            ) : (
                                <ChevronRight className="size-4" />
                            )}
                        </button>
                    )}
                </td>
                <td className="px-2 py-2 font-medium">
                    {canView ? (
                        <a
                            href={`/procurements/${group.procID}/view`}
                            target="_blank"
                            rel="noreferrer"
                            className={cn(chip, 'hover:bg-emerald-100')}
                        >
                            {group.pr_number}
                        </a>
                    ) : (
                        <span className={chip}>{group.pr_number}</span>
                    )}
                </td>
                <td className="px-2 py-2 text-gray-700 dark:text-gray-300">
                    <div
                        className="max-w-xs truncate"
                        title={group.procurement_program_project ?? undefined}
                    >
                        {group.procurement_program_project}
                    </div>
                </td>
                <td className="px-2 py-2 text-right font-medium">
                    {peso(group.abc ?? 0)}
                </td>
                <td className="px-2 py-2 font-medium">{modeName(head)}</td>
                {rowCells(head)}
            </tr>
            {older.map((row) => (
                <tr
                    key={row.uid}
                    className="bg-amber-50 text-gray-600 dark:bg-amber-900/10 dark:text-gray-400"
                >
                    <td />
                    <td />
                    <td />
                    <td className="px-2 py-2 text-gray-400 italic">History</td>
                    <td className="px-2 py-2 text-right">
                        {peso(group.abc ?? 0)}
                    </td>
                    <td className="px-2 py-2">{modeName(row)}</td>
                    {rowCells(row)}
                </tr>
            ))}
        </>
    );
}

/** v1's Post Procurement table: the PRs whose current mode opens the Post tab. */
function PostTable({
    groups,
    posts,
    suppliers,
    forwarded,
    selected,
    canView,
    onSelect,
}: {
    groups: Group[];
    posts: Props['posts'];
    suppliers: Supplier[];
    forwarded: Props['forwarded'];
    selected: string[];
    canView: boolean;
    onSelect: (ids: string[]) => void;
}) {
    // A forwarded PR has no checkbox.
    const pickable = groups.filter((g) => !forwarded[g.procID]);
    const chip =
        'inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';
    const heads = [
        'Resolution Award Number',
        'Resolution Award Date',
        'Notice of Award Number',
        'Notice of Award Date',
        'Awarded Amount',
        'PhilGEPS Notice of Award No.',
        'PhilGEPS Posting of Award',
        'Supplier',
        'Date Receipt of Supplier (NOA)',
    ];

    return (
        <table className="w-full min-w-max text-xs">
            <thead className="sticky top-0 z-10 bg-gray-200 dark:bg-neutral-900">
                <tr>
                    <th className="w-12 px-2 py-3 text-center">
                        <input
                            type="checkbox"
                            aria-label="Select all eligible procurements"
                            checked={
                                pickable.length > 0 &&
                                pickable.every((g) =>
                                    selected.includes(g.procID),
                                )
                            }
                            onChange={(e) =>
                                onSelect(
                                    e.target.checked
                                        ? pickable.map((g) => g.procID)
                                        : [],
                                )
                            }
                            className="rounded border-gray-300 text-emerald-600"
                        />
                    </th>
                    <th className="w-32 px-2 py-3 text-left font-semibold">
                        PR Number
                    </th>
                    <th className="w-64 px-2 py-3 text-left font-semibold">
                        Procurement Program / Project
                    </th>
                    {heads.map((h) => (
                        <th
                            key={h}
                            className="px-2 py-3 text-left font-semibold whitespace-nowrap"
                        >
                            {h}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-neutral-700">
                {groups.length === 0 && (
                    <tr>
                        <td
                            colSpan={heads.length + 3}
                            className="px-2 py-8 text-center text-gray-500"
                        >
                            No PR is ready for post-procurement yet.
                        </td>
                    </tr>
                )}
                {groups.map((group) => {
                    const post = posts[group.procID];
                    const done = forwarded[group.procID];
                    const isSelected = selected.includes(group.procID);
                    const text = (v: string | null | undefined) => v || '-';

                    return (
                        <tr
                            key={group.procID}
                            className={cn(
                                'hover:bg-gray-50 dark:hover:bg-neutral-700',
                                done && 'bg-blue-50 dark:bg-blue-900/20',
                                isSelected &&
                                    'bg-emerald-100 outline outline-2 -outline-offset-2 outline-emerald-400 dark:bg-emerald-900/30',
                            )}
                        >
                            <td className="px-2 py-2 text-center">
                                {done ? (
                                    <span
                                        title={`Forwarded to PMU: ${done.at}`}
                                        className="inline-flex rounded-full bg-blue-100 p-1 text-blue-700"
                                    >
                                        <Check className="size-3.5" />
                                    </span>
                                ) : (
                                    <input
                                        type="checkbox"
                                        aria-label={`Select PR #${group.pr_number}`}
                                        checked={isSelected}
                                        onChange={(e) =>
                                            onSelect(
                                                e.target.checked
                                                    ? [
                                                          ...selected,
                                                          group.procID,
                                                      ]
                                                    : selected.filter(
                                                          (id) =>
                                                              id !==
                                                              group.procID,
                                                      ),
                                            )
                                        }
                                        className="rounded border-gray-300 text-emerald-600"
                                    />
                                )}
                            </td>
                            <td className="px-2 py-2 font-medium">
                                {canView ? (
                                    <a
                                        href={`/procurements/${group.procID}/view`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className={cn(
                                            chip,
                                            'hover:bg-emerald-100',
                                        )}
                                    >
                                        {group.pr_number}
                                    </a>
                                ) : (
                                    <span className={chip}>
                                        {group.pr_number}
                                    </span>
                                )}
                            </td>
                            <td className="px-2 py-2 text-gray-700 dark:text-gray-300">
                                <div
                                    className="max-w-xs truncate"
                                    title={
                                        group.procurement_program_project ??
                                        undefined
                                    }
                                >
                                    {group.procurement_program_project}
                                </div>
                            </td>
                            <td className="px-2 py-2">
                                {text(post?.resolution_award_number)}
                            </td>
                            <td className="px-2 py-2">
                                {mdy(post?.resolution_award_date)}
                            </td>
                            <td className="px-2 py-2">
                                {text(post?.notice_of_award_number)}
                            </td>
                            <td className="px-2 py-2">
                                {mdy(post?.notice_of_award)}
                            </td>
                            <td className="px-2 py-2 text-right font-medium">
                                {post?.awarded_amount
                                    ? `₱${post.awarded_amount}`
                                    : '-'}
                            </td>
                            <td className="px-2 py-2">
                                {text(post?.philgeps_notice_of_award_no)}
                            </td>
                            <td className="px-2 py-2">
                                {mdy(post?.philgeps_posting_of_award)}
                            </td>
                            <td className="px-2 py-2">
                                {suppliers.find(
                                    (s) => s.id === post?.supplier_id,
                                )?.name ?? '-'}
                            </td>
                            <td className="px-2 py-2">
                                {mdy(post?.date_receipt_of_supplier_noa)}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

/** v1's Edit modal: one row of schedule fields for the picked PRs. */
function BulkDialog({
    bulk,
    rows,
    prNumbers,
    abc,
    modes,
    canEditMop,
    withPost,
    busy,
    onChange,
    onApply,
    onClose,
}: {
    bulk: Bulk;
    rows: MopRow[];
    prNumbers: string[];
    abc: number;
    modes: Props['modes'];
    canEditMop: boolean;
    withPost: boolean[];
    busy: boolean;
    onChange: (bulk: Bulk) => void;
    onApply: () => void;
    onClose: () => void;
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

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto border-t-4 border-t-emerald-600 sm:max-w-6xl">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Bulk Edit Mode of Procurement
                    </DialogTitle>
                    <DialogDescription>
                        {prNumbers.length} procurement(s) selected.
                    </DialogDescription>
                </DialogHeader>
                {disableInputs && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                        <Lock className="mt-0.5 size-4" />
                        These PRs have a SUCCESSFUL bidding result with
                        post-procurement data. Editing them requires the Edit
                        Mode of Procurement permission.
                    </div>
                )}
                <div className="max-h-[60vh] overflow-auto rounded-lg border border-gray-200 dark:border-neutral-700">
                    <table className="w-full min-w-max text-xs">
                        <thead className="sticky top-0 bg-gray-100 dark:bg-neutral-900">
                            <tr>
                                <th className="w-12 px-2 py-2 text-center font-semibold">
                                    Actions
                                </th>
                                <th className="w-44 px-2 py-2 text-left font-semibold">
                                    Mode of Procurement
                                </th>
                                {fields.map((f) => (
                                    <th
                                        key={f.key}
                                        className="px-2 py-2 text-left font-semibold whitespace-nowrap"
                                    >
                                        {f.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td className="px-2 py-2 text-center">
                                    {showAdd && (
                                        <button
                                            type="button"
                                            disabled={disableInputs}
                                            onClick={() =>
                                                onChange({
                                                    mode: null,
                                                    values: {},
                                                    addForm: true,
                                                })
                                            }
                                            aria-label="Add mode"
                                            title="Add new mode to all selected procurements after applying changes"
                                            className="inline-flex size-7 items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50 disabled:opacity-50"
                                        >
                                            <Plus className="size-4" />
                                        </button>
                                    )}
                                </td>
                                <td className="px-2 py-2">
                                    <select
                                        value={bulk.mode ?? ''}
                                        disabled={
                                            disableInputs ||
                                            disableMode ||
                                            (showAdd && !bulk.addForm)
                                        }
                                        aria-label="Mode of procurement"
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
                                                    : bulkValues(
                                                          rows,
                                                          mode,
                                                          abc,
                                                      ),
                                            });
                                        }}
                                        className={INPUT}
                                    >
                                        <option value="">Select Mode...</option>
                                        {modes.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.name}
                                            </option>
                                        ))}
                                    </select>
                                </td>
                                {fields.map((f) => (
                                    <td key={f.key} className="px-2 py-2">
                                        <FieldInput
                                            field={f}
                                            value={bulk.values[f.key] ?? null}
                                            disabled={disableInputs}
                                            onChange={(v) =>
                                                onChange({
                                                    ...bulk,
                                                    values: {
                                                        ...bulk.values,
                                                        [f.key]: v ?? '',
                                                    },
                                                })
                                            }
                                        />
                                    </td>
                                ))}
                            </tr>
                        </tbody>
                    </table>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={onApply}
                        disabled={busy}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {busy ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
