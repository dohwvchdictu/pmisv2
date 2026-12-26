<?php

namespace App\Support;

use App\Jobs\MarkExportCompleted;
use App\Jobs\StoreExport;
use App\Models\Export;
use App\Models\User;
use Closure;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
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

    /** Exports one user may have queued or processing at once. */
    public const int MAX_WAITING = 2;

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
     * One worker builds everyone's exports, so each user may have only a few
     * waiting. Ones older than an hour are taken as stuck and not counted.
     *
     * @throws ValidationException
     */
    private static function limit(User $user): void
    {
        $waiting = Export::query()->where('user_id', $user->id)
            ->whereIn('status', [Export::QUEUED, Export::PROCESSING])
            ->where('created_at', '>', now()->subHour())
            ->count();

        if ($waiting >= self::MAX_WAITING) {
            $message = 'You already have '.$waiting.' exports in progress. Please wait for one to finish.';
            Alert::warning('Export not started', $message);

            throw ValidationException::withMessages(['export' => $message]);
        }
    }

    /**
     * @param  array<string, mixed>  $query
     */
    private static function record(User $user, string $type, string $baseName, array $query, ?int $rowCount): Export
    {
        self::limit($user);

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
