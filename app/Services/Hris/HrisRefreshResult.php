<?php

namespace App\Services\Hris;

/**
 * Outcome of an HRIS /auth/refresh call.
 *
 * OK: refresh worked (`cookie` is the rotated refresh cookie, if HRIS sent one).
 * EXPIRED: HRIS rejected the refresh token (401/403): the user must sign in again.
 * UNAVAILABLE: anything else (outage, 429, 5xx): fail open and retry later.
 */
final readonly class HrisRefreshResult
{
    public const string OK = 'ok';

    public const string EXPIRED = 'expired';

    public const string UNAVAILABLE = 'unavailable';

    /**
     * @param  array<string, mixed>|null  $employee
     */
    private function __construct(
        public string $status,
        public ?string $token = null,
        public ?string $cookie = null,
        public ?array $employee = null,
        public ?string $message = null,
    ) {}

    /**
     * @param  array<string, mixed>|null  $employee
     */
    public static function ok(string $token, ?string $cookie, ?array $employee): self
    {
        return new self(self::OK, $token, $cookie, $employee);
    }

    public static function expired(?string $message = null): self
    {
        return new self(self::EXPIRED, message: $message);
    }

    public static function unavailable(): self
    {
        return new self(self::UNAVAILABLE);
    }
}
