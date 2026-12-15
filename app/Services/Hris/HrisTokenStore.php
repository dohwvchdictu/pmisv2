<?php

namespace App\Services\Hris;

use App\Models\HrisToken;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Holds each HRIS user's refresh-token cookie (encrypted) in `hris_sessions`,
 * keyed by a random key kept in the Laravel session. A row, not the session
 * payload: the database session driver rewrites the whole payload per request,
 * so a slow request could overwrite a freshly rotated cookie. Refreshes run
 * under a row lock so two tabs never spend the same (rotating) token twice.
 */
class HrisTokenStore
{
    public const string MISSING = 'missing';

    public function __construct(private readonly HrisClient $hris) {}

    /** Store a new cookie and return the key to keep in the session. */
    public function put(int $userId, string $cookie): string
    {
        // Rows whose session ended without a logout: drop anything older than the cookie's 7-day life.
        HrisToken::query()->where('updated_at', '<', now()->subDays(8))->delete();

        $key = Str::random(40);

        HrisToken::query()->create([
            'token_key' => $key,
            'user_id' => $userId,
            'refresh_cookie' => Crypt::encryptString($cookie),
            'refreshed_at' => now(),
        ]);

        return $key;
    }

    public function has(string $key): bool
    {
        return HrisToken::query()->where('token_key', $key)->exists();
    }

    /** The decrypted cookie, or null when there is none. */
    public function cookie(string $key): ?string
    {
        $row = HrisToken::query()->where('token_key', $key)->first();

        return $row instanceof HrisToken ? $this->decrypt($row) : null;
    }

    public function forget(string $key): void
    {
        HrisToken::query()->where('token_key', $key)->delete();
    }

    /**
     * Refresh with HRIS unless another request already did within `$minMinutes`.
     * EXPIRED removes the row. A rotated cookie replaces the stored one.
     *
     * @return HrisRefreshResult|string MISSING when there is no row (e.g. a session from before token mode)
     */
    public function refresh(string $key, int $minMinutes): HrisRefreshResult|string
    {
        return DB::transaction(function () use ($key, $minMinutes): HrisRefreshResult|string {
            $row = HrisToken::query()->where('token_key', $key)->lockForUpdate()->first();

            if (! $row instanceof HrisToken) {
                return self::MISSING;
            }

            $cookie = $this->decrypt($row);

            if ($cookie === null) {
                $row->delete();

                return HrisRefreshResult::expired();
            }

            // A concurrent tab refreshed while we waited for the lock.
            if ($row->refreshed_at !== null && $row->refreshed_at->gt(now()->subMinutes(max(1, $minMinutes) - 1))) {
                return HrisRefreshResult::ok('', null, null);
            }

            $result = $this->hris->refresh($cookie);

            if ($result->status === HrisRefreshResult::EXPIRED) {
                $row->delete();
            } elseif ($result->status === HrisRefreshResult::OK) {
                $row->forceFill([
                    'refresh_cookie' => $result->cookie !== null ? Crypt::encryptString($result->cookie) : $row->refresh_cookie,
                    'refreshed_at' => now(),
                ])->save();
            }

            return $result;
        });
    }

    private function decrypt(HrisToken $row): ?string
    {
        try {
            return Crypt::decryptString($row->refresh_cookie);
        } catch (DecryptException) {
            return null;
        }
    }
}
