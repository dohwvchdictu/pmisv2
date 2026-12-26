<?php

namespace App\Actions\Pmu;

use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\Supply;
use App\Models\SupplyPo;
use App\Models\User;
use Illuminate\Contracts\Database\Query\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * The PO / Contract No. is what ties a PMU PO to its Supply record, so once
 * forwarded to Supply it is locked (v2; v1 let it change and the record left
 * the Supply lists). A super admin may correct it, and Supply follows:
 *
 *   no other PO uses the old number, the new one is unused   supplies is renamed
 *   otherwise          the rows' supply_po move to the new number's supplies
 *                      (created from the old one); refused if that one has
 *                      data of its own
 *
 * Call it inside the transaction, before pmu_po is written.
 */
final class CorrectPoNumber
{
    /**
     * @param  list<string>  $rowKeys  the rows being saved
     * @param  mixed  $number  the PO / Contract No. about to be saved on them
     *
     * @throws ValidationException
     */
    public function handle(Pmu $pmu, array $rowKeys, mixed $number): void
    {
        $new = trim(is_scalar($number) ? (string) $number : '');

        foreach ($this->check($pmu, $rowKeys, $number)->groupBy('po_contract_number') as $old => $rows) {
            $this->move((string) $old, $new, array_values($rows->all()));
        }
    }

    /**
     * The forwarded rows whose number would change; throws if this user may
     * not. Call it before anything that cannot be undone (a DMAS upload).
     *
     * @param  list<string>  $rowKeys
     * @return Collection<int, PmuPo>
     *
     * @throws ValidationException
     */
    public function check(Pmu $pmu, array $rowKeys, mixed $number): Collection
    {
        $new = trim(is_scalar($number) ? (string) $number : '');

        $changed = PmuPo::query()->where('pmu_id', $pmu->getKey())->whereIn('ref_id', $rowKeys)->get()
            ->filter(function (PmuPo $po) use ($new): bool {
                $old = trim((string) $po->po_contract_number);

                return $old !== '' && $old !== $new
                    && ($po->forwarded_to_supply_at !== null || $po->manual_status === 'forwarded_to_supply');
            });

        if ($changed->isEmpty()) {
            return $changed;
        }

        $user = Auth::user();
        if (! $user instanceof User || ! $user->isSuperAdmin()) {
            $this->refuse('The PO / Contract Number is locked because it was forwarded to Supply. Ask a super admin to correct it.');
        }
        if ($new === '') {
            $this->refuse('The PO / Contract Number cannot be cleared after forwarding to Supply.');
        }
        $this->refuseMixedReceipts($changed);
        foreach ($changed->groupBy('po_contract_number') as $old => $rows) {
            $from = Supply::query()->where('po_contract_number', (string) $old)->first();
            $target = Supply::query()->where('po_contract_number', $new)->first();
            $this->refuseMerge($from, $target, $new, array_values($rows->map(fn (PmuPo $po): mixed => $po->getKey())->all()));
        }

        return $changed;
    }

    /**
     * Rows of different numbers moved onto one would all share a receipt that
     * only some of them had.
     *
     * @param  Collection<int, PmuPo>  $changed
     *
     * @throws ValidationException
     */
    private function refuseMixedReceipts(Collection $changed): void
    {
        $numbers = $changed->map(fn (PmuPo $po): string => (string) $po->po_contract_number)->all();
        // The database ignores letter case, so these are one Supply record.
        if (count(array_unique(array_map(fn (string $n): string => mb_strtolower(trim($n)), $numbers))) < 2) {
            return;
        }

        $received = Supply::query()->whereIn('po_contract_number', $numbers)
            ->where(fn (Builder $q) => $q->whereNotNull('date_received')->orWhere('remarks', '!=', ''))
            ->exists();
        if ($received) {
            $this->refuse('The selected items have different PO / Contract Numbers and one already has a Supply receipt. Correct them one at a time.');
        }
    }

    /**
     * @param  list<PmuPo>  $rows
     */
    private function move(string $old, string $new, array $rows): void
    {
        $ids = array_map(fn (PmuPo $po): mixed => $po->getKey(), $rows);
        $refs = array_map(fn (PmuPo $po): string => (string) $po->ref_id, $rows);

        $shared = PmuPo::query()->where('po_contract_number', $old)->whereKeyNot($ids)->exists();
        $from = Supply::query()->where('po_contract_number', $old)->first();
        $target = Supply::query()->where('po_contract_number', $new)->first();

        // Only the letter case differs: the database sees the same number.
        if ($from instanceof Supply && $target instanceof Supply && $target->is($from)) {
            $from->update(['po_contract_number' => $new]);

            return;
        }
        $used = $this->refuseMerge($from, $target, $new, $ids);

        if ($from instanceof Supply && ! $target instanceof Supply && ! $shared) {
            $from->update(['po_contract_number' => $new]);

            return;
        }

        $carried = [
            'date_forwarded' => $from instanceof Supply ? $from->date_forwarded : ($rows[0] ?? null)?->forwarded_to_supply_at,
            'date_received' => $from?->date_received,
            'remarks' => $from?->getAttribute('remarks'),
        ];
        if (! $target instanceof Supply) {
            $target = Supply::query()->create(['po_contract_number' => $new, ...$carried]);
        } elseif (! $used) {
            $target->update($carried);
        }

        if ($from instanceof Supply) {
            SupplyPo::query()->where('supply_id', $from->getKey())->whereIn('ref_id', $refs)
                ->update(['supply_id' => $target->getKey()]);

            // The receipt moved with the rows; an emptied record can be corrected back to.
            if (! $shared && ! $from->supplyPos()->exists()) {
                $from->update(['date_received' => null, 'remarks' => null]);
            }
        }
    }

    /**
     * Refuses a move that would merge two records' data.
     *
     * @param  list<mixed>  $ids  the pmu_po rows being moved
     * @return bool whether other rows already carry the new number
     *
     * @throws ValidationException
     */
    private function refuseMerge(?Supply $from, ?Supply $target, string $new, array $ids): bool
    {
        $used = PmuPo::query()->where('po_contract_number', $new)->whereKeyNot($ids)->exists();
        // Only the letter case differs: nothing moves.
        if ($from instanceof Supply && $target instanceof Supply && $target->is($from)) {
            return $used;
        }

        if ($target instanceof Supply && ($target->date_received !== null || filled($target->getAttribute('remarks')) || $target->supplyPos()->exists())) {
            $this->refuse("The PO / Contract Number {$new} already has its own Supply data, so the records cannot be merged automatically.");
        }

        // Other rows already carrying the new number must not take over this one's receipt.
        if ($used && $from instanceof Supply && ($from->date_received !== null || filled($from->getAttribute('remarks')))) {
            $this->refuse("The PO / Contract Number {$new} is used by other records, so the Supply receipt cannot be moved to it automatically.");
        }

        return $used;
    }

    private function refuse(string $message): never
    {
        throw ValidationException::withMessages(['po_contract_number' => $message]);
    }
}
