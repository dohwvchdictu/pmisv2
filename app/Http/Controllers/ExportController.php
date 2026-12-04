<?php

namespace App\Http\Controllers;

use App\Models\Export;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExportController extends Controller
{
    /**
     * The signed-in user's recent exports (the page polls while any is pending).
     */
    public function index(Request $request): Response
    {
        $exports = Export::query()
            ->where('user_id', $request->user()?->id)
            ->latest('id')
            ->limit(50)
            ->get()
            ->map(fn (Export $export): array => [
                'id' => $export->id,
                'type' => $export->type,
                'file_name' => $export->file_name,
                'status' => $export->status,
                'row_count' => $export->row_count,
                'error' => $export->status === Export::FAILED ? __('The export failed. Please try again.') : null,
                'created_at' => $export->created_at?->diffForHumans(),
                'finished_at' => $export->finished_at?->diffForHumans(),
            ]);

        return Inertia::render('exports/index', [
            'exports' => $exports,
            'keepDays' => Export::KEEP_DAYS,
        ]);
    }

    public function download(Request $request, Export $export): StreamedResponse
    {
        abort_unless($export->user_id === $request->user()?->id, 403);
        abort_unless(
            $export->status === Export::COMPLETED
                && $export->file_path
                && Storage::disk($export->disk)->exists($export->file_path),
            404,
        );

        return Storage::disk($export->disk)->download((string) $export->file_path, $export->file_name);
    }
}
