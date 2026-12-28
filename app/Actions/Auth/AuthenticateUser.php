<?php

namespace App\Actions\Auth;

use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Services\Hris\HrisLoginResult;
use App\Services\Hris\HrisTokenStore;
use App\Support\EmployeePhoto;
use App\Support\HrisSession;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * PMISv2 sign-in, used by Fortify::authenticateUsing(). Mirrors PMIS v1:
 *
 *  1. Accounts NOT linked to HRIS (users.hris_id is null) may use their local
 *     password. HRIS-linked accounts must sign in through HRIS.
 *  2. Everyone else signs in against HRIS. The PMIS user is matched on
 *     users.hris_id = HRIS employee id; on first sign-in it is created with
 *     the default role ("User"), and on every sign-in name/email are synced.
 *
 * Unlike v1 nothing secret is kept: no password, no HRIS token.
 */
class AuthenticateUser
{
    public function __construct(
        private readonly HrisClient $hris,
        private readonly HrisTokenStore $tokens,
    ) {}

    /**
     * @throws ValidationException with a user-facing message on failure
     */
    public function __invoke(Request $request): User
    {
        $email = Str::lower(trim($request->string('email')->toString()));
        $password = $request->string('password')->toString();

        $local = $this->localAccount($email, $password);
        if ($local instanceof User) {
            $this->startSession($request, null, null);

            return $local;
        }

        $result = $this->hris->login($email, $password);

        if (! $result->successful || $result->employee === null || $result->token === null) {
            throw ValidationException::withMessages([
                'email' => $result->error === HrisLoginResult::INVALID_CREDENTIALS
                    ? __('auth.failed')
                    : (string) $result->message,
            ]);
        }

        $user = $this->provision($result->employee, $email);

        $this->startSession($request, $result->employee, $result->roleName);
        $this->keepRefreshToken($request, $user, $result->refreshCookie);
        EmployeePhoto::cacheAfterResponse($result->employee, $result->token);

        return $user;
    }

    /**
     * Local password login, only for accounts not linked to HRIS.
     */
    private function localAccount(string $email, string $password): ?User
    {
        $user = User::query()
            ->whereNull('hris_id')
            ->whereNotNull('password')
            ->where('email', $email)
            ->first();

        return $user && Hash::check($password, (string) $user->password) ? $user : null;
    }

    /**
     * Find the PMIS user for an HRIS employee, creating it on first sign-in
     * and syncing name/email from HRIS on every sign-in.
     *
     * @param  array<string, mixed>  $employee
     */
    private function provision(array $employee, string $loginEmail): User
    {
        $hrisId = $employee['id'];
        $name = $this->fullName($employee);
        $hrisEmail = is_string($employee['email'] ?? null) && $employee['email'] !== ''
            ? Str::lower(trim($employee['email']))
            : $loginEmail;

        return DB::transaction(function () use ($hrisId, $name, $hrisEmail): User {
            $user = User::query()->where('hris_id', $hrisId)->lockForUpdate()->first();

            if (! $user instanceof User) {
                $email = $this->emailIsFree($hrisEmail, null) ? $hrisEmail : null;

                // As PMIS v1: created without model events, so no audit row
                // (nobody is signed in yet to attribute it to).
                // forceCreate: hris_id is deliberately not mass-assignable.
                $user = User::withoutEvents(fn (): User => User::query()->forceCreate([
                    'hris_id' => $hrisId,
                    'name' => $name,
                    'email' => $email,
                    // HRIS accounts never use a local password; this one is unusable.
                    'password' => Hash::make(Str::random(64)),
                ]));
                $user->assignRole((string) config('hris.default_role', 'User'));

                Log::info('HRIS sign-in created PMIS user', ['user_id' => $user->id, 'hris_id' => $hrisId]);

                return $user;
            }

            $user->name = $name;
            if ($hrisEmail !== $user->email && $this->emailIsFree($hrisEmail, $user->id)) {
                $user->email = $hrisEmail;
            }

            if ($user->isDirty()) {
                Log::info('HRIS sign-in synced PMIS user', ['user_id' => $user->id, 'changed' => array_keys($user->getDirty())]);
                // HRIS has accepted the credentials but Fortify has not signed
                // the person in yet; without this the audit row says "System".
                Auth::guard('web')->setUser($user);
                $user->save();
            }

            return $user;
        });
    }

    /** Never steal an email another PMIS user already has (it is unique). */
    private function emailIsFree(string $email, ?int $exceptUserId): bool
    {
        $taken = User::query()
            ->where('email', $email)
            ->when($exceptUserId !== null, fn ($q) => $q->whereKeyNot($exceptUserId))
            ->exists();

        if ($taken) {
            Log::warning('HRIS email already used by another PMIS user; not synced', ['user_id' => $exceptUserId]);
        }

        return ! $taken;
    }

    /**
     * @param  array<string, mixed>  $employee
     */
    private function fullName(array $employee): string
    {
        $parts = array_filter(
            [$employee['firstName'] ?? null, $employee['lastName'] ?? null],
            fn (mixed $part): bool => is_string($part) && trim($part) !== '',
        );

        return $parts !== [] ? trim(implode(' ', $parts)) : 'HRIS Employee '.$employee['id'];
    }

    /**
     * Keep HRIS's refresh cookie (encrypted, in hris_sessions) so the session can
     * follow the HRIS token. HRIS sending none is not an error: token mode then
     * falls back to the directory check for this session.
     */
    private function keepRefreshToken(Request $request, User $user, ?string $cookie): void
    {
        if ($cookie === null) {
            Log::warning('HRIS login returned no refresh cookie', ['user_id' => $user->id]);

            return;
        }

        $request->session()->put(HrisSession::TOKEN_KEY, $this->tokens->put($user->id, $cookie));
    }

    /**
     * @param  array<string, mixed>|null  $employee
     */
    private function startSession(Request $request, ?array $employee, ?string $roleName): void
    {
        $request->session()->forget(HrisSession::keys());
        $request->session()->put([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time(),
            HrisSession::EMPLOYEE => $employee,
            HrisSession::ROLE_NAME => $roleName,
        ]);
    }
}
