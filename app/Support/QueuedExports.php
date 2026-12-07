<?php

namespace App\Support;

use App\Jobs\MarkExportCompleted;
use App\Jobs\StoreExport;
use App\Models\Export;
use App\Models\User;
use Closure;
use Illuminate\Support\Str;
use Maatwebsite\Excel\Concerns\Export as ExcelExport;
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
        $export = self::record($user, $type, $baseName, $query, $rowCount);

        Excel::queue($makeExport($export->id), (string) $export->file_path, self::DISK)
            ->chain([new MarkExportCompleted($export->id)]);

        return $export;
    }

    /**
     * Like start(), for an export built in one piece (its totals or layout
     * need every row first): one background job writes the whole file.
     *
     * @param  array<string, mixed>  $query
     */
    public static function startWhole(
        User $user,
        string $type,
        string $baseName,
        array $query,
        ?int $rowCount,
        ExcelExport $export,
    ): Export {
        $record = self::record($user, $type, $baseName, $query, $rowCount);

        dispatch(new StoreExport($record->id, $export, (string) $record->file_path, self::DISK));

        return $record;
    }

    /**
     * @param  array<string, mixed>  $query
     */
    private static function record(User $user, string $type, string $baseName, array $query, ?int $rowCount): Export
    {
        return Export::query()->create([
            'user_id' => $user->id,
            'type' => $type,
            'query' => $query,
            'status' => Export::QUEUED,
            'row_count' => $rowCount,
            'disk' => self::DISK,
            'file_path' => sprintf('exports/%d/%s.xlsx', $user->id, Str::uuid()),
            'file_name' => sprintf('%s-%s.xlsx', $baseName, now()->format('Ymd-His')),
        ]);
    }
}
