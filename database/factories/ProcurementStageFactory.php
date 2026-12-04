<?php

namespace Database\Factories;

use App\Models\ProcurementStage;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ProcurementStage>
 */
class ProcurementStageFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = rtrim(fake()->unique()->sentence(3), '.');

        return [
            'procurementstage' => $name,
            'slug' => Str::slug($name),
            'is_active' => true,
        ];
    }
}
