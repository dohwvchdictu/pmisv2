<?php

namespace Database\Factories;

use App\Models\ClusterCommittee;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ClusterCommittee>
 */
class ClusterCommitteeFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = rtrim(fake()->unique()->sentence(3), '.');

        return [
            'clustercommittee' => $name,
            'slug' => Str::slug($name),
            'is_active' => true,
        ];
    }
}
