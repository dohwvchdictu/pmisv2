# HRIS auth API (as used by PMISv2)

Base: `https://hris.dohwv.net/api/` (`HRIS_API_BASE_URL`). Every call sends `X-HRIS-Client: pmis` (`HRIS_CLIENT_ID`).
The refresh token is an **HttpOnly cookie** `hrisRefreshToken_pmis` (`Path=/api/auth; Max-Age=604800; Secure; HttpOnly; SameSite=Lax`).
PMISv2 calls HRIS server-side: it reads `Set-Cookie` from login/refresh, keeps the value encrypted in `hris_sessions`, and sends it back as a `Cookie:` header. The browser never sees it.

Status column: **given** = from the HRIS developer, **code** = behaviour the existing client already handles, **assumed** = our contract, to be checked against HRIS (replace with **observed** once confirmed).

| Endpoint                              | Status                                   | Body                                                                                                                                                  | Cookie                                                                              | Source                  |
| ------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------- |
| `POST /auth/login` `{email,password}` | 200                                      | `{statusCode:200, message:"Successfully Logged In", token, roleName, employee:{id,employeeId,lastName,...}}`                                          | `Set-Cookie: hrisRefreshToken_pmis=...`                                             | given                   |
|                                       | 401                                      | empty body `{}`: `{statusCode:401, message:"Invalid email or password", userStatus:false, ojpRegistered:false, resetPassword:false}`                  | none                                                                                | **observed 2026-12-15** |
|                                       | 400                                      | `{statusCode:400, message:[...validation strings]}` (not seen with `{}`, which gave 401)                                                              | none                                                                                | code                    |
|                                       | 429                                      | `{message}` + `Retry-After`                                                                                                                           | none                                                                                | code                    |
|                                       | 5xx                                      | any                                                                                                                                                   | none                                                                                | code                    |
| `POST /auth/refresh` (cookie in)      | 200                                      | `{statusCode:200, message:"Access token successfully refreshed", token, userStatus, ojpRegistered, resetPassword}`. **No `employee`, no `roleName`.** | **none: the refresh cookie is not rotated** (same cookie stays valid)               | **observed 2026-12-15** |
|                                       | 401 (no cookie)                          | `{statusCode:401, message:"Refresh token not found", userStatus:false, ojpRegistered:false, resetPassword:false}` -> PMIS signs the user out          | none                                                                                | **observed 2026-12-15** |
|                                       | 401/403 (bad/expired cookie)             | same envelope, message unknown                                                                                                                        | cleared                                                                             | assumed                 |
|                                       | 429 / 5xx                                | -> PMIS fails open, retries next interval                                                                                                             | none                                                                                | assumed                 |
| `POST /auth/logout` (cookie in)       | 200 (even with no cookie, so idempotent) | `{statusCode:200, message:"Successfully logged out", userStatus:false, ojpRegistered:false, resetPassword:false}`                                     | `hrisRefreshToken_pmis=; Path=/api/auth; Max-Age=0; Secure; HttpOnly; SameSite=Lax` | **observed 2026-12-15** |

All responses share the envelope `statusCode, message, userStatus, ojpRegistered, resetPassword`. Login 200 was also observed (token, roleName e.g. `ICTU-ADMIN`, full `employee` with designation/office/division, `Set-Cookie ... Max-Age=604800; Expires` 7 days). Nothing is left unobserved except a refresh with an expired/revoked cookie (expected 401).
PMISv2's client already copes: refresh 200 without `employee` leaves the session profile unchanged, and no `Set-Cookie` keeps the stored cookie.

## How PMISv2 uses it

- Login: stores the refresh cookie (if HRIS sent one) encrypted in `hris_sessions`; the Laravel session holds only a random lookup key (`hris.token_key`).
- `HRIS_SESSION_MODE=token`: every `HRIS_SESSION_REVALIDATE_MINUTES` (15) an active HRIS user's session calls `/auth/refresh`. 401/403 signs out, anything else fails open. A rotated cookie replaces the stored one. Sessions with no stored token use the directory re-check. Default `session` mode never calls refresh.
- Logout (any sign-out): best-effort `/auth/logout` (3 s timeout), the row is deleted, a failure never blocks the local sign-out.
- A refresh 429 uses its own cooldown (`hris.refresh_cooldown`), so it never blocks logins.

## Confirm against the live API (credentials-free parts)

```
curl -i -X POST https://hris.dohwv.net/api/auth/refresh -H "X-HRIS-Client: pmis" -H "Content-Type: application/json" -d "{}"
curl -i -X POST https://hris.dohwv.net/api/auth/logout  -H "X-HRIS-Client: pmis" -H "Content-Type: application/json" -d "{}"
curl -i -X POST https://hris.dohwv.net/api/auth/login   -H "X-HRIS-Client: pmis" -H "Content-Type: application/json" -d "{}"
```

With a real account (shows the success shapes and cookies):

```
curl -i -c jar.txt -X POST https://hris.dohwv.net/api/auth/login -H "X-HRIS-Client: pmis" -H "Content-Type: application/json" -d "{\"email\":\"YOU@dohwv.com\",\"password\":\"...\"}"
curl -i -b jar.txt -c jar.txt -X POST https://hris.dohwv.net/api/auth/refresh -H "X-HRIS-Client: pmis"
curl -i -b jar.txt -X POST https://hris.dohwv.net/api/auth/logout -H "X-HRIS-Client: pmis"
```

If the host's certificate comes from an internal CA, the PMISv2 server's PHP/cURL must trust it (`curl.cainfo` / `openssl.cafile`), otherwise every HRIS call fails.
