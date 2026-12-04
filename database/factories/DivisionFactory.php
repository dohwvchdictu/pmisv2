<?php

namespace Database\Factories;

use App\Models\Division;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Division>
 */
class DivisionFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = rtrim(fake()->unique()->sentence(3), '.');

        return [
            'divisions' => $name,
            'abbreviation' => strtoupper(fake()->unique()->lexify('???')),
            'slug' => Str::slug($name),
            'is_active' => true,
        ];
    }
}
