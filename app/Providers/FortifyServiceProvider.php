<?php

namespace App\Providers;

use App\Actions\Auth\AuthenticateUser;
use App\Http\Responses\LoginResponse;
use App\Support\BlockedLogins;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Laravel\Fortify\Contracts\LoginResponse as LoginResponseContract;
use Laravel\Fortify\Fortify;

/**
 * Fortify provides the login/logout routes, session handling and throttling;
 * the credential check itself is HRIS (see AuthenticateUser). Registration,
 * password reset/change, email verification, 2FA and passkeys are all off:
 * accounts and passwords live in HRIS.
 */
class FortifyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(LoginResponseContract::class, LoginResponse::class);
    }

    public function boot(): void
    {
        Fortify::authenticateUsing(fn (Request $request) => resolve(AuthenticateUser::class)($request));

        RateLimiter::for('login', function (Request $request) {
            $email = Str::lower($request->string(Fortify::username())->toString());
            $throttleKey = Str::transliterate($email.'|'.$request->ip());

            return Limit::perMinute(5)->by($throttleKey)->response(function (Request $request, array $headers) use ($email, $throttleKey): never {
                BlockedLogins::record($email, $throttleKey);

                // The same error the middleware raises without this callback.
                throw new ThrottleRequestsException('Too Many Attempts.', null, $headers);
            });
        });
    }
}
