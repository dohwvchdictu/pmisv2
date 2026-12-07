import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';

export type PmuRow = {
    procID: string;
    pr_number: string | null;
    description: string | null;
    abc: string;
    awarded_amount: string | null;
    supplier: string | null;
    date_receipt_of_supplier_noa: string | null;
    po_date_deadline: string | null;
    po_date: string | null;
    po_contract_number: string | null;
    po_contract_number_link: string | null;
    status: string | null;
    issuance: 'exceeded' | 'overdue' | 'soon' | 'on_track' | null;
    contract_amount: string | null;
    contract_signing_date: string | null;
    notice_to_proceed_date: string | null;
    ntp_link: string | null;
    remarks: string | null;
};

export type Badge = { label: string; tone: string };

const TONES: Record<string, string> = {
    gray: 'bg-gray-100 text-gray-700 dark:bg-neutral-700 dark:text-gray-200',
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
    teal: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
    emerald:
        'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    red: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
    orange: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
    blue: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
};

export function Pill({
    tone,
    children,
}: {
    tone: string;
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
                TONES[tone] ?? TONES.gray,
            )}
        >
            {children}
        </span>
    );
}

/** v1's per-PO status colours. */
export function statusTone(status: string): string {
    return (
        {
            'Forwarded to Supply': 'teal',
            'Ready to Forward': 'emerald',
            'Return to BAC': 'red',
            'For End-User Compliance': 'orange',
            'For Approval of HOPE': 'blue',
            'PO Preparation': 'amber',
        }[status] ?? 'gray'
    );
}

export const ISSUANCE: Record<string, Badge> = {
    exceeded: { label: 'Exceeded', tone: 'red' },
    overdue: { label: 'Overdue', tone: 'orange' },
    soon: { label: 'Due Soon', tone: 'amber' },
    on_track: { label: 'On Track', tone: 'emerald' },
};

const Dash = () => <span className="text-gray-400">—</span>;

/** v1's PR link (to the Procurement view, for view_procurement). */
export function PrLink({ procID, pr }: { procID: string; pr: string | null }) {
    const can = useCan();

    return can('view_procurement') ? (
        <a
            href={`/procurements/${procID}/view`}
            target="_blank"
            rel="noreferrer"
            className="font-semibold whitespace-nowrap text-emerald-700 hover:underline dark:text-emerald-400"
        >
            {pr}
        </a>
    ) : (
        <span className="font-semibold whitespace-nowrap">{pr}</span>
    );
}

export function ExternalLinkCell({
    href,
    label,
}: {
    href: string | null;
    label: string;
}) {
    return href ? (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline dark:text-blue-400"
        >
            {label}
        </a>
    ) : (
        <Dash />
    );
}

/** Client-side pages for a NOA's rows (v1: 5/10/25/50, default 10). */
export function usePager<T>(rows: T[]) {
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const pages = Math.max(1, Math.ceil(rows.length / perPage));
    const current = Math.min(page, pages);
    const offset = (current - 1) * perPage;

    return {
        shown: rows.slice(offset, offset + perPage),
        offset,
        page: current,
        pages,
        perPage,
        total: rows.length,
        setPage,
        setPerPage: (n: number) => {
            setPerPage(n);
            setPage(1);
        },
    };
}

export function Pager({
    pager,
    options = [5, 10, 25, 50],
}: {
    pager: ReturnType<typeof usePager>;
    options?: number[];
}) {
    if (pager.total === 0) {
        return null;
    }

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-gray-600 dark:text-gray-300">
            <label className="flex items-center gap-2">
                Show
                <select
                    value={pager.perPage}
                    onChange={(e) => pager.setPerPage(Number(e.target.value))}
                    className="rounded-lg border border-gray-300 px-2 py-1 dark:border-neutral-600 dark:bg-neutral-700"
                >
                    {options.map((n) => (
                        <option key={n} value={n}>
                            {n}
                        </option>
                    ))}
                </select>
                per page
            </label>
            <span>
                Showing {pager.offset + 1} to{' '}
                {Math.min(pager.offset + pager.perPage, pager.total)} of{' '}
                {pager.total} items
            </span>
            <div className="flex items-center gap-1">
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-7"
                    disabled={pager.page <= 1}
                    onClick={() => pager.setPage(pager.page - 1)}
                    aria-label="Previous page"
                >
                    <ChevronLeft />
                </Button>
                <span className="px-2">
                    {pager.page} / {pager.pages}
                </span>
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-7"
                    disabled={pager.page >= pager.pages}
                    onClick={() => pager.setPage(pager.page + 1)}
                    aria-label="Next page"
                >
                    <ChevronRight />
                </Button>
            </div>
        </div>
    );
}

/** v1 pmu/partials/expanded-table (and the View Details table without the status columns). */
export function PmuRowsTable({
    rows,
    showStatus = true,
}: {
    rows: PmuRow[];
    showStatus?: boolean;
}) {
    const pager = usePager(rows);
    const th =
        'px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap text-gray-600 dark:text-gray-300';
    const td = 'px-3 py-2.5 text-sm whitespace-nowrap';

    return (
        <div className="space-y-3">
            <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-neutral-700">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-neutral-700">
                    <thead className="bg-gray-50 dark:bg-neutral-900">
                        <tr>
                            <th className={th}>PR Number</th>
                            <th className={th}>Title / Description</th>
                            <th className={cn(th, 'text-right')}>
                                ABC / Amount
                            </th>
                            <th className={cn(th, 'text-right')}>
                                Awarded Amount
                            </th>
                            <th className={th}>Supplier</th>
                            <th className={th}>
                                Date Receipt of Supplier (NOA)
                            </th>
                            <th className={th}>PO Date Deadline</th>
                            <th className={th}>PO Date</th>
                            <th className={th}>PO / Contract No.</th>
                            {showStatus && <th className={th}>PO Status</th>}
                            {showStatus && <th className={th}>PO Issuance</th>}
                            <th className={cn(th, 'text-right')}>
                                Contract Amount
                            </th>
                            <th className={th}>Contract Signing Date</th>
                            <th className={th}>NTP Date</th>
                            <th className={th}>NTP Link</th>
                            <th className={th}>Remarks</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white dark:divide-neutral-700 dark:bg-neutral-800">
                        {pager.shown.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={16}
                                    className="px-3 py-8 text-center text-sm text-gray-500"
                                >
                                    {showStatus
                                        ? 'No items found.'
                                        : 'No linked PRs or items found.'}
                                </td>
                            </tr>
                        ) : (
                            pager.shown.map((r, i) => {
                                const warning =
                                    r.issuance && r.issuance !== 'on_track'
                                        ? ISSUANCE[r.issuance]
                                        : null;

                                return (
                                    <tr key={`${r.procID}-${pager.offset + i}`}>
                                        <td className={td}>
                                            <PrLink
                                                procID={r.procID}
                                                pr={r.pr_number}
                                            />
                                        </td>
                                        <td className="max-w-sm min-w-64 px-3 py-2.5 text-sm">
                                            {r.description}
                                        </td>
                                        <td className={cn(td, 'text-right')}>
                                            {r.abc}
                                        </td>
                                        <td className={cn(td, 'text-right')}>
                                            {r.awarded_amount ?? <Dash />}
                                        </td>
                                        <td className="min-w-40 px-3 py-2.5 text-sm">
                                            {r.supplier ?? <Dash />}
                                        </td>
                                        <td className={td}>
                                            {r.date_receipt_of_supplier_noa ?? (
                                                <Dash />
                                            )}
                                        </td>
                                        <td className={td}>
                                            <div className="flex flex-col items-start gap-1">
                                                {r.po_date_deadline ?? <Dash />}
                                                {warning && (
                                                    <Pill tone={warning.tone}>
                                                        {warning.label}
                                                    </Pill>
                                                )}
                                            </div>
                                        </td>
                                        <td className={td}>
                                            {r.po_date ?? <Dash />}
                                        </td>
                                        <td className={td}>
                                            {r.po_contract_number ? (
                                                r.po_contract_number_link ? (
                                                    <ExternalLinkCell
                                                        href={
                                                            r.po_contract_number_link
                                                        }
                                                        label={
                                                            r.po_contract_number
                                                        }
                                                    />
                                                ) : (
                                                    r.po_contract_number
                                                )
                                            ) : (
                                                <Dash />
                                            )}
                                        </td>
                                        {showStatus && (
                                            <td className={td}>
                                                {r.status ? (
                                                    <Pill
                                                        tone={statusTone(
                                                            r.status,
                                                        )}
                                                    >
                                                        {r.status}
                                                    </Pill>
                                                ) : (
                                                    <Dash />
                                                )}
                                            </td>
                                        )}
                                        {showStatus && (
                                            <td className={td}>
                                                {r.issuance ? (
                                                    <Pill
                                                        tone={
                                                            ISSUANCE[r.issuance]
                                                                ?.tone ?? 'gray'
                                                        }
                                                    >
                                                        {
                                                            ISSUANCE[r.issuance]
                                                                ?.label
                                                        }
                                                    </Pill>
                                                ) : (
                                                    <Dash />
                                                )}
                                            </td>
                                        )}
                                        <td className={cn(td, 'text-right')}>
                                            {r.contract_amount ?? <Dash />}
                                        </td>
                                        <td className={td}>
                                            {r.contract_signing_date ?? (
                                                <Dash />
                                            )}
                                        </td>
                                        <td className={td}>
                                            {r.notice_to_proceed_date ?? (
                                                <Dash />
                                            )}
                                        </td>
                                        <td className={td}>
                                            <ExternalLinkCell
                                                href={r.ntp_link}
                                                label="View NTP"
                                            />
                                        </td>
                                        <td
                                            className="max-w-xs px-3 py-2.5 text-sm"
                                            title={r.remarks ?? ''}
                                        >
                                            {r.remarks ? (
                                                showStatus ? (
                                                    r.remarks
                                                ) : r.remarks.length > 40 ? (
                                                    `${r.remarks.slice(0, 40)}...`
                                                ) : (
                                                    r.remarks
                                                )
                                            ) : (
                                                <Dash />
                                            )}
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
            <Pager pager={pager} />
        </div>
    );
}
