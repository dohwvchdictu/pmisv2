<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The /api routes need "Authorization: Bearer <API_TOKEN>". v1's were public.
 * With no API_TOKEN set, the API is closed.
 */
class RequireApiToken
{
    /**
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $token = (string) config('services.api.token');

        abort_unless($token !== '' && hash_equals($token, (string) $request->bearerToken()), 401, 'Unauthorized.');

        return $next($request);
    }
}
