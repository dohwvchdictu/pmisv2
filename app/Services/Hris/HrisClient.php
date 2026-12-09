<?php

namespace App\Services\Hris;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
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

                return HrisLoginResult::success($body['token'], $employee, is_string($roleName) ? $roleName : null);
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

        if (is_array($cached)) {
            return array_values($cached);
        }

        try {
            $response = $this->http()->get('auth/get-all-employees');
        } catch (Throwable $e) {
            Log::warning('HRIS directory unreachable', ['message' => $e->getMessage()]);

            return null;
        }

        $list = $response->ok() ? $response->json('employeesList') : null;

        if (! is_array($list)) {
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
            ->acceptJson();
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
