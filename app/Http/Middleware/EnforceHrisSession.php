<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Services\Hris\HrisRefreshResult;
use App\Services\Hris\HrisTokenStore;
use App\Support\HrisSession;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * Session rules for signed-in users (DTISV2 "session mode"):
 *
 *  - Absolute lifetime: sign out N minutes after sign-in, however active
 *    (SESSION_LIFETIME is only the idle timeout).
 *  - Directory re-check every few minutes for HRIS-linked users: an employee
 *    removed from HRIS loses access mid-session. If HRIS cannot be reached the
 *    check fails open, so an HRIS outage never signs everyone out.
 *
 * Guests pass straight through.
 */
class EnforceHrisSession
{
    public function __construct(
        private readonly HrisClient $hris,
        private readonly HrisTokenStore $tokens,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return $next($request);
        }

        $absolute = (int) config('hris.session.absolute_lifetime_minutes', 0);
        $signedInAt = (int) $request->session()->get(HrisSession::SIGNED_IN_AT, 0);

        if ($signedInAt <= 0) {
            // Session from before this rule: start its clock now.
            $request->session()->put(HrisSession::SIGNED_IN_AT, time());
        } elseif ($absolute > 0 && time() - $signedInAt >= $absolute * 60) {
            return $this->signOut($request, __('Your session has expired. Please sign in again.'));
        }

        if ($user->hris_id !== null && ($message = $this->revalidate($request, $user)) !== null) {
            return $this->signOut($request, $message, 'error');
        }

        return $next($request);
    }

    /**
     * @return string|null a sign-out message, or null to continue
     */
    private function revalidate(Request $request, User $user): ?string
    {
        $interval = (int) config('hris.session.revalidate_minutes', 0);
        $last = (int) $request->session()->get(HrisSession::REVALIDATED_AT, 0);

        if ($interval <= 0 || ($last > 0 && time() - $last < $interval * 60)) {
            return null;
        }

        // Stamp first, so an outage retries next interval, not every request.
        $request->session()->put(HrisSession::REVALIDATED_AT, time());

        // Token mode: the HRIS refresh token decides. Sessions without a stored
        // token (signed in before token mode) use the directory check below.
        if (config('hris.session.mode') === 'token'
            && is_string($key = $request->session()->get(HrisSession::TOKEN_KEY))) {
            $refreshed = $this->tokens->refresh($key, $interval);

            if ($refreshed instanceof HrisRefreshResult) {
                if ($refreshed->status === HrisRefreshResult::EXPIRED) {
                    Log::info('HRIS refresh token rejected; signing out', ['user_id' => $user->id]);

                    return __('Your HRIS session has ended. Please sign in again.');
                }

                if ($refreshed->status === HrisRefreshResult::OK && $refreshed->employee !== null) {
                    $request->session()->put(HrisSession::EMPLOYEE, $refreshed->employee);
                }

                return null; // ok, or HRIS unavailable: fail open
            }
        }

        $result = $this->hris->lookupEmployee((int) $user->hris_id);

        if (! $result['available']) {
            return null;
        }

        $employee = $result['employee'];

        if ($employee === null) {
            Log::warning('Signed-in employee no longer in HRIS directory', ['user_id' => $user->id, 'hris_id' => $user->hris_id]);

            return __('Your account is no longer listed in HRIS. Please contact the HRIS team.');
        }

        if (($employee['employmentStatus'] ?? true) === false) {
            if (config('hris.session.revalidate_employment', false)) {
                return __('Your account is no longer active. Please contact the HRIS team.');
            }

            Log::info('HRIS employee flagged inactive (not enforced)', ['user_id' => $user->id]);
        }

        // Keep the session's employee profile (e.g. office) in step with HRIS.
        $request->session()->put(HrisSession::EMPLOYEE, $employee);

        return null;
    }

    /**
     * @param  'status'|'error'  $kind  shown as info or as an error on the login page
     */
    private function signOut(Request $request, string $message, string $kind = 'status'): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            abort(401, $message);
        }

        return to_route('login')->with($kind, $message);
    }
}
