<?php

namespace App\Support;

/**
 * Every permission name PMIS uses, exactly as Filament Shield created them in
 * v1 (e.g. "view_any_b::a::c::approved::p::r"). The names must not change
 * while v1 and v2 share the database: roles are shared between both apps.
 *
 * v1 had 171: 28 resources x (view_any, view, create, update, delete, edit),
 * no edit_role, plus 4 extras. v2 adds view_activity_log.
 */
final class PermissionCatalog
{
    /** Shield resource slugs, one per v1 policy. */
    public const array RESOURCES = [
        'administrator',
        'audit',
        'b::a::c::approved::p::r',
        'b::a::c::type',
        'bidding::status',
        'category',
        'category::type',
        'cluster::committee',
        'dashboard',
        'division',
        'end::user',
        'fund::class',
        'fund::source',
        'fund::source::group',
        'mode::of::procurement',
        'permission',
        'pmu',
        'procurement',
        'procurement::stage',
        'province',
        'province::huc',
        'remarks',
        'role',
        'schedule::for::procurement',
        'supplier',
        'supply',
        'user',
        'venue::specific',
    ];

    public const array ABILITIES = ['view_any', 'view', 'create', 'update', 'delete', 'edit'];

    /** Shield never generated edit_role in v1. */
    public const array EXCLUDED = ['edit_role'];

    public const array EXTRAS = [
        'delete_any_role',
        'view_reports',
        'view_bac_reports',
        'page_BulkEditProcurements',
        // v2: a PR's History (App\Support\ActivityLog).
        'view_activity_log',
    ];

    public const string SUPER_ADMIN = 'super_admin';

    public const string GUARD = 'web';

    /**
     * @return list<string>
     */
    public static function names(): array
    {
        $names = [];

        foreach (self::RESOURCES as $resource) {
            foreach (self::ABILITIES as $ability) {
                $name = "{$ability}_{$resource}";

                if (! in_array($name, self::EXCLUDED, true)) {
                    $names[] = $name;
                }
            }
        }

        $names = [...$names, ...self::EXTRAS];
        sort($names);

        return $names;
    }
}
