<?php

namespace Database\Factories;

use App\Models\ModeOfProcurement;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ModeOfProcurement>
 */
class ModeOfProcurementFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = rtrim(fake()->unique()->sentence(3), '.');

        return [
            'modeofprocurements' => $name,
            'slug' => Str::slug($name),
            'is_active' => true,
        ];
    }
}
