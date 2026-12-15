<?php

namespace App\Admin;

use App\Support\PermissionCatalog;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;

/**
 * The permission checkboxes of v1's Shield role form, built from the stored
 * permissions: "Resources" (one section per Shield entity, e.g.
 * view_any_division -> Division > View Any), "Pages" (page_*) and
 * "Custom Permissions" (anything else, e.g. view_reports).
 */
final class RoleMatrix
{
    /** Section titles for entities that are not admin lookup tables. */
    private const array LABELS = [
        'administrator' => 'Administrator',
        'audit' => 'Audit',
        'b::a::c::approved::p::r' => 'BAC Approved PR',
        'dashboard' => 'Dashboard',
        'permission' => 'Permission',
        'pmu' => 'PMU',
        'procurement' => 'Procurement',
        'province' => 'Province',
        'role' => 'Role',
        'schedule::for::procurement' => 'Schedule For Procurement',
        'supply' => 'Supply',
        'user' => 'User',
    ];

    /** Shield's resource_permission_prefixes_labels (plus "edit"), in v1's order. */
    private const array PREFIXES = [
        'view' => 'View',
        'view_any' => 'View Any',
        'create' => 'Create',
        'edit' => 'Edit',
        'update' => 'Update',
        'delete' => 'Delete',
        'delete_any' => 'Delete Any',
    ];

    /**
     * @return array{
     *     resources: list<array{entity: string, label: string, permissions: list<array{name: string, label: string}>}>,
     *     pages: list<array{name: string, label: string}>,
     *     custom: list<array{name: string, label: string}>,
     * }
     */
    public static function build(): array
    {
        $names = Permission::query()->orderBy('name')->pluck('name')->all();

        // Longest entity first, so fund::source::group wins over fund::source.
        $entities = PermissionCatalog::RESOURCES;
        usort($entities, fn (string $a, string $b): int => strlen($b) <=> strlen($a));

        $resources = [];
        $pages = [];
        $custom = [];

        foreach ($names as $name) {
            if (str_starts_with($name, 'page_')) {
                $pages[] = ['name' => $name, 'label' => Str::headline(Str::after($name, 'page_'))];

                continue;
            }

            [$entity, $prefix] = self::split($name, $entities);

            if ($entity === null) {
                $custom[] = ['name' => $name, 'label' => Str::headline($name)];

                continue;
            }

            $resources[$entity][$prefix] = $name;
        }

        $sections = [];
        foreach ($resources as $entity => $byPrefix) {
            $sections[] = [
                'entity' => $entity,
                'label' => self::label($entity),
                'permissions' => self::ordered($byPrefix),
            ];
        }

        usort($sections, fn (array $a, array $b): int => strcasecmp($a['label'], $b['label']));

        return ['resources' => $sections, 'pages' => $pages, 'custom' => $custom];
    }

    /**
     * @param  list<string>  $entities  longest first
     * @return array{0: string|null, 1: string}
     */
    private static function split(string $name, array $entities): array
    {
        foreach ($entities as $entity) {
            $suffix = '_'.$entity;

            if (str_ends_with($name, $suffix)) {
                $prefix = substr($name, 0, -strlen($suffix));

                if ($prefix !== '') {
                    return [$entity, $prefix];
                }
            }
        }

        return [null, ''];
    }

    private static function label(string $entity): string
    {
        foreach (Registry::all() as $resource) {
            if ($resource->entity === $entity) {
                return $resource->singular;
            }
        }

        return self::LABELS[$entity] ?? Str::headline(str_replace('::', ' ', $entity));
    }

    /**
     * @param  array<string, string>  $byPrefix
     * @return list<array{name: string, label: string}>
     */
    private static function ordered(array $byPrefix): array
    {
        $ordered = [];
        foreach (self::PREFIXES as $prefix => $label) {
            if (isset($byPrefix[$prefix])) {
                $ordered[] = ['name' => $byPrefix[$prefix], 'label' => $label];
                unset($byPrefix[$prefix]);
            }
        }

        foreach ($byPrefix as $prefix => $name) {
            $ordered[] = ['name' => $name, 'label' => Str::headline($prefix)];
        }

        return $ordered;
    }
}
