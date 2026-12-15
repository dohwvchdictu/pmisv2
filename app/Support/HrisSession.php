<?php

namespace App\Support;

/**
 * Session keys for the signed-in HRIS identity. No password or token is
 * ever stored (PMIS v1 kept the plaintext password here; PMISv2 does not).
 */
final class HrisSession
{
    /** Unix time of sign-in, for the absolute session lifetime. */
    public const string SIGNED_IN_AT = 'hris.signed_in_at';

    /** Unix time of the last directory re-check. */
    public const string REVALIDATED_AT = 'hris.revalidated_at';

    /** HRIS employee profile from login (id, names, office...). Null for local accounts. */
    public const string EMPLOYEE = 'hris.employee';

    /** HRIS role name from login, for display only (PMIS roles come from spatie). */
    public const string ROLE_NAME = 'hris.role_name';

    /** Random lookup key of this session's row in hris_sessions (the refresh cookie itself is never in the session). */
    public const string TOKEN_KEY = 'hris.token_key';

    /** @return list<string> */
    public static function keys(): array
    {
        return [self::SIGNED_IN_AT, self::REVALIDATED_AT, self::EMPLOYEE, self::ROLE_NAME, self::TOKEN_KEY];
    }
}
