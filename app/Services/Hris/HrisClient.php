<?php

namespace App\Services\Hris;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * HRIS API client (ported from DTISV2's ApiService, same API as PMIS v1).
 *
 * Every user's login is proxied through this server, so all of them share one
 * source IP against HRIS's per-IP login limit: a 429 starts an app-wide
 * cooldown instead of being retried. Credential rejections are never retried;
 * timeouts and 5xx are retried briefly. Nothing here stores credentials.
 */
class HrisClient
{
    public const string COOLDOWN_KEY = 'hris.login_cooldown';

    /** Separate from COOLDOWN_KEY so a refresh 429 never blocks logins. */
    public const string REFRESH_COOLDOWN_KEY = 'hris.refresh_cooldown';

    public const string DIRECTORY_KEY = 'hris.employees';

    public function login(string $email, string $password): HrisLoginResult
    {
        if (Cache::has(self::COOLDOWN_KEY)) {
            return $this->rateLimited();
        }

        $attempts = max(1, (int) config('hris.login_attempts', 2));
        $last = HrisLoginResult::failure(HrisLoginResult::UNAVAILABLE, __('The HRIS sign-in service is unavailable. Please try again shortly.'));

        for ($attempt = 1; $attempt <= $attempts; $attempt++) {
            try {
                $response = $this->http()->post('auth/login', ['email' => $email, 'password' => $password]);
            } catch (ConnectionException $e) {
                Log::warning('HRIS login: connection error', ['attempt' => $attempt, 'message' => $e->getMessage()]);
                $last = HrisLoginResult::failure(HrisLoginResult::UNAVAILABLE, __('Unable to reach the HRIS sign-in service. Please try again shortly.'));

                continue;
            }

            $status = $response->status();
            $body = $response->json();
            $body = is_array($body) ? $body : [];
            $apiMessage = $this->normalizeMessage($body['message'] ?? null);

            if ($status === 200 && is_string($body['token'] ?? null) && is_array($body['employee'] ?? null) && isset($body['employee']['id'])) {
                /** @var array<string, mixed> $employee */
                $employee = $body['employee'];
                $roleName = $body['roleName'] ?? null;

                return HrisLoginResult::success($body['token'], $employee, is_string($roleName) ? $roleName : null, $this->refreshCookie($response));
            }

            if ($status === 200) {
                Log::error('HRIS login: 200 without token or employee', ['body_keys' => array_keys($body)]);

                return HrisLoginResult::failure(HrisLoginResult::API_ERROR, __('HRIS signed you in but returned no employee profile. Please contact the administrator.'));
            }

            if ($status === 401) {
                return HrisLoginResult::failure(HrisLoginResult::INVALID_CREDENTIALS, $apiMessage ?? __('Invalid email or password.'));
            }

            if ($status === 429) {
                $retryAfter = (int) $response->header('Retry-After');
                $cooldown = $retryAfter > 0 ? $retryAfter : (int) config('hris.rate_limit_cooldown_seconds', 30);
                Cache::put(self::COOLDOWN_KEY, true, now()->addSeconds($cooldown));
                Log::warning('HRIS login: rate limited', ['cooldown_seconds' => $cooldown]);

                return $this->rateLimited();
            }

            if ($status >= 400 && $status < 500) {
                Log::warning('HRIS login: rejected', ['status' => $status, 'api_message' => $apiMessage]);

                return HrisLoginResult::failure(HrisLoginResult::API_ERROR, $apiMessage ?? __('HRIS could not sign you in.'));
            }

            Log::warning('HRIS login: server error', ['attempt' => $attempt, 'status' => $status]);
            $last = HrisLoginResult::failure(HrisLoginResult::UNAVAILABLE, __('The HRIS sign-in service is unavailable. Please try again shortly.'));
        }

        return $last;
    }

    /**
     * Exchange the refresh-token cookie for a new access token (HRIS rotates
     * the cookie). 401/403 = the token is dead (EXPIRED); a 429, outage or
     * unexpected answer is UNAVAILABLE, so callers fail open and retry later.
     */
    public function refresh(string $cookie): HrisRefreshResult
    {
        if (Cache::has(self::REFRESH_COOLDOWN_KEY)) {
            return HrisRefreshResult::unavailable();
        }

        $attempts = max(1, (int) config('hris.login_attempts', 2));

        for ($attempt = 1; $attempt <= $attempts; $attempt++) {
            try {
                $response = $this->http()->withHeaders(['Cookie' => $this->cookieName().'='.$cookie])->post('auth/refresh');
            } catch (ConnectionException $e) {
                Log::warning('HRIS refresh: connection error', ['attempt' => $attempt, 'message' => $e->getMessage()]);

                continue;
            }

            $status = $response->status();
            $body = $response->json();
            $body = is_array($body) ? $body : [];

            if ($status === 200 && is_string($body['token'] ?? null) && $body['token'] !== '') {
                $employee = is_array($body['employee'] ?? null) ? $body['employee'] : null;

                return HrisRefreshResult::ok($body['token'], $this->refreshCookie($response), $employee);
            }

            if ($status === 401 || $status === 403) {
                return HrisRefreshResult::expired($this->normalizeMessage($body['message'] ?? null));
            }

            if ($status === 429) {
                $retryAfter = (int) $response->header('Retry-After');
                $cooldown = $retryAfter > 0 ? $retryAfter : (int) config('hris.rate_limit_cooldown_seconds', 30);
                Cache::put(self::REFRESH_COOLDOWN_KEY, true, now()->addSeconds($cooldown));
                Log::warning('HRIS refresh: rate limited', ['cooldown_seconds' => $cooldown]);

                return HrisRefreshResult::unavailable();
            }

            Log::warning('HRIS refresh: unexpected answer', ['attempt' => $attempt, 'status' => $status, 'body_keys' => array_keys($body)]);

            if ($status >= 400 && $status < 500) {
                break; // a retry will not change a 4xx
            }
        }

        return HrisRefreshResult::unavailable();
    }

    /**
     * Tell HRIS to revoke the refresh token. Best-effort: short timeout, one
     * try, every failure swallowed, so it can never block a local sign-out.
     */
    public function logout(string $cookie): void
    {
        try {
            $this->http()
                ->timeout((int) config('hris.logout_timeout', 3))
                ->withHeaders(['Cookie' => $this->cookieName().'='.$cookie])
                ->post('auth/logout');
        } catch (Throwable $e) {
            Log::info('HRIS logout call failed (ignored)', ['message' => $e->getMessage()]);
        }
    }

    /**
     * Find an employee in the HRIS directory, distinguishing "not listed"
     * (available = true, employee = null) from "could not ask" (available = false).
     *
     * @return array{available: bool, employee: array<string, mixed>|null}
     */
    public function lookupEmployee(int|string $employeeId): array
    {
        $directory = $this->employees();

        if ($directory === null) {
            return ['available' => false, 'employee' => null];
        }

        foreach ($directory as $employee) {
            if (is_array($employee) && isset($employee['id']) && (string) $employee['id'] === (string) $employeeId) {
                /** @var array<string, mixed> $employee */
                return ['available' => true, 'employee' => $employee];
            }
        }

        return ['available' => true, 'employee' => null];
    }

    /**
     * The full employee list, cached; null when HRIS cannot be reached.
     *
     * @return list<mixed>|null
     */
    public function employees(): ?array
    {
        $cached = Cache::get(self::DIRECTORY_KEY);

        if (is_array($cached) && $cached !== []) {
            return array_values($cached);
        }

        try {
            $response = $this->http()->get('auth/get-all-employees');
        } catch (Throwable $e) {
            Log::warning('HRIS directory unreachable', ['message' => $e->getMessage()]);

            return null;
        }

        $list = $response->ok() ? $response->json('employeesList') : null;

        // An empty list would read as "everyone left" and sign every HRIS user out.
        if (! is_array($list) || $list === []) {
            Log::warning('HRIS directory lookup failed', ['status' => $response->status()]);

            return null;
        }

        $list = array_values($list);
        Cache::put(self::DIRECTORY_KEY, $list, now()->addMinutes((int) config('hris.directory_cache_minutes', 360)));

        return $list;
    }

    /**
     * Download an employee's photo with the short-lived login token.
     */
    public function photo(string $photoUrl, string $token): ?string
    {
        $url = filter_var($photoUrl, FILTER_VALIDATE_URL)
            ? $photoUrl
            : 'employee/image/'.rawurlencode($photoUrl);

        try {
            $response = $this->http()->accept('image/*, */*')->withToken($token)->timeout(15)->retry(2, 500, throw: false)->get($url);
        } catch (Throwable $e) {
            Log::warning('HRIS photo fetch failed', ['message' => $e->getMessage()]);

            return null;
        }

        return $response->successful() ? $response->body() : null;
    }

    private function http(): PendingRequest
    {
        return Http::baseUrl((string) config('hris.base_url'))
            ->timeout((int) config('hris.timeout', 10))
            ->withHeaders(['X-HRIS-Client' => (string) config('hris.client_id', 'pmis')])
            ->withOptions(['verify' => $this->tlsVerify()])
            ->acceptJson();
    }

    /**
     * TLS verification: a CA bundle path (for HRIS's internal CA) when set,
     * otherwise on/off. Off is for local development only.
     */
    private function tlsVerify(): bool|string
    {
        $bundle = config('hris.ca_bundle');

        if (is_string($bundle) && $bundle !== '') {
            return $bundle;
        }

        return (bool) config('hris.verify_ssl', true);
    }

    private function cookieName(): string
    {
        return 'hrisRefreshToken_'.config('hris.client_id', 'pmis');
    }

    /**
     * The refresh cookie's value from the raw Set-Cookie headers (there can be
     * several; Guzzle's cookie jar is not used, it applies Secure/Path rules).
     * Null when absent or when HRIS is clearing it (empty value / Max-Age=0).
     */
    private function refreshCookie(Response $response): ?string
    {
        $prefix = $this->cookieName().'=';

        foreach ($response->toPsrResponse()->getHeader('Set-Cookie') as $header) {
            if (! str_starts_with(ltrim($header), $prefix)) {
                continue;
            }

            if (preg_match('/;\s*max-age\s*=\s*0\s*(;|$)/i', $header) === 1) {
                return null;
            }

            $value = trim(explode(';', substr(ltrim($header), strlen($prefix)), 2)[0]);

            return $value !== '' ? $value : null;
        }

        return null;
    }

    private function rateLimited(): HrisLoginResult
    {
        return HrisLoginResult::failure(HrisLoginResult::RATE_LIMITED, __('Too many sign-in attempts. Please wait a moment and try again.'));
    }

    /**
     * HRIS sends `message` as a string, or as a list for validation errors.
     */
    private function normalizeMessage(mixed $message): ?string
    {
        if (is_array($message)) {
            $message = implode('. ', array_filter(array_map(
                fn (mixed $part): string => is_scalar($part) ? trim((string) $part) : '',
                $message,
            )));
        }

        return is_string($message) && trim($message) !== '' ? trim($message) : null;
    }
}
