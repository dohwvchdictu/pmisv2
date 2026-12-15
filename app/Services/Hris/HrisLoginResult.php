<?php

namespace App\Services\Hris;

/**
 * Outcome of an HRIS login call. On success `employee` and `token` are set;
 * otherwise `error` is a machine code and `message` is safe to show users.
 */
final readonly class HrisLoginResult
{
    public const string INVALID_CREDENTIALS = 'invalid_credentials';

    public const string RATE_LIMITED = 'rate_limited';

    public const string UNAVAILABLE = 'unavailable';

    public const string API_ERROR = 'api_error';

    /**
     * @param  array<string, mixed>|null  $employee
     */
    private function __construct(
        public bool $successful,
        public ?string $token = null,
        public ?array $employee = null,
        public ?string $roleName = null,
        public ?string $error = null,
        public ?string $message = null,
        public ?string $refreshCookie = null,
    ) {}

    /**
     * @param  array<string, mixed>  $employee
     */
    public static function success(string $token, array $employee, ?string $roleName, ?string $refreshCookie = null): self
    {
        return new self(true, $token, $employee, $roleName, refreshCookie: $refreshCookie);
    }

    public static function failure(string $error, string $message): self
    {
        return new self(false, error: $error, message: $message);
    }
}
