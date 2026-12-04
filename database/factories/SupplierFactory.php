<?php

namespace Database\Factories;

use App\Models\Supplier;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Supplier>
 */
class SupplierFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = rtrim(fake()->unique()->sentence(3), '.');

        return [
            'name' => $name,
            'tin' => fake()->numerify('###-###-###-000'),
            'address' => fake()->address(),
            'contact_person' => fake()->name(),
            'slug' => Str::slug($name),
            'is_active' => true,
        ];
    }
}
