<?php

namespace App\Providers;

use App\Policies\PermissionPolicy;
use App\Policies\RolePolicy;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpFoundation\Response;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Telescope is a dev dependency: load it only locally, and only when installed.
        if ($this->app->environment('local') && class_exists(\Laravel\Telescope\TelescopeServiceProvider::class)) {
            $this->app->register(\Laravel\Telescope\TelescopeServiceProvider::class);
            $this->app->register(TelescopeServiceProvider::class);
            $this->loadMigrationsFrom(database_path('migrations/telescope'));
        }
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        $this->configureAuthorization();
        $this->configurePerformanceLogging();
    }

    /**
     * Policies are discovered by model name (App\Models\X -> App\Policies\XPolicy),
     * except spatie's Role/Permission models, which Filament Shield registered in v1.
     * As in v1 there is no Gate::before: super_admin works through granted permissions.
     */
    protected function configureAuthorization(): void
    {
        Gate::policy(Role::class, RolePolicy::class);
        Gate::policy(Permission::class, PermissionPolicy::class);
    }

    /**
     * Log slow queries and slow requests to storage/logs/performance-*.log.
     * Thresholds (ms) come from config/app.php: slow_query_ms, slow_request_ms.
     */
    protected function configurePerformanceLogging(): void
    {
        $slowQueryMs = (int) config('app.slow_query_ms');
        $slowRequestMs = (int) config('app.slow_request_ms');

        if ($slowQueryMs > 0) {
            DB::listen(function (QueryExecuted $query) use ($slowQueryMs): void {
                if ($query->time >= $slowQueryMs && $query->connectionName !== 'telescope') {
                    Log::channel('performance')->warning('Slow query', [
                        'ms' => $query->time,
                        'sql' => $query->sql,
                        'connection' => $query->connectionName,
                        'url' => app()->runningInConsole() ? 'console' : request()->fullUrl(),
                    ]);
                }
            });
        }

        if ($slowRequestMs > 0 && ! $this->app->runningInConsole()) {
            $this->app->make(Kernel::class)->whenRequestLifecycleIsLongerThan(
                $slowRequestMs,
                function (CarbonInterface $startedAt, Request $request, Response $response): void {
                    Log::channel('performance')->warning('Slow request', [
                        'ms' => (int) $startedAt->diffInMilliseconds(),
                        'method' => $request->method(),
                        'url' => $request->fullUrl(),
                        'route' => $request->route()?->getName(),
                        'status' => $response->getStatusCode(),
                        'user_id' => $request->user()?->id,
                    ]);
                },
            );
        }
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
