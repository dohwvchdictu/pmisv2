<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Sign-ins the login limiter turned away in the last day, for Administrator >
 * System. The limit is per email + IP, and behind Docker every user has the
 * same IP, so someone else's bad attempts can block a user for a minute.
 */
final class BlockedLogins
{
    private const string CACHE_KEY = 'auth.blocked_logins';

    private const int KEEP = 50;

    public static function record(string $email, string $throttleKey): void
    {
        // The key ThrottleRequests stores a named limiter's hits under.
        $id = hash('md5', 'login'.$throttleKey);

        $entries = self::entries();
        unset($entries[$id]);
        $entries = [$id => ['email' => $email, 'at' => Date::now()->getTimestamp()]] + $entries;

        Cache::put(self::CACHE_KEY, array_slice($entries, 0, self::KEEP, true), Date::now()->addDay());
    }

    /**
     * @return list<array{id: string, email: string, at: string}> newest first
     */
    public static function all(): array
    {
        $rows = [];
        foreach (self::entries() as $id => $entry) {
            $rows[] = [
                'id' => (string) $id,
                'email' => $entry['email'],
                'at' => Date::createFromTimestamp($entry['at'], config('app.timezone'))->format('M j, Y g:i A'),
            ];
        }

        return $rows;
    }

    public static function unlock(string $id): void
    {
        RateLimiter::clear($id);

        $entries = self::entries();
        unset($entries[$id]);
        Cache::put(self::CACHE_KEY, $entries, Date::now()->addDay());
    }

    /**
     * @return array<string, array{email: string, at: int}>
     */
    private static function entries(): array
    {
        /** @var array<string, array{email: string, at: int}>|null $entries */
        $entries = Cache::get(self::CACHE_KEY);

        return is_array($entries) ? $entries : [];
    }
}
