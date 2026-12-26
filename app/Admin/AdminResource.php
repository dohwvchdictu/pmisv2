<?php

namespace App\Admin;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/**
 * An admin resource ported from a PMIS v1 Filament Resource: same URL slug,
 * labels, form fields, table columns and Shield permission names.
 *
 * Permissions follow Shield: "{ability}_{entity}", e.g. view_any_b::a::c::type.
 */
final readonly class AdminResource
{
    public const string SYSTEM = '⚙️ Libraries';

    public const string ACCESS = '🔐 Access Control';

    public const string MONITORING = '📈 Monitoring';

    /**
     * @param  class-string<Model>  $model
     * @param  list<Field>  $fields
     * @param  list<Column>  $columns
     * @param  list<string>  $onlyRoles  Roles required on top of the permission (v1 hasAnyRole checks)
     * @param  string  $icon  Filament heroicon name, e.g. "heroicon-o-building-office"
     */
    public function __construct(
        public string $slug,
        public string $model,
        public string $entity,
        public string $singular,
        public string $plural,
        public string $icon,
        public string $group,
        public array $fields,
        public array $columns,
        public ?string $sectionTitle = null,
        public int $gridColumns = 2,
        public bool $canCreate = true,
        public array $onlyRoles = [],
    ) {}

    public function can(?User $user, string $ability): bool
    {
        if (! $user instanceof User) {
            return false;
        }

        // v1 canViewAny() overrides such as hasAnyRole(['super_admin']).
        if ($this->onlyRoles !== [] && ! $user->hasAnyRole($this->onlyRoles)) {
            return false;
        }

        return $user->can("{$ability}_{$this->entity}");
    }

    public function canViewAny(?User $user): bool
    {
        return $this->can($user, 'view_any');
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(?User $user = null): array
    {
        return [
            'slug' => $this->slug,
            'singular' => $this->singular,
            'plural' => $this->plural,
            'icon' => $this->icon,
            'sectionTitle' => $this->sectionTitle,
            'gridColumns' => $this->gridColumns,
            'fields' => array_map(fn (Field $f): array => $f->toArray(), $this->fields),
            'columns' => array_map(fn (Column $c): array => $c->toArray(), $this->columns),
            'abilities' => [
                'create' => $this->canCreate && $this->can($user, 'create'),
                'update' => $this->can($user, 'update'),
                'view' => $this->can($user, 'view'),
            ],
        ];
    }
}
