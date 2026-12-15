<?php

namespace App\Actions\ModeOfProcurement;

use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Support\Mop\BulkLotData;
use App\Support\Mop\MopRules;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * v1 ModeOfProcurementBulkEditPerLotPage::forwardToPmu(): Forward to PMU
 * (stage 7) for the selected PRs. A PR whose award details lack the
 * resolution, NOA, amount or supplier is skipped; the others are forwarded
 * (or, when already at stage 7, only their date is updated), as
 * ForwardLotToPmu does for one PR.
 */
final readonly class ForwardLotsToPmu
{
    public function __construct(private ForwardLotToPmu $forward) {}

    /**
     * @param  list<string>  $procIDs
     * @return array{title: string, text: string, icon: string}
     */
    public function handle(array $procIDs, CarbonInterface $at): array
    {
        $forwarded = 0;
        $updated = 0;
        $skipped = 0;

        DB::transaction(function () use ($procIDs, $at, &$forwarded, &$updated, &$skipped): void {
            $ids = array_column(BulkLotData::groups($procIDs), 'procID');
            $posts = PostProcurement::query()->whereIn('ref_id', $ids)->get()->keyBy('ref_id');

            foreach (Procurement::query()->whereIn('procID', $ids)->orderBy('pr_number')->get() as $procurement) {
                $post = $posts->get((string) $procurement->procID);

                if (! $post instanceof PostProcurement || ! $this->complete($post)) {
                    $skipped++;

                    continue;
                }

                $this->forward->handle($procurement, $at)['updated'] ? $updated++ : $forwarded++;
            }
        });

        $message = match (true) {
            $forwarded > 0 && $updated > 0 => "{$forwarded} PR(s) forwarded and {$updated} PR(s) date updated.",
            $forwarded > 0 => "{$forwarded} PR(s) successfully forwarded to PMU.",
            $updated > 0 => "Date updated for {$updated} PR(s).",
            default => '',
        };
        if ($skipped > 0) {
            $message .= " {$skipped} PR(s) skipped (incomplete post-procurement data).";
        }

        return $forwarded + $updated > 0
            ? ['title' => 'Forwarded to PMU!', 'text' => $message, 'icon' => 'success']
            : ['title' => 'No Items Forwarded', 'text' => $message !== '' ? $message : 'All selected items were skipped due to incomplete post-procurement data.', 'icon' => 'warning'];
    }

    /** The six award fields v1 requires to forward (the NOA receipt date is not one). */
    private function complete(PostProcurement $post): bool
    {
        return array_all(
            ['resolution_award_number', 'resolution_award_date', 'notice_of_award_number', 'notice_of_award', 'awarded_amount', 'supplier_id'],
            fn (string $field): bool => MopRules::hasValue($post->getAttribute($field)),
        );
    }
}
