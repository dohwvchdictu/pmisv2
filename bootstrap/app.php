<?php

use App\Http\Middleware\EnforceHrisSession;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Support\Alert;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->web(append: [
            EnforceHrisSession::class,
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request): bool => $request->is('api/*') || $request->expectsJson(),
        );

        // Error responses for browser requests: the branded error page (below), and
        // 419 "Page Expired" (stale CSRF token, e.g. a tab left open past the
        // idle timeout): instead of the bare error page, which Inertia shows
        // in a modal, go to the login page if the session is gone, otherwise
        // back to the page with a message so the user can retry.
        $exceptions->respond(function (Response $response, Throwable $e, Request $request): Response {
            if ($request->expectsJson()) {
                return $response;
            }

            $status = $response->getStatusCode();

            // Branded error pages. Only with APP_DEBUG off, so local stack traces stay.
            if ($status !== 419) {
                if (app()->hasDebugModeEnabled() || ! in_array($status, [403, 404, 429, 500, 503], true)) {
                    return $response;
                }

                try {
                    return Inertia::render('error', ['status' => $status])->toResponse($request)->setStatusCode($status);
                } catch (Throwable) {
                    // Never hide the original error behind a failure of the error page.
                    return $response;
                }
            }

            if ($request->user() === null) {
                return to_route('login')->with('status', __('Your session has expired. Please sign in again.'));
            }

            Alert::warning(__('Page expired'), __('The page was open too long. Please try again.'), toast: false);

            return back();
        });
    })->create();
