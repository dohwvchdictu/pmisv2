<?php

namespace Database\Factories;

use App\Models\Remarks;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Remarks>
 */
class RemarksFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = rtrim(fake()->unique()->sentence(3), '.');

        return [
            'remarks' => $name,
            'slug' => Str::slug($name),
            'is_active' => true,
        ];
    }
}
