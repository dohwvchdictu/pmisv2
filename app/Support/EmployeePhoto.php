<?php

namespace App\Support;

use App\Services\Hris\HrisClient;
use Illuminate\Support\Facades\Storage;

/**
 * Employee photos from HRIS, cached on the private `local` disk.
 *
 * The HRIS token (about 5 minutes) is used only at sign-in, so the photo is
 * copied then and served from disk afterwards (see EmployeePhotoController).
 * Files are keyed by employee id, so photos never collide.
 */
class EmployeePhoto
{
    public const string DISK = 'local';

    /** Anything smaller is an error page, not an image. */
    private const int MIN_BYTES = 100;

    public static function path(int|string $hrisId): string
    {
        return 'employee-photos/'.preg_replace('/[^A-Za-z0-9_-]/', '', (string) $hrisId).'.img';
    }

    public static function exists(int|string|null $hrisId): bool
    {
        return $hrisId !== null && Storage::disk(self::DISK)->exists(self::path($hrisId));
    }

    /**
     * Fetch and store the photo after the response is sent, so a slow image
     * endpoint never delays sign-in. Refreshed on every login.
     *
     * @param  array<string, mixed>  $employee
     */
    public static function cacheAfterResponse(array $employee, string $token): void
    {
        $hrisId = $employee['id'] ?? null;
        $photoUrl = $employee['photoUrl'] ?? null;

        if ((! is_int($hrisId) && ! is_string($hrisId)) || ! is_string($photoUrl) || $photoUrl === '') {
            return;
        }

        app()->terminating(function () use ($hrisId, $photoUrl, $token): void {
            $bytes = resolve(HrisClient::class)->photo($photoUrl, $token);

            if ($bytes !== null && strlen($bytes) >= self::MIN_BYTES) {
                Storage::disk(self::DISK)->put(self::path($hrisId), $bytes);
            }
        });
    }
}
