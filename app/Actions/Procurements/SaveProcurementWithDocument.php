<?php

namespace App\Actions\Procurements;

use App\Models\BACApprovedPR;
use App\Models\Procurement;
use App\Services\Dmas\DmasClient;
use App\Services\Dmas\UploadsToDmas;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * Create / update a PR together with its approved PDF. A chosen PDF is uploaded to DMAS at the path
 * BAC Approved PR uses and saved as that PR's BAC Approved PR link (created if the PR has none), so
 * both modules always show the same file. Without a PDF nothing about the link changes. It is one
 * transaction: a DMAS failure rolls the PR change back.
 */
final readonly class SaveProcurementWithDocument
{
    use UploadsToDmas;

    public function __construct(
        private CreateProcurement $create,
        private UpdateProcurement $update,
        private DmasClient $dmas,
    ) {}

    /**
     * @param  array<string, mixed>  $form  validated ProcurementRequest data
     */
    public function create(array $form, ?UploadedFile $document): Procurement
    {
        return DB::transaction(function () use ($form, $document): Procurement {
            $procurement = $this->create->handle($form);
            $this->saveDocument($procurement, $document);

            return $procurement;
        });
    }

    /**
     * @param  array<string, mixed>  $form  validated ProcurementRequest data
     */
    public function update(Procurement $procurement, array $form, ?UploadedFile $document): void
    {
        DB::transaction(function () use ($procurement, $form, $document): void {
            $this->update->handle($procurement, $form);
            $this->saveDocument($procurement->refresh(), $document);
        });
    }

    private function saveDocument(Procurement $procurement, ?UploadedFile $document): void
    {
        if (! $document instanceof UploadedFile) {
            return;
        }

        $link = $this->uploadToDmas(
            $this->dmas,
            $document,
            'document',
            fn (): string => $this->dmas->approvedPrPath((string) $procurement->pr_number),
        );

        BACApprovedPR::query()->updateOrCreate(['procID' => $procurement->procID], ['filepath' => $link]);
    }
}
