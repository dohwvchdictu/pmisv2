<?php

/*
|--------------------------------------------------------------------------
| HRIS (employee directory + authentication API)
|--------------------------------------------------------------------------
|
| PMISv2 signs users in against the same HRIS API as PMIS v1 and DTISV2.
|
| Session mode (current): the HRIS token (about 5 minutes) is used only at
| login, to fetch the photo. Identity then lives in the Laravel session:
| SESSION_LIFETIME is the idle timeout, absolute_lifetime_minutes a hard
| ceiling, and the account is re-checked against the HRIS directory every
| revalidate_minutes (failing open when HRIS is down). No password or token
| is stored. When HRIS gets a refresh-token endpoint, a token mode can follow.
|
*/

return [

    'base_url' => rtrim((string) env('HRIS_API_BASE_URL', env('API_BASE_URL', 'http://192.168.100.162:8081/')), '/').'/',

    'timeout' => (int) env('HRIS_API_TIMEOUT', 10),

    // Sent as X-HRIS-Client on every call; HRIS scopes its refresh cookie by it
    // (hrisRefreshToken_<client_id>).
    'client_id' => (string) env('HRIS_CLIENT_ID', 'pmis'),

    // HRIS uses an internal CA. Point this at a PEM bundle containing the DOHWV
    // root CA (preferred), or set HRIS_VERIFY_SSL=false for local development only.
    'ca_bundle' => env('HRIS_CA_BUNDLE'),
    'verify_ssl' => (bool) env('HRIS_VERIFY_SSL', true),

    // /auth/logout is best-effort: short timeout, never blocks a local sign-out.
    'logout_timeout' => (int) env('HRIS_LOGOUT_TIMEOUT', 3),

    // Total tries for a login call on transient failures (timeouts, 5xx).
    'login_attempts' => (int) env('HRIS_LOGIN_ATTEMPTS', 2),

    // After HRIS answers 429 (its per-IP limit, shared by everyone here),
    // stop calling it for this long unless it sends Retry-After.
    'rate_limit_cooldown_seconds' => (int) env('HRIS_RATE_LIMIT_COOLDOWN', 30),

    // Directory (all employees) cache; failed fetches are never cached.
    'directory_cache_minutes' => (int) env('HRIS_DIRECTORY_CACHE_MINUTES', 360),

    'session' => [
        // 'session': identity lives in the Laravel session, directory re-check
        //            (no refresh token used).
        // 'token':   every revalidate_minutes the HRIS refresh token is used
        //            (/auth/refresh); HRIS rejecting it signs the user out.
        'mode' => (string) env('HRIS_SESSION_MODE', 'session'),

        // Hard ceiling from sign-in, regardless of activity (0 = off).
        'absolute_lifetime_minutes' => (int) env('HRIS_SESSION_ABSOLUTE_MINUTES', 720),

        // Re-check the signed-in employee against the directory (0 = off).
        'revalidate_minutes' => (int) env('HRIS_SESSION_REVALIDATE_MINUTES', 15),

        // Also sign out employees the directory flags employmentStatus=false.
        // Off until that flag's meaning is confirmed against live data.
        'revalidate_employment' => (bool) env('HRIS_SESSION_REVALIDATE_EMPLOYMENT', false),
    ],

    // Role given to employees on their first PMISv2 sign-in (same as PMIS v1).
    'default_role' => env('HRIS_DEFAULT_ROLE', 'User'),

];
