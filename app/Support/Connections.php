<?php

namespace App\Support;

use App\Services\Dmas\DmasClient;
use App\Services\Hris\HrisClient;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Date;
use Throwable;

/**
 * How the outside systems answered the calls PMIS already makes, for Administrator >
 * System Health. Only a time, a fixed action and a fixed error code are kept, never a
 * request, response or exception message, so no password or token can end up here.
 */
final class Connections
{
    public const string HRIS = 'hris';

    public const string DMAS = 'dmas';

    public const string SIGN_IN = 'sign-in';

    public const string REFRESH = 'session refresh';

    public const string DIRECTORY = 'employee directory';

    public const string UPLOAD = 'PDF upload';

    public const string MANUAL_CHECK = 'manual check';

    public const string SIGN_IN_REFUSED = 'sign_in_refused';

    public const string REFUSED = 'refused';

    public const string TIMEOUT = 'timeout';

    public const string UNREACHABLE = 'unreachable';

    public const string CERTIFICATE = 'certificate';

    public const string SERVER_ERROR = 'server_error';

    public const string RATE_LIMITED = 'rate_limited';

    public const string UNEXPECTED = 'unexpected';

    /** Seconds between two "Check now" of one system, for all admins together. */
    private const array CHECK_WAIT = [self::HRIS => 300, self::DMAS => 60];

    /** Failures that a server answering again puts right; a refused sign-in is not one. */
    private const array CLEARED_BY_CHECK = [self::TIMEOUT, self::UNREACHABLE, self::CERTIFICATE, self::SERVER_ERROR];

    /** A result older than this no longer says how the system is now. */
    private const int RECENT_HOURS = 24;

    public static function succeeded(string $system, string $action): void
    {
        self::record($system, [
            'last' => 'success',
            'success_at' => Date::now()->getTimestamp(),
            'success_action' => $action,
        ]);
    }

    public static function failed(string $system, string $action, string $code): void
    {
        self::record($system, [
            'last' => 'failure',
            'failure_at' => Date::now()->getTimestamp(),
            'failure_action' => $action,
            'failure_code' => $code,
        ]);
    }

    /**
     * The system answered but would not do this one operation (a locked file, a
     * missing permission): noted as the last error, without turning the status red.
     */
    public static function refused(string $system, string $action): void
    {
        $now = Date::now()->getTimestamp();

        self::record($system, [
            'last' => 'answer',
            'answer_at' => $now,
            'failure_at' => $now,
            'failure_action' => $action,
            'failure_code' => self::REFUSED,
        ]);
    }

    /**
     * Run one "Check now", unless the system has PMIS paused or it was just checked.
     *
     * @return array{ok: bool, message: string}
     */
    public static function check(string $system): array
    {
        $name = strtoupper($system);

        if ($system === self::HRIS && self::hrisPaused()) {
            return ['ok' => false, 'message' => 'HRIS has asked PMIS to slow down. Try again later.'];
        }

        if ($system === self::DMAS && ! self::dmasConfigured()) {
            return ['ok' => false, 'message' => 'DMAS is not set up on this server.'];
        }

        // add() writes only when nothing is there, so two admins cannot both check.
        $wait = self::CHECK_WAIT[$system];

        if (! Cache::add('connection.check.'.$system, Date::now()->getTimestamp() + $wait, $wait)) {
            return ['ok' => false, 'message' => "{$name} was just checked. Please wait before checking again."];
        }

        $code = $system === self::HRIS ? resolve(HrisClient::class)->ping() : resolve(DmasClient::class)->ping();

        if ($system === self::HRIS) {
            $code === null
                ? self::succeeded($system, self::MANUAL_CHECK)
                : self::failed($system, self::MANUAL_CHECK, $code);
        } else {
            // Kept apart from uploads: an answering server says nothing about the sign-in.
            self::record($system, ['check_at' => Date::now()->getTimestamp(), 'check_code' => $code]);
        }

        return [
            'ok' => $code === null,
            'message' => $code === null ? "{$name} answered." : self::explain($name, $code).'.',
        ];
    }

    /** The code for a call that got no answer. */
    public static function transportCode(Throwable $e): string
    {
        return match (true) {
            preg_match('/cURL error 28\b/', $e->getMessage()) === 1 => self::TIMEOUT,
            preg_match('/cURL error (35|51|58|60|77)\b/', $e->getMessage()) === 1 => self::CERTIFICATE,
            default => self::UNREACHABLE,
        };
    }

    /** The code for an HTTP status that means the call did not work. */
    public static function statusCode(int $status): string
    {
        return match (true) {
            $status === 429 => self::RATE_LIMITED,
            $status >= 500 => self::SERVER_ERROR,
            default => self::UNEXPECTED,
        };
    }

    /**
     * @return list<array<string, mixed>>
     */
    public static function all(): array
    {
        return [
            self::describe(self::HRIS, 'HRIS', 'Sign-in and employee directory', paused: self::hrisPaused()),
            self::describe(self::DMAS, 'DMAS', 'PDF uploads (approved PRs, PO, NTP)', configured: self::dmasConfigured()),
        ];
    }

    private static function hrisPaused(): bool
    {
        return Cache::has(HrisClient::COOLDOWN_KEY)
            || Cache::has(HrisClient::REFRESH_COOLDOWN_KEY)
            || Cache::has(HrisClient::CHECK_COOLDOWN_KEY);
    }

    private static function dmasConfigured(): bool
    {
        return filled(config('dmas.user')) && filled(config('dmas.password'));
    }

    /**
     * @return array<string, mixed>
     */
    private static function describe(string $system, string $name, string $purpose, bool $paused = false, bool $configured = true): array
    {
        $record = self::read($system);
        $last = $record['last'] ?? null;
        $at = $last === null ? null : ($record[$last.'_at'] ?? null);

        $status = match (true) {
            ! $configured => 'unset',
            $paused => 'paused',
            $at === null || ! self::recent($at) => 'idle',
            $last === 'failure' => 'problem',
            default => 'working',
        };

        // A reachability check newer than the last upload may change what it says.
        $checkedAt = $record['check_at'] ?? null;

        if ($configured && $checkedAt !== null && self::recent($checkedAt) && ($status === 'idle' || $checkedAt >= $at)) {
            // However old, a failure a check cannot test stays unproven until an upload works.
            $unproven = $last === 'failure' && ! in_array($record['failure_code'], self::CLEARED_BY_CHECK, true);

            $status = match (true) {
                $record['check_code'] !== null => 'problem',
                $unproven, $status === 'working' => $status,
                default => 'reachable',
            };
        }

        $retryAt = Cache::get('connection.check.'.$system);
        $retryIn = is_int($retryAt) ? max(0, $retryAt - Date::now()->getTimestamp()) : 0;

        return [
            'key' => $system,
            'name' => $name,
            'purpose' => $purpose,
            'status' => $status,
            'lastSuccess' => isset($record['success_at'])
                ? self::time($record['success_at']).' - '.$record['success_action']
                : null,
            'lastError' => isset($record['failure_at'])
                ? self::time($record['failure_at']).' - '.self::explain($name, $record['failure_code']).' ('.$record['failure_action'].')'
                : null,
            'lastCheck' => $checkedAt === null ? null : self::time($checkedAt).' - '.($record['check_code'] === null
                ? 'server answered (sign-in not tested)'
                : self::explain($name, $record['check_code'])),
            'retryIn' => $retryIn,
            'retryAt' => is_int($retryAt) ? $retryAt : 0,
        ];
    }

    private static function recent(int $at): bool
    {
        return Date::now()->getTimestamp() - $at <= self::RECENT_HOURS * 3600;
    }

    private static function explain(string $name, string $code): string
    {
        return match ($code) {
            self::TIMEOUT => "{$name} did not answer in time",
            self::UNREACHABLE => "PMIS could not reach {$name}",
            self::CERTIFICATE => "PMIS could not verify {$name}'s security certificate",
            self::SERVER_ERROR => "{$name} had an error on its side",
            self::RATE_LIMITED => "{$name} asked PMIS to slow down",
            self::SIGN_IN_REFUSED => "{$name} refused PMIS's service account sign-in",
            self::REFUSED => "{$name} refused an upload",
            default => "{$name} gave an answer PMIS did not understand",
        };
    }

    private static function time(int $at): string
    {
        return Date::createFromTimestamp($at, config('app.timezone'))->format('M j, Y g:i A');
    }

    /**
     * @return array<string, mixed>
     */
    private static function read(string $system): array
    {
        $record = Cache::get('connection.'.$system);

        return is_array($record) ? $record : [];
    }

    /**
     * Keeping the status must never break the call it describes (a sign-in, an upload).
     *
     * @param  array<string, mixed>  $values
     */
    private static function record(string $system, array $values): void
    {
        rescue(fn () => Cache::forever('connection.'.$system, [...self::read($system), ...$values]));
    }
}
