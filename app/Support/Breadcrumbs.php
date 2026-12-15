<?php

namespace App\Support;

use Illuminate\Support\Facades\Route;

/**
 * PMIS v1's generate_breadcrumbs() (app/Helpers/helpers.php) together with
 * the labels its breadcrumb partial passed in
 * (resources/views/components/partials/breadcrumb.blade.php).
 *
 * Built from the route name: "procurements.edit" -> Procurements > Edit.
 * A trailing "index" is skipped; parents link to "<parent>.index" when that
 * route exists, otherwise "#"; the current page is "#".
 */
final class Breadcrumbs
{
    /** v1's custom labels, keyed by route-name segment. */
    public const array LABELS = [
        'dashboard' => 'Dashboard',
        'procurements' => 'Procurements',
        'mode-of-procurement' => 'Mode of Procurement',
        'bac-approved-pr' => 'BAC Approved PR',
        'pmu' => 'PMU',
        'create' => 'Create',
        'edit' => 'Edit',
        'view' => 'View',
        'pmr-cat-a' => 'PMR Category A',
        'pmr-cat-b' => 'PMR Category B',
        'bac' => 'BAC',
        'prs-received' => 'PRs Received (A)',
        'prs-received-b' => 'PRs Received (B)',
        'procurement-status' => 'Procurement Status',
    ];

    /**
     * @param  array<string, string>  $labels
     * @return list<array{label: string, url: string}>
     */
    public static function forRoute(?string $routeName, array $labels = self::LABELS): array
    {
        if ($routeName === null || $routeName === '') {
            return [];
        }

        $segments = explode('.', $routeName);
        $last = count($segments) - 1;
        $path = '';
        $crumbs = [];

        foreach ($segments as $i => $segment) {
            $path .= ($i > 0 ? '.' : '').$segment;
            $isLast = $i === $last;

            if ($isLast && strtolower($segment) === 'index') {
                continue;
            }

            $parent = $isLast ? null : Route::getRoutes()->getByName($path.'.index');

            $crumbs[] = [
                'label' => $labels[$segment] ?? ucwords(str_replace(['-', '_'], ' ', $segment)),
                // Only parameterless parents can be linked (e.g. not /administrator/{resource}).
                'url' => $parent !== null && $parent->parameterNames() === [] ? route($path.'.index') : '#',
            ];
        }

        return $crumbs;
    }
}
