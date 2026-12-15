<?php

namespace App\Admin;

use Illuminate\Support\Str;

/**
 * One table column of an admin resource, mirroring a Filament TextColumn or
 * IconColumn from PMIS v1. `path` may follow a relation ("bacType.abbreviation").
 * A 'count' column counts a relation (v1 ->counts('fundSources')).
 */
final readonly class Column
{
    /**
     * @param  'text'|'boolean'|'datetime'|'count'  $type
     */
    public function __construct(
        public string $path,
        public string $label,
        public string $type = 'text',
        public bool $searchable = false,
        public bool $sortable = false,
        public bool $hiddenByDefault = false,
    ) {}

    public static function text(string $path, string $label, bool $searchable = true, bool $sortable = false, bool $hidden = false): self
    {
        return new self($path, $label, 'text', $searchable, $sortable, $hidden);
    }

    public static function boolean(string $label = 'Is active', bool $sortable = false): self
    {
        return new self('is_active', $label, 'boolean', sortable: $sortable);
    }

    public static function count(string $relation, string $label): self
    {
        return new self($relation, $label, 'count', sortable: true);
    }

    public static function datetime(string $path, string $label, bool $hidden = true): self
    {
        return new self($path, $label, 'datetime', sortable: true, hiddenByDefault: $hidden);
    }

    /**
     * v1 "STD_TS": created_at / updated_at, dateTime, sortable, hidden by default.
     *
     * @return list<self>
     */
    public static function timestamps(string $created = 'Created at', string $updated = 'Updated at'): array
    {
        return [self::datetime('created_at', $created), self::datetime('updated_at', $updated)];
    }

    public function key(): string
    {
        return $this->type === 'count'
            ? $this->countAttribute()
            : str_replace('.', '__', $this->path);
    }

    /** Attribute Eloquent's withCount() adds, e.g. fundSources -> fund_sources_count. */
    public function countAttribute(): string
    {
        return Str::snake($this->path).'_count';
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'key' => $this->key(),
            'label' => $this->label,
            'type' => $this->type,
            'searchable' => $this->searchable,
            'sortable' => $this->sortable,
            'hiddenByDefault' => $this->hiddenByDefault,
        ];
    }
}
