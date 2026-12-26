<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Database\Eloquent\Model;

/**
 * A lookup id picked on a form: an Active record, or one the edited record
 * already holds (it may have been deactivated since, and must still save).
 */
final readonly class ActiveOrSaved implements ValidationRule
{
    /**
     * @param  class-string<Model>  $model
     * @param  array<int, mixed>  $saved  ids the record already holds
     */
    public function __construct(private string $model, private array $saved = []) {}

    #[\Override]
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! self::allows($this->model, $value, $this->saved)) {
            $fail('The selected :attribute is inactive or does not exist.');
        }
    }

    /**
     * @param  class-string<Model>  $model
     * @param  array<int, mixed>  $saved
     */
    public static function allows(string $model, mixed $value, array $saved = []): bool
    {
        if (! is_numeric($value)) {
            return false;
        }

        $ids = array_map(intval(...), array_filter($saved, is_numeric(...)));

        return in_array((int) $value, $ids, true)
            || $model::query()->whereKey((int) $value)->where('is_active', true)->exists();
    }
}
