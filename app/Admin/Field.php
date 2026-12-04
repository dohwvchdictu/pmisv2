<?php

namespace App\Admin;

/**
 * One form field of an admin resource, mirroring a Filament form component
 * from PMIS v1 (TextInput, Select, Toggle, Textarea): same name, label,
 * required/maxLength/unique rules.
 */
final readonly class Field
{
    /**
     * @param  'text'|'email'|'tel'|'textarea'|'toggle'|'select'|'slug'  $type
     * @param  array{model: class-string, label: string, where?: array<string, mixed>}|null  $relation  Select options source
     * @param  string|null  $slugFrom  For 'slug' fields: the field it is generated from (on create only)
     * @param  string|null  $section  Form section heading (v1 Section::make())
     */
    public function __construct(
        public string $name,
        public string $label,
        public string $type = 'text',
        public bool $required = false,
        public ?int $maxLength = 255,
        public bool $unique = false,
        public mixed $default = null,
        public ?array $relation = null,
        public ?string $slugFrom = null,
        public bool $wide = false,
        public ?string $helperText = null,
        public ?string $placeholder = null,
        public ?string $section = null,
        public int $rows = 3,
    ) {}

    public static function text(string $name, string $label, bool $required = false, ?int $maxLength = 255, bool $unique = false, ?string $placeholder = null, ?string $section = null): self
    {
        return new self($name, $label, 'text', $required, $maxLength, $unique, placeholder: $placeholder, section: $section);
    }

    /**
     * v1's slug pattern: generated from the name on create, disabled, required,
     * unique (ignoring the record).
     */
    public static function slug(string $from, string $label = 'Slug', ?string $section = null): self
    {
        return new self('slug', $label, 'slug', required: true, unique: true, slugFrom: $from, section: $section);
    }

    public static function toggle(string $label = 'Is active', ?string $section = null): self
    {
        return new self('is_active', $label, 'toggle', required: true, maxLength: null, default: true, section: $section);
    }

    /**
     * @param  class-string  $model
     * @param  array<string, mixed>  $where  Restrict the options (e.g. only active rows)
     */
    public static function belongsTo(string $name, string $label, string $model, string $titleColumn, bool $required = true, array $where = [], ?string $section = null): self
    {
        return new self($name, $label, 'select', $required, null, relation: ['model' => $model, 'label' => $titleColumn, 'where' => $where], section: $section);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'name' => $this->name,
            'label' => $this->label,
            'type' => $this->type,
            'required' => $this->required,
            'maxLength' => $this->maxLength,
            'default' => $this->default,
            'slugFrom' => $this->slugFrom,
            'wide' => $this->wide || in_array($this->type, ['textarea', 'toggle'], true),
            'helperText' => $this->helperText,
            'placeholder' => $this->placeholder,
            'section' => $this->section,
            'rows' => $this->rows,
        ];
    }
}
