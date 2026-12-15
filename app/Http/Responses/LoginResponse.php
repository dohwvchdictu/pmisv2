<?php

namespace App\Http\Responses;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Laravel\Fortify\Contracts\LoginResponse as LoginResponseContract;
use Symfony\Component\HttpFoundation\Response;

/**
 * After sign-in, do a full page load to the intended page (or dashboard),
 * as DDMS does: the login page plays its "Welcome back" animation while
 * holding this Inertia location visit, and the app then starts fresh.
 */
class LoginResponse implements LoginResponseContract
{
    /**
     * @param  Request  $request
     */
    public function toResponse($request): Response
    {
        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return new JsonResponse(['two_factor' => false]);
        }

        return Inertia::location($request->session()->pull('url.intended', route('dashboard')));
    }
}
