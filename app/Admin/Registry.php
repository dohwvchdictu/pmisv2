<?php

namespace App\Admin;

use App\Models\BACType;
use App\Models\BiddingStatus;
use App\Models\Category;
use App\Models\CategoryType;
use App\Models\ClusterCommittee;
use App\Models\Division;
use App\Models\EndUser;
use App\Models\FundClass;
use App\Models\FundSource;
use App\Models\FundSourceGroup;
use App\Models\ModeOfProcurement;
use App\Models\ProcurementStage;
use App\Models\ProvinceHuc;
use App\Models\Remarks;
use App\Models\Supplier;
use App\Models\User;
use App\Models\VenueSpecific;
use App\Support\ActivityLog;
use App\Support\PermissionCatalog;
use Illuminate\Database\Eloquent\Model;
use Spatie\Permission\Models\Permission;

/**
 * PMIS v1's Filament admin resources (app/Filament/Resources), in v1's
 * sidebar order. URL slugs, labels, fields, rules and Shield permission
 * names are v1's; v1 quirks are noted in docs/v1-quirks.md.
 *
 * v1's "Supply" entry is not ported: it was an empty placeholder resource
 * (no form, no columns); Supply records are managed in the Supply module.
 */
final class Registry
{
    /** @var array<string, AdminResource>|null */
    private static ?array $resources = null;

    /**
     * @return array<string, AdminResource> keyed by URL slug
     */
    public static function all(): array
    {
        if (self::$resources !== null) {
            return self::$resources;
        }

        $list = [
            new AdminResource(
                slug: 'b-a-c-types', model: BACType::class, entity: 'b::a::c::type',
                singular: 'BAC Category', plural: 'BAC Categories', icon: 'heroicon-o-clipboard-document',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('name', 'Name', required: true),
                    Field::text('abbreviation', 'Abbreviation', required: true, maxLength: 10, unique: true),
                    // v1: optional, editable, nothing generates it.
                    new Field('slug', 'Slug', 'text', unique: true, helperText: 'Optional'),
                    Field::toggle('Active'),
                ],
                columns: [
                    Column::text('abbreviation', 'Abbreviation', sortable: true),
                    Column::text('name', 'Name', sortable: true),
                    Column::text('slug', 'Slug', searchable: false),
                    Column::boolean('Active'),
                    Column::datetime('created_at', 'Created', hidden: false),
                ],
            ),
            new AdminResource(
                slug: 'categories', model: Category::class, entity: 'category',
                singular: 'Category', plural: 'Categories', icon: 'heroicon-o-inbox-stack',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('category', 'Category Name', required: true),
                    Field::slug('category'),
                    Field::belongsTo('category_type_id', 'Category Type', CategoryType::class, 'category_type'),
                    Field::belongsTo('bac_type_id', 'BAC Type', BACType::class, 'name'),
                    Field::toggle('Active Status'),
                ],
                columns: [
                    Column::text('category', 'Category'),
                    Column::text('categoryType.category_type', 'Category Type'),
                    Column::text('bacType.abbreviation', 'BAC Type'),
                    Column::text('slug', 'Slug'),
                    Column::boolean(),
                    ...Column::timestamps('Created At', 'Updated At'),
                ], sectionTitle: 'Category Details',
            ),
            self::simple('category-types', CategoryType::class, 'category::type', 'Category Type', 'Category Types',
                'heroicon-o-clipboard-document-list', 'category_type', 'Category Type', 'Category Type',
                toggleLabel: 'Active Status', section: 'Category Type Details', timestamps: ['Created At', 'Updated At']),
            self::simple('cluster-committees', ClusterCommittee::class, 'cluster::committee', 'Cluster Committee', 'Cluster Committees',
                'heroicon-o-rectangle-stack', 'clustercommittee', 'Cluster/Committee', 'Cluster/Committee'),
            new AdminResource(
                slug: 'divisions', model: Division::class, entity: 'division',
                singular: 'Division', plural: 'Divisions', icon: 'heroicon-o-building-office',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('divisions', 'Division', required: true),
                    Field::text('abbreviation', 'Abbreviation', maxLength: 50),
                    Field::slug('divisions'),
                    Field::toggle(),
                ],
                columns: [
                    Column::text('divisions', 'Division'),
                    Column::text('abbreviation', 'Abbreviation'),
                    Column::text('slug', 'Slug'),
                    Column::boolean(),
                    ...Column::timestamps(),
                ],
            ),
            self::simple('end-users', EndUser::class, 'end::user', 'End User', 'End Users',
                'heroicon-o-user', 'endusers', 'Name', 'End User'),
            new AdminResource(
                slug: 'fund-source-groups', model: FundSourceGroup::class, entity: 'fund::source::group',
                singular: 'Fund Source Group', plural: 'Fund Source Groups', icon: 'heroicon-o-folder-open',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('name', 'Fund Source Group', required: true),
                    Field::slug('name'),
                    Field::toggle(),
                ],
                columns: [
                    Column::text('name', 'Fund Source Group'),
                    Column::text('slug', 'Slug'),
                    Column::boolean(),
                    Column::count('fundSources', 'Fund Sources'),
                    ...Column::timestamps(),
                ],
            ),
            new AdminResource(
                slug: 'fund-sources', model: FundSource::class, entity: 'fund::source',
                singular: 'Fund Source', plural: 'Fund Sources', icon: 'heroicon-o-building-library',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('fundsources', 'Fund Source', required: true),
                    Field::slug('fundsources'),
                    // v1: optional.
                    Field::belongsTo('fund_source_group_id', 'Fund Source Group', FundSourceGroup::class, 'name', required: false),
                    Field::toggle(),
                ],
                columns: [
                    Column::text('fundsources', 'Fund Source'),
                    Column::text('fundSourceGroup.name', 'Fund Source Group'),
                    Column::text('slug', 'Slug'),
                    Column::boolean(),
                    ...Column::timestamps(),
                ],
            ),
            self::simple('mode-of-procurements', ModeOfProcurement::class, 'mode::of::procurement', 'Mode of Procurement', 'Mode of Procurements',
                'heroicon-o-inbox-arrow-down', 'modeofprocurements', 'Mode of Procurements', 'Mode of Procurements'),
            self::simple('procurement-stages', ProcurementStage::class, 'procurement::stage', 'Procurement Stage', 'Procurement Stages',
                'heroicon-o-square-3-stack-3d', 'procurementstage', 'Procurement Stage', 'Procurement Stage'),
            new AdminResource(
                slug: 'province-hucs', model: ProvinceHuc::class, entity: 'province::huc',
                singular: 'Province / HUC', plural: 'Provinces / HUCs', icon: 'heroicon-o-map',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('province_huc', 'Province / HUC Name', required: true),
                    Field::slug('province_huc'),
                    Field::toggle('Active Status'),
                ],
                columns: [
                    Column::text('province_huc', 'Province / HUC', sortable: true),
                    Column::text('slug', 'Slug', sortable: true, hidden: true),
                    Column::boolean('Active'),
                    ...Column::timestamps('Created At', 'Updated At'),
                ], sectionTitle: 'Province / HUC Details',
            ),
            self::simple('remarks', Remarks::class, 'remarks', 'Remark', 'Remarks',
                'heroicon-o-chat-bubble-left-ellipsis', 'remarks', 'Remarks', 'Remarks'),
            self::simple('fund-classes', FundClass::class, 'fund::class', 'Fund Class', 'Fund Classes',
                'heroicon-o-banknotes', 'name', 'Name', 'Name'),
            new AdminResource(
                slug: 'suppliers', model: Supplier::class, entity: 'supplier',
                singular: 'Supplier', plural: 'Suppliers', icon: 'heroicon-o-truck',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('name', 'Name', required: true, section: 'Basic Information'),
                    Field::slug('name', section: 'Basic Information'),
                    Field::text('tin', 'TIN', placeholder: '123-456-789-000', section: 'Basic Information'),
                    Field::toggle(section: 'Basic Information'),
                    new Field('email', 'Email', 'email', placeholder: 'supplier@example.com', section: 'Contact Information'),
                    Field::text('contact_person', 'Contact person', placeholder: 'John Doe', section: 'Contact Information'),
                    new Field('mobile', 'Mobile Number', 'tel', placeholder: '+63 912 345 6789', section: 'Contact Information'),
                    new Field('telephone', 'Telephone Number', 'tel', placeholder: '(033) 123-4567', section: 'Contact Information'),
                    new Field('address', 'Address', 'textarea', maxLength: 500, placeholder: 'Complete address', section: 'Contact Information'),
                    new Field('remarks', 'Remarks', 'textarea', maxLength: 1000, placeholder: 'Additional notes or remarks', section: 'Contact Information'),
                ],
                columns: [
                    Column::text('name', 'Name', sortable: true),
                    Column::text('email', 'Email'),
                    Column::text('mobile', 'Mobile'),
                    Column::text('contact_person', 'Contact Person', hidden: true),
                    Column::boolean(sortable: true),
                    ...Column::timestamps(),
                ],
            ),
            new AdminResource(
                slug: 'venue-specifics', model: VenueSpecific::class, entity: 'venue::specific',
                singular: 'Venue Specific', plural: 'Venue Specific', icon: 'heroicon-o-map-pin',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('name', 'Venue Name', required: true),
                    Field::slug('name'),
                    Field::toggle('Active Status'),
                ],
                columns: [
                    Column::text('name', 'Venue', sortable: true),
                    Column::text('slug', 'Slug', sortable: true, hidden: true),
                    Column::boolean('Active'),
                    ...Column::timestamps('Created At', 'Updated At'),
                ], sectionTitle: 'Venue Specific Details',
            ),
            new AdminResource(
                slug: 'bidding-statuses', model: BiddingStatus::class, entity: 'bidding::status',
                singular: 'Bidding Status', plural: 'Bidding Statuses', icon: 'heroicon-o-tag',
                group: AdminResource::SYSTEM,
                fields: [
                    Field::text('name', 'Name', required: true, unique: true),
                    Field::toggle(),
                ],
                columns: [
                    Column::text('name', 'Name', sortable: true),
                    Column::boolean(),
                    Column::datetime('created_at', 'Created at'),
                ],
            ),
            // v1 PermissionResource: shown under Access Control with Users and Roles
            // (the user's choice; v1 listed it under Libraries), super_admin
            // only (canViewAny: hasAnyRole(['super_admin'])). The guard is always
            // "web" (spatie's default for new permissions); no delete.
            new AdminResource(
                slug: 'permissions', model: Permission::class, entity: 'permission',
                singular: 'Permission', plural: 'Permissions', icon: 'heroicon-o-key',
                group: AdminResource::ACCESS,
                fields: [
                    Field::text('name', 'Name', required: true, unique: true),
                ],
                columns: [
                    Column::text('name', 'Name', sortable: true),
                    Column::text('guard_name', 'Guard name', searchable: false),
                ],
                onlyRoles: [PermissionCatalog::SUPER_ADMIN],
            ),
        ];

        $resources = [];
        foreach ($list as $resource) {
            $resources[$resource->slug] = $resource;
        }

        return self::$resources = $resources;
    }

    public static function find(string $slug): ?AdminResource
    {
        return self::all()[$slug] ?? null;
    }

    /**
     * The admin menu, filtered by permission (v1: canViewAny()): Libraries (the
     * lookup tables), Access Control and Monitoring. v1 had the last two inside
     * "Settings". Users needs view_any_user; Roles, Permissions and Audit Trail
     * were effectively super_admin-only in v1 and stay so.
     *
     * @return list<array{label: string, items: list<array{label: string, href: string, icon: string}>}>
     */
    public static function navigation(User $user): array
    {
        $libraries = [];
        $accessTables = [];
        foreach (self::all() as $resource) {
            if ($resource->canViewAny($user)) {
                $item = ['label' => $resource->plural, 'href' => "/administrator/{$resource->slug}", 'icon' => $resource->icon];

                if ($resource->group === AdminResource::ACCESS) {
                    $accessTables[] = $item;
                } else {
                    $libraries[] = $item;
                }
            }
        }

        $access = [];
        if ($user->can('view_any_user')) {
            $access[] = ['label' => 'Users', 'href' => '/administrator/users', 'icon' => 'heroicon-o-user-group'];
        }
        if (self::canViewRoles($user)) {
            $access[] = ['label' => 'Roles', 'href' => '/administrator/shield/roles', 'icon' => 'heroicon-o-lock-closed'];
        }
        // Access tables from the registry (Permissions), after Users and Roles.
        $access = [...$access, ...$accessTables];

        $monitoring = [];
        if (self::canViewAudits($user)) {
            $monitoring[] = ['label' => 'Audit Trail', 'href' => '/administrator/audits', 'icon' => 'heroicon-o-clipboard-document-list'];
        }
        if ($user->can(ActivityLog::PERMISSION)) {
            $monitoring[] = ['label' => 'Activity Log', 'href' => '/administrator/activity-log', 'icon' => 'heroicon-o-clock'];
        }
        if ($user->isSuperAdmin()) {
            $monitoring[] = ['label' => 'System Health', 'href' => '/administrator/system', 'icon' => 'heroicon-o-shield-check'];
        }

        return array_values(array_filter([
            ['label' => AdminResource::SYSTEM, 'items' => $libraries],
            ['label' => AdminResource::ACCESS, 'items' => $access],
            ['label' => AdminResource::MONITORING, 'items' => $monitoring],
        ], fn (array $group): bool => $group['items'] !== []));
    }

    /**
     * v1 RoleResource::canViewAny(): hasAnyRole(['super_admin', 'BAC ADMIN']).
     * Role names match exactly, so the "BAC Admin" role does not qualify (as in v1).
     */
    public static function canViewRoles(User $user): bool
    {
        return $user->hasAnyRole([PermissionCatalog::SUPER_ADMIN, 'BAC ADMIN']);
    }

    /**
     * v1 AuditResource::canViewAny(): hasRole('super_admin') || hasRole('Admin').
     * There is no "Admin" role, so in practice super admins only (as in v1).
     */
    public static function canViewAudits(User $user): bool
    {
        return $user->hasAnyRole([PermissionCatalog::SUPER_ADMIN, 'Admin']);
    }

    /**
     * The common v1 lookup: name (generates the slug), slug, active toggle.
     *
     * @param  class-string<Model>  $model
     * @param  array{0: string, 1: string}  $timestamps
     */
    private static function simple(
        string $slug, string $model, string $entity, string $singular, string $plural, string $icon,
        string $nameField, string $fieldLabel, string $columnLabel,
        string $toggleLabel = 'Is active', ?string $section = null, array $timestamps = ['Created at', 'Updated at'],
    ): AdminResource {
        return new AdminResource(
            slug: $slug, model: $model, entity: $entity, singular: $singular, plural: $plural, icon: $icon,
            group: AdminResource::SYSTEM,
            fields: [
                Field::text($nameField, $fieldLabel, required: true),
                Field::slug($nameField),
                Field::toggle($toggleLabel),
            ],
            columns: [
                Column::text($nameField, $columnLabel),
                Column::text('slug', 'Slug'),
                Column::boolean(),
                ...Column::timestamps($timestamps[0], $timestamps[1]),
            ], sectionTitle: $section,
        );
    }
}
