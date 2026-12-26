<?php

namespace App\Http\Middleware;

use App\Admin\Registry;
use App\Models\User;
use App\Support\Breadcrumbs;
use App\Support\EmployeePhoto;
use App\Support\HrisSession;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    #[\Override]
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => [
                'user' => fn (): ?array => $this->sharedUser($request),
                // Permission names (spatie, cached) so the UI can hide links;
                // the server still authorizes every request.
                'permissions' => fn (): array => $request->user()
                    ?->getAllPermissions()
                    ->pluck('name')
                    ->values()
                    ->all() ?? [],
            ],
            // The sidebar's Administrator menu, filtered by permission.
            'adminNav' => fn (): array => $request->user() instanceof User
                ? Registry::navigation($request->user())
                : [],
            // PMIS v1 breadcrumb trail for the current route (rendered by the layout).
            'breadcrumbs' => fn (): array => Breadcrumbs::forRoute($request->route()?->getName()),
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }

    /**
     * The signed-in user for the UI, with the cached HRIS photo as vatar.
     *
     * @return array<string, mixed>|null
     */
    private function sharedUser(Request $request): ?array
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return null;
        }

        return [
            ...$user->toArray(),
            // The full first name as HRIS has it (the user name is "First Last").
            'firstName' => $this->firstName($request, $user),
            'avatar' => EmployeePhoto::exists($user->hris_id) ? route('user.photo') : null,
        ];
    }

    private function firstName(Request $request, User $user): string
    {
        $employee = $request->session()->get(HrisSession::EMPLOYEE);
        $first = is_array($employee) ? ($employee['firstName'] ?? null) : null;

        return is_string($first) && trim($first) !== ''
            ? trim($first)
            : explode(' ', trim((string) $user->name))[0];
    }
}
