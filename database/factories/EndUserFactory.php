<?php

namespace Database\Factories;

use App\Models\EndUser;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<EndUser>
 */
class EndUserFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = rtrim(fake()->unique()->sentence(3), '.');

        return [
            'endusers' => $name,
            'slug' => Str::slug($name),
            'is_active' => true,
        ];
    }
}
