<?php

namespace App\Listeners;

use App\Services\Hris\HrisClient;
use App\Services\Hris\HrisTokenStore;
use App\Support\HrisSession;
use Illuminate\Auth\Events\Logout;

/**
 * On any sign-out (Fortify logout, EnforceHrisSession::signOut), revoke the
 * HRIS refresh token and drop its stored copy. Best-effort: HRIS being down
 * never blocks the local sign-out. Fires before the session is invalidated,
 * so the lookup key is still there; after an "expired" refresh the row is
 * already gone and HRIS is not called.
 */
class RevokeHrisToken
{
    public function __construct(
        private readonly HrisTokenStore $tokens,
        private readonly HrisClient $hris,
    ) {}

    public function handle(Logout $event): void
    {
        if (! request()->hasSession()) {
            return;
        }

        $key = request()->session()->get(HrisSession::TOKEN_KEY);

        if (! is_string($key)) {
            return;
        }

        $cookie = $this->tokens->cookie($key);
        $this->tokens->forget($key);

        if ($cookie !== null) {
            $this->hris->logout($cookie);
        }
    }
}
