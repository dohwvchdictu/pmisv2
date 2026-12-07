import type { ReactNode } from 'react';
import { Pager, PrLink, usePager } from '@/components/pmis/pmu-rows';
import { cn } from '@/lib/utils';

/** A PR (per lot) or item (per item) under a Supply PO / Contract No. */
export type SupplyRow = {
    procID: string;
    pr_number: string | null;
    description: string | null;
    supplier: string | null;
    items: string | null;
    contract_amount: string | null;
    end_user: string | null;
    date_po_receipt_by_supplier: string | null;
    date_of_acceptance: string | null;
    date_coa_stamped_received: string | null;
};

const Dash = () => <span className="text-gray-400">—</span>;

export const SUPPLY_COLUMNS = [
    'PR Number',
    'Title / Description',
    'Supplier',
    'Description / Item(s)',
    'Contract Amount',
    'End User',
    'PO Date Received by Supplier',
    'Date of Acceptance',
    'Date to COA',
] as const;

export const th =
    'px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap text-gray-600 dark:text-gray-300';

/** The cells of one row, in SUPPLY_COLUMNS order. */
export function SupplyCells({ r }: { r: SupplyRow }) {
    const td = 'px-3 py-2.5 text-sm whitespace-nowrap';

    return (
        <>
            <td className={td}>
                <PrLink procID={r.procID} pr={r.pr_number} />
            </td>
            <td
                className="max-w-56 truncate px-3 py-2.5 text-sm font-medium"
                title={r.description ?? ''}
            >
                {r.description ?? <Dash />}
            </td>
            <td className="min-w-56 px-3 py-2.5 text-sm">
                {r.supplier ?? <Dash />}
            </td>
            <td
                className="max-w-52 truncate px-3 py-2.5 text-sm"
                title={r.items ?? ''}
            >
                {r.items || <Dash />}
            </td>
            <td className={cn(td, 'text-right font-medium')}>
                {r.contract_amount ?? <Dash />}
            </td>
            <td className={td}>{r.end_user ?? <Dash />}</td>
            <td className={td}>{r.date_po_receipt_by_supplier ?? <Dash />}</td>
            <td className={td}>{r.date_of_acceptance ?? <Dash />}</td>
            <td className={td}>{r.date_coa_stamped_received ?? <Dash />}</td>
        </>
    );
}

/** v1 supply/partials/expanded-table: a PO's PRs / items, 5/10/25/50 per page. */
export function SupplyRowsTable({ rows }: { rows: SupplyRow[] }) {
    const pager = usePager(rows);

    return (
        <div className="space-y-3">
            <TableFrame>
                <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-900">
                    <tr>
                        {SUPPLY_COLUMNS.map((h) => (
                            <th
                                key={h}
                                className={cn(
                                    th,
                                    h === 'Contract Amount' && 'text-right',
                                )}
                            >
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white dark:divide-neutral-700 dark:bg-neutral-800">
                    {pager.shown.length === 0 ? (
                        <tr>
                            <td
                                colSpan={SUPPLY_COLUMNS.length}
                                className="px-3 py-6 text-center text-sm text-gray-500"
                            >
                                No items found.
                            </td>
                        </tr>
                    ) : (
                        pager.shown.map((r, i) => (
                            <tr
                                key={`${r.procID}-${pager.offset + i}`}
                                className="hover:bg-gray-50 dark:hover:bg-neutral-700/50"
                            >
                                <SupplyCells r={r} />
                            </tr>
                        ))
                    )}
                </tbody>
            </TableFrame>
            <Pager pager={pager} />
        </div>
    );
}

export function TableFrame({ children }: { children: ReactNode }) {
    return (
        <div className="max-h-[55vh] overflow-auto rounded-lg border border-gray-200 dark:border-neutral-700">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-neutral-700">
                {children}
            </table>
        </div>
    );
}
