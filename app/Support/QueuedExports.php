<?php

namespace App\Support;

use App\Jobs\MarkExportCompleted;
use App\Models\Export;
use App\Models\User;
use Closure;
use Illuminate\Support\Str;
use Maatwebsite\Excel\Concerns\FromQuery;
use Maatwebsite\Excel\Facades\Excel;

/**
 * Starts a queued Excel export and records it in `exports`, so the
 * request returns at once and the user downloads the file when ready.
 */
class QueuedExports
{
    public const string DISK = 'local';

    /**
     * @param  array<string, mixed>  $query  The table query string the export repeats.
     * @param  Closure(int): FromQuery  $makeExport  Builds the export for the new exports.id.
     */
    public static function start(
        User $user,
        string $type,
        string $baseName,
        array $query,
        int $rowCount,
        Closure $makeExport,
    ): Export {
        $export = Export::query()->create([
            'user_id' => $user->id,
            'type' => $type,
            'query' => $query,
            'status' => Export::QUEUED,
            'row_count' => $rowCount,
            'disk' => self::DISK,
            'file_path' => sprintf('exports/%d/%s.xlsx', $user->id, Str::uuid()),
            'file_name' => sprintf('%s-%s.xlsx', $baseName, now()->format('Ymd-His')),
        ]);

        Excel::queue($makeExport($export->id), (string) $export->file_path, self::DISK)
            ->chain([new MarkExportCompleted($export->id)]);

        return $export;
    }
}
