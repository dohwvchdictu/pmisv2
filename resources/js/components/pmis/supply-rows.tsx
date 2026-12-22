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

const Dash = () => <span className="text-muted-foreground">—</span>;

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
    'px-2.5 py-2 text-left text-xs font-semibold whitespace-nowrap text-muted-foreground';

/** The cells of one row, in SUPPLY_COLUMNS order. */
export function SupplyCells({
    r,
    onOpenPr,
}: {
    r: SupplyRow;
    onOpenPr?: (procID: string) => void;
}) {
    const td = 'px-2.5 py-2 text-[13px] whitespace-nowrap';

    return (
        <>
            <td className={td}>
                <PrLink procID={r.procID} pr={r.pr_number} onOpen={onOpenPr} />
            </td>
            <td className="max-w-sm min-w-64 px-2.5 py-2 text-[13px] font-medium">
                {r.description ? (
                    <p className="line-clamp-2" title={r.description}>
                        {r.description}
                    </p>
                ) : (
                    <Dash />
                )}
            </td>
            <td className="min-w-56 px-2.5 py-2 text-[13px]">
                {r.supplier ?? <Dash />}
            </td>
            <td className="max-w-xs min-w-48 px-2.5 py-2 text-[13px]">
                {r.items ? (
                    <p className="line-clamp-2" title={r.items}>
                        {r.items}
                    </p>
                ) : (
                    <Dash />
                )}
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
export function SupplyRowsTable({
    rows,
    onOpenPr,
}: {
    rows: SupplyRow[];
    onOpenPr?: (procID: string) => void;
}) {
    const pager = usePager(rows);

    return (
        <div className="space-y-3">
            <TableFrame>
                <thead className="sticky top-0 z-10 bg-muted">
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
                <tbody className="divide-y divide-border bg-card">
                    {pager.shown.length === 0 ? (
                        <tr>
                            <td
                                colSpan={SUPPLY_COLUMNS.length}
                                className="px-2.5 py-5 text-center text-[13px] text-muted-foreground"
                            >
                                No items found.
                            </td>
                        </tr>
                    ) : (
                        pager.shown.map((r, i) => (
                            <tr
                                key={`${r.procID}-${pager.offset + i}`}
                                className="hover:bg-muted/40"
                            >
                                <SupplyCells r={r} onOpenPr={onOpenPr} />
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
        <div className="max-h-[55vh] overflow-auto rounded-lg border">
            <table className="min-w-full divide-y divide-border">
                {children}
            </table>
        </div>
    );
}
