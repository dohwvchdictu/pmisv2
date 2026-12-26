<?php

namespace App\Actions\Procurements;

use App\Exceptions\DmasException;
use App\Models\BACApprovedPR;
use App\Models\Procurement;
use App\Services\Dmas\DmasClient;
use Illuminate\Http\UploadedFile;
use Throwable;

/**
 * Create / update a PR together with its approved PDF. A chosen PDF is uploaded to DMAS at the path
 * BAC Approved PR uses and saved as that PR's BAC Approved PR link (created if the PR has none), so
 * both modules always show the same file. Without a PDF nothing about the link changes.
 *
 * The PR is committed first and the upload runs after it, so a slow DMAS holds no database lock. A
 * DMAS failure therefore keeps the PR: the DMAS message is returned for the caller to show.
 */
final readonly class SaveProcurementWithDocument
{
    public function __construct(
        private CreateProcurement $create,
        private UpdateProcurement $update,
        private DmasClient $dmas,
    ) {}

    /**
     * @param  array<string, mixed>  $form  validated ProcurementRequest data
     * @return string|null why the PDF was not uploaded
     */
    public function create(array $form, ?UploadedFile $document): ?string
    {
        return $this->saveDocument($this->create->handle($form), $document);
    }

    /**
     * @param  array<string, mixed>  $form  validated ProcurementRequest data
     * @return string|null why the PDF was not uploaded
     */
    public function update(Procurement $procurement, array $form, ?UploadedFile $document): ?string
    {
        $this->update->handle($procurement, $form);

        return $this->saveDocument($procurement->refresh(), $document);
    }

    private function saveDocument(Procurement $procurement, ?UploadedFile $document): ?string
    {
        if (! $document instanceof UploadedFile) {
            return null;
        }

        // The PR is already saved: no error from here on may read as a failed save.
        try {
            $link = $this->dmas->upload($this->dmas->approvedPrPath((string) $procurement->pr_number), (string) $document->get());
            BACApprovedPR::query()->updateOrCreate(['procID' => $procurement->procID], ['filepath' => $link]);
        } catch (DmasException $e) {
            return $e->getMessage();
        } catch (Throwable $e) {
            report($e);

            return 'Something went wrong while attaching it.';
        }

        return null;
    }
}
