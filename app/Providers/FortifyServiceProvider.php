<?php

namespace App\Providers;

use App\Actions\Auth\AuthenticateUser;
use App\Http\Responses\LoginResponse;
use Illuminate\Cache\RateLimiting\Limit;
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
            $throttleKey = Str::transliterate(Str::lower($request->string(Fortify::username())->toString()).'|'.$request->ip());

            return Limit::perMinute(5)->by($throttleKey);
        });
    }
}
