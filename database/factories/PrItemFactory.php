<?php

namespace Database\Factories;

use App\Models\PrItem;
use App\Models\Procurement;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Items keyed like PMIS v1: prItemID = "{procID}-{n}".
 *
 * @extends Factory<PrItem>
 */
class PrItemFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $itemNo = fake()->unique()->numberBetween(1, 999);

        return [
            'procID' => Procurement::factory()->perItem(),
            'prItemID' => fn (array $attributes): string => $attributes['procID'].'-'.$itemNo,
            'item_no' => $itemNo,
            'description' => fake()->sentence(3),
            'amount' => fake()->randomFloat(2, 1_000, 500_000),
        ];
    }
}
