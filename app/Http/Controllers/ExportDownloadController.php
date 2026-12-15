<?php

namespace App\Http\Controllers;

use App\Models\Export;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExportDownloadController extends Controller
{
    /**
     * Stream a finished export file to the user who requested it.
     */
    public function __invoke(Export $export, #[CurrentUser] User $user): StreamedResponse
    {
        abort_unless($export->user_id === $user->id, 403);
        abort_unless(
            $export->status === Export::COMPLETED
                && $export->file_path
                && Storage::disk($export->disk)->exists($export->file_path),
            404,
        );

        return Storage::disk($export->disk)->download((string) $export->file_path, $export->file_name);
    }
}
