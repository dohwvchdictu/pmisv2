<?php

namespace App\Actions\Auth;

use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Services\Hris\HrisLoginResult;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Re-checks the signed-in user's password before a destructive action. Nothing is
 * stored: an HRIS account is checked with an HRIS login whose token is thrown away
 * (sessions here hold no token), a local account with its own hash. Attempts are
 * limited per user, since every user's HRIS logins share one source IP.
 */
class ConfirmPassword
{
    private const int MAX_ATTEMPTS = 5;

    public function __construct(private readonly HrisClient $hris) {}

    /**
     * @return string|null an error message for the password field, or null when confirmed
     */
    public function handle(User $user, string $password): ?string
    {
        $key = 'confirm-password:'.$user->getKey();

        if (RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
            return __('Too many attempts. Please try again in :seconds seconds.', ['seconds' => RateLimiter::availableIn($key)]);
        }

        if ($password === '') {
            return __('Enter your password to confirm.');
        }

        if ($user->hris_id === null && $user->password) {
            if (Hash::check($password, (string) $user->password)) {
                RateLimiter::clear($key);

                return null;
            }

            RateLimiter::hit($key, 60);

            return __('The password is incorrect.');
        }

        $result = $this->hris->login((string) $user->email, $password);

        if ($result->successful) {
            RateLimiter::clear($key);

            return null;
        }

        if ($result->error === HrisLoginResult::INVALID_CREDENTIALS) {
            RateLimiter::hit($key, 60);

            return __('The password is incorrect.');
        }

        // HRIS down or rate limited: not the user's fault, so no attempt is counted.
        return (string) $result->message;
    }
}
