<?php

namespace App\Http\Controllers;

use App\Models\Export;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

class ExportStatusController extends Controller
{
    /**
     * An export's progress, for a report page that waits for its own file
     * (it downloads it as soon as the status is "completed").
     */
    public function __invoke(Export $export, #[CurrentUser] User $user): JsonResponse
    {
        abort_unless($export->user_id === $user->id, 403);

        return response()->json([
            'status' => $export->status,
            'rows' => $export->row_count,
            'download' => $export->status === Export::COMPLETED ? route('exports.download', $export) : null,
        ]);
    }
}
