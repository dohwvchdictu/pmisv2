<?php

namespace App\Actions\Pmu;

use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\PrItemPrstage;
use App\Models\PrLotPrstage;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * The Notice of Award Number is what ties a PR / item to its PMU record, so
 * once forwarded to PMU it is locked (v2; v1 let it change and the PR left
 * the PMU list). A super admin may correct it, and the PMU record follows:
 *
 *   nothing else uses the old number, the new one is unused   pmus is renamed
 *   otherwise          the rows move to the new number's pmus (created from
 *                      the old one); refused if that one has data of its own
 *
 * Call it inside the transaction, before post_procurements is written.
 */
final class CorrectNoaNumber
{
    private const int FORWARDED_TO_PMU = 7;

    /**
     * The refs whose number the signed-in user may not change, for the pages
     * to show the field as read-only.
     *
     * @param  list<string>  $refs
     * @return list<string>
     */
    public static function lockedFor(array $refs): array
    {
        $user = Auth::user();
        if ($refs === [] || ($user instanceof User && $user->isSuperAdmin())) {
            return [];
        }

        return array_values(PostProcurement::query()->whereIn('ref_id', $refs)->get()
            ->filter(fn (PostProcurement $post): bool => trim((string) $post->notice_of_award_number) !== ''
                && self::forwarded((string) $post->ref_id)
                && Pmu::query()->where('notice_of_award_number', $post->notice_of_award_number)->exists())
            ->map(fn (PostProcurement $post): string => (string) $post->ref_id)
            ->all());
    }

    /**
     * @param  array<string, mixed>  $numbers  ref_id (procID or prItemID) => the number about to be saved
     *
     * @throws ValidationException
     */
    public function handle(array $numbers): void
    {
        $posts = PostProcurement::query()->whereIn('ref_id', array_keys($numbers))->get();

        /** @var array<array-key, array<array-key, list<string>>> $changes a numeric number becomes an int key */
        $changes = [];
        foreach ($posts as $post) {
            $ref = (string) $post->ref_id;
            $old = trim((string) $post->notice_of_award_number);
            $new = trim(is_scalar($numbers[$ref] ?? null) ? (string) $numbers[$ref] : '');

            if ($old === '' || $old === $new || ! self::forwarded($ref)) {
                continue;
            }
            $pmu = Pmu::query()->where('notice_of_award_number', $post->notice_of_award_number)->first();
            if (! $pmu instanceof Pmu) {
                continue;
            }

            $user = Auth::user();
            if (! $user instanceof User || ! $user->isSuperAdmin()) {
                $this->refuse("The Notice of Award Number {$old} is locked because it was forwarded to PMU. Ask a super admin to correct it.");
            }
            if ($new === '') {
                $this->refuse("The Notice of Award Number {$old} cannot be cleared after forwarding to PMU.");
            }

            $changes[$pmu->getKey()][$new][] = $ref;
        }

        $this->refuseMixedReceipts($changes);

        foreach ($changes as $pmuId => $byNumber) {
            foreach ($byNumber as $new => $refs) {
                $this->move(Pmu::query()->findOrFail($pmuId), (string) $new, $refs);
            }
        }
    }

    /**
     * PRs of different numbers moved onto one would all share a receipt that
     * only some of them had.
     *
     * @param  array<array-key, array<array-key, list<string>>>  $changes  pmus id => new number => refs
     *
     * @throws ValidationException
     */
    private function refuseMixedReceipts(array $changes): void
    {
        $sources = [];
        foreach ($changes as $pmuId => $byNumber) {
            foreach (array_keys($byNumber) as $new) {
                $sources[mb_strtolower((string) $new)][] = $pmuId;
            }
        }

        foreach ($sources as $pmuIds) {
            if (count($pmuIds) > 1 && Pmu::query()->whereKey($pmuIds)->whereNotNull('date_received')->exists()) {
                $this->refuse('These records have different Notice of Award Numbers and one is already received in PMU. Correct them one at a time.');
            }
        }
    }

    /**
     * @param  list<string>  $refs
     */
    private function move(Pmu $old, string $new, array $refs): void
    {
        $shared = PostProcurement::query()->where('notice_of_award_number', $old->notice_of_award_number)
            ->whereNotIn('ref_id', $refs)->exists();
        $target = Pmu::withTrashed()->where('notice_of_award_number', $new)->first();

        // Only the letter case differs: the database sees the same number.
        if ($target instanceof Pmu && $target->is($old)) {
            if (! $shared) {
                $old->update(['notice_of_award_number' => $new]);
            }

            return;
        }

        if ($target instanceof Pmu && ($target->trashed() || $target->date_received !== null || filled($target->getAttribute('received_remarks')) || $target->pmuPos()->exists())) {
            $this->refuse("The Notice of Award Number {$new} already has its own PMU data, so the records cannot be merged automatically.");
        }

        // Other PRs already carrying the new number must not take over this one's receipt.
        $used = PostProcurement::query()->where('notice_of_award_number', $new)->exists();
        if ($used && $old->date_received !== null) {
            $this->refuse("The Notice of Award Number {$new} is used by other records that are not marked received, so these cannot be moved to it automatically.");
        }

        if (! $target instanceof Pmu && ! $shared) {
            $old->update(['notice_of_award_number' => $new]);

            return;
        }

        $carried = [
            'date_forwarded' => $old->date_forwarded,
            'date_received' => $old->date_received,
            'received_remarks' => $old->getAttribute('received_remarks'),
        ];
        if (! $target instanceof Pmu) {
            $target = Pmu::query()->create(['notice_of_award_number' => $new, ...$carried]);
        } elseif (! $used) {
            $target->update($carried);
        }

        PmuPo::query()->where('pmu_id', $old->getKey())->whereIn('ref_id', $refs)->get()
            ->each(fn (PmuPo $po) => $po->update(['pmu_id' => $target->getKey()]));

        // The receipt moved with the rows; an emptied record can be corrected back to.
        if (! $shared) {
            $old->update(['date_received' => null, 'received_remarks' => null]);
        }
    }

    private static function forwarded(string $ref): bool
    {
        return PrLotPrstage::query()->where('procID', $ref)->where('pr_stage_id', self::FORWARDED_TO_PMU)->exists()
            || PrItemPrstage::query()->where('prItemID', $ref)->where('pr_stage_id', self::FORWARDED_TO_PMU)->exists();
    }

    private function refuse(string $message): never
    {
        throw ValidationException::withMessages(['noa_locked' => $message]);
    }
}
