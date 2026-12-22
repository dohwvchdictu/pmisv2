<?php

namespace App\Support\Mop;

use App\Models\BidSchedule;
use App\Models\MopItem;
use App\Models\MopLot;
use App\Models\Procurement;
use App\Support\Reports\Pmr;
use Illuminate\Support\Collection;

/**
 * The bid schedule of each PR's (Per Lot) and item's (Per Item) current
 * mode: what the Mode of Procurement and Procurement lists show as the IB
 * number.
 */
final class CurrentBids
{
    /**
     * The first bid schedule of each PR's and item's current mode, keyed
     * "ref_mopUid". Needs mopLots loaded; items count only when pr_items
     * (with mopItems) are loaded too.
     *
     * @param  list<Procurement>  $procurements
     * @return Collection<string, BidSchedule>
     */
    public static function for(array $procurements): Collection
    {
        $refs = [];
        $uids = [];
        foreach ($procurements as $p) {
            $mop = $p->procurement_type === 'perLot' && $p->relationLoaded('mopLots') ? Pmr::latest($p->mopLots) : null;
            if ($mop instanceof MopLot) {
                $refs[] = (string) $p->procID;
                $uids[] = (string) $mop->uid;
            }
            foreach ($p->procurement_type === 'perItem' && $p->relationLoaded('pr_items') ? $p->pr_items : [] as $item) {
                $itemMop = $item->relationLoaded('mopItems') ? Pmr::latest($item->mopItems) : null;
                if ($itemMop instanceof MopItem) {
                    $refs[] = (string) $item->prItemID;
                    $uids[] = (string) $itemMop->uid;
                }
            }
        }

        if ($refs === []) {
            return new Collection;
        }

        // Newest first, so keyBy() (last one wins) keeps the first of each.
        return BidSchedule::query()->whereIn('ref_id', $refs)->whereIn('mop_uid', $uids)->orderByDesc('id')->get()
            ->keyBy(fn (BidSchedule $b): string => $b->ref_id.'_'.$b->mop_uid);
    }

    /**
     * The bid schedule of $ref's current mode, if it has one.
     *
     * @param  Collection<string, BidSchedule>  $bids
     */
    public static function of(string $ref, MopLot|MopItem|null $mop, Collection $bids): ?BidSchedule
    {
        return $mop === null ? null : $bids->get($ref.'_'.$mop->uid);
    }
}
