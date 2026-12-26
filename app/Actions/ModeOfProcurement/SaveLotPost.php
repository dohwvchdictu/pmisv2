<?php

namespace App\Actions\ModeOfProcurement;

use App\Actions\Pmu\CorrectNoaNumber;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Support\Mop\SaveFailure;
use Illuminate\Support\Facades\DB;

/**
 * v1 ModeOfProcurementPerLotPage::savePost(): the PR's award details
 * (post_procurements, one row per PR), then its stage.
 */
final readonly class SaveLotPost
{
    public function __construct(private UpdateLotStage $stages, private CorrectNoaNumber $correct) {}

    /**
     * @param  array<string, mixed>  $data  validated post fields
     * @param  list<array<string, mixed>>  $rows  the PR's saved modes
     * @return array{title: string, text: string, icon: string}
     */
    public function handle(Procurement $procurement, array $data, array $rows): array
    {
        $procID = (string) $procurement->procID;
        $amount = $data['awarded_amount'] ?? null;

        $post = SaveFailure::guard(
            fn (): PostProcurement => DB::transaction(function () use ($procID, $data, $amount): PostProcurement {
                $this->correct->handle([$procID => $data['notice_of_award_number'] ?? null]);

                return PostProcurement::query()->updateOrCreate(['ref_id' => $procID], [
                    'ref_id' => $procID,
                    'resolution_award_number' => $data['resolution_award_number'] ?? null,
                    'resolution_award_date' => $data['resolution_award_date'] ?? null,
                    'notice_of_award_number' => $data['notice_of_award_number'] ?? null,
                    'notice_of_award' => $data['notice_of_award'] ?? null,
                    // v1 cleanAmount(): the money mask's commas removed.
                    'awarded_amount' => is_string($amount) && trim($amount) !== '' ? (float) str_replace(',', '', $amount) : null,
                    'philgeps_notice_of_award_no' => $data['philgeps_notice_of_award_no'] ?? null,
                    'philgeps_posting_of_award' => $data['philgeps_posting_of_award'] ?? null,
                    'supplier_id' => $data['supplier_id'] ?? null,
                    'date_receipt_of_supplier_noa' => $data['date_receipt_of_supplier_noa'] ?? null,
                ]);
            }),
            SaveFailure::SAVE,
            'Failed to save post-procurement data. Please try again.',
            'Post-Procurement save failed',
            ['procID' => $procID],
        );

        $this->stages->afterPost($procID, $rows, $post->getAttributes());

        return match (true) {
            $post->wasRecentlyCreated => ['title' => 'Post-Procurement Added!', 'text' => 'The procurement award details have been saved.', 'icon' => 'success'],
            $post->wasChanged() => ['title' => 'Post-Procurement Updated!', 'text' => 'The procurement award details have been updated.', 'icon' => 'success'],
            default => ['title' => 'No Changes', 'text' => 'Post-procurement details remain unchanged.', 'icon' => 'info'],
        };
    }
}
