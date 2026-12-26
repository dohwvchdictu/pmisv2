<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;

/**
 * What Administrator > System Health shows about the background parts. A page inside
 * PMIS cannot alert anyone, and cannot load while the site is down: an outside
 * monitor on /up does that.
 */
final class SystemStatus
{
    public const string SCHEDULER_HEARTBEAT = 'heartbeat.scheduler';

    public const string QUEUE_HEARTBEAT = 'heartbeat.queue';

    /** A heartbeat is written every minute. */
    private const int STALE_MINUTES = 5;

    private const int FAILED_SHOWN = 10;

    public static function beat(string $key): void
    {
        Cache::forever($key, Date::now()->getTimestamp());
    }

    /**
     * @return list<array{name: string, ok: bool, detail: string}>
     */
    public static function services(): array
    {
        $free = disk_free_space(storage_path());

        return [
            self::heartbeat('Queue worker (exports)', self::QUEUE_HEARTBEAT),
            self::heartbeat('Scheduler (clean-up)', self::SCHEDULER_HEARTBEAT),
            [
                'name' => 'Free disk space',
                'ok' => $free === false || $free > 5 * 1024 ** 3,
                'detail' => $free === false ? 'Unknown' : number_format($free / 1024 ** 3, 1).' GB',
            ],
        ];
    }

    /**
     * @return array{total: int, latest: list<array{job: string, at: string, error: string}>}
     */
    public static function failedJobs(): array
    {
        $latest = DB::table('failed_jobs')->orderByDesc('id')->limit(self::FAILED_SHOWN)->get()
            ->map(function (\stdClass $job): array {
                $payload = json_decode((string) $job->payload, true);
                $name = is_array($payload) && is_string($payload['displayName'] ?? null) ? $payload['displayName'] : 'Unknown';

                return [
                    'job' => class_basename($name),
                    'at' => Date::parse((string) $job->failed_at)->format('M j, Y g:i A'),
                    // The first line only: the rest is the stack trace.
                    'error' => mb_substr(strtok((string) $job->exception, "\n") ?: '', 0, 300),
                ];
            });

        return ['total' => DB::table('failed_jobs')->count(), 'latest' => array_values($latest->all())];
    }

    /**
     * @return array{name: string, ok: bool, detail: string}
     */
    private static function heartbeat(string $name, string $key): array
    {
        $at = Cache::get($key);
        if (! is_int($at)) {
            return ['name' => $name, 'ok' => false, 'detail' => 'Not seen yet'];
        }

        return [
            'name' => $name,
            'ok' => Date::now()->getTimestamp() - $at <= self::STALE_MINUTES * 60,
            'detail' => 'Last seen '.Date::createFromTimestamp($at, config('app.timezone'))->format('M j, Y g:i A'),
        ];
    }
}
