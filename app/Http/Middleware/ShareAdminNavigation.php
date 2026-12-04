<?php

namespace App\Http\Middleware;

use App\Admin\Registry;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Administrator pages: shares the admin menu (v1's "System Management" and
 * "Settings" groups, filtered by permission) and replaces the route-based
 * breadcrumb trail with "Administrator > {table}".
 */
class ShareAdminNavigation
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $navigation = $user instanceof User ? Registry::navigation($user) : [];

        Inertia::share('adminNav', $navigation);
        Inertia::share('breadcrumbs', fn (): array => $this->breadcrumbs('/'.$request->path(), $navigation));

        return $next($request);
    }

    /**
     * @param  list<array{label: string, items: list<array{label: string, href: string, icon: string}>}>  $navigation
     * @return list<array{label: string, url: string}>
     */
    private function breadcrumbs(string $path, array $navigation): array
    {
        foreach ($navigation as $group) {
            foreach ($group['items'] as $item) {
                if ($path === $item['href'] || str_starts_with($path, $item['href'].'/')) {
                    return [
                        ['label' => 'Administrator', 'url' => '/administrator'],
                        ['label' => $item['label'], 'url' => '#'],
                    ];
                }
            }
        }

        return [['label' => 'Administrator', 'url' => '#']];
    }
}
