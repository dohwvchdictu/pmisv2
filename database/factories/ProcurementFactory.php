<?php

namespace Database\Factories;

use App\Models\Procurement;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * PRs keyed like PMIS v1: procID = "BAC{pr_number}{YmdHis}".
 *
 * @extends Factory<Procurement>
 */
class ProcurementFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $prNumber = sprintf('%d-%04d', now()->year, fake()->unique()->numberBetween(1, 9999));

        return [
            'procID' => 'BAC'.$prNumber.now()->format('YmdHis'),
            'pr_number' => $prNumber,
            'procurement_type' => 'perLot',
            'procurement_program_project' => fake()->sentence(4),
            'date_receipt' => now()->toDateString(),
            'abc' => fake()->randomFloat(2, 10_000, 5_000_000),
        ];
    }

    public function perItem(): static
    {
        return $this->state(fn (): array => ['procurement_type' => 'perItem']);
    }
}
