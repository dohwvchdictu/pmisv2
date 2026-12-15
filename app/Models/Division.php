<?php

namespace App\Models;

use Database\Factories\DivisionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'divisions',
    'abbreviation',
    'slug',
    'is_active',
])]
class Division extends Model
{
    /** @use HasFactory<DivisionFactory> */
    use HasFactory;

    /**
     * Get all procurements for this division
     *
     * @return HasMany<Procurement, $this>
     */
    public function procurements(): HasMany
    {
        return $this->hasMany(Procurement::class, 'divisions_id');
    }

    /**
     * Get count of active procurements
     *
     * @return HasMany<Procurement, $this>
     */
    public function activeProcurements(): HasMany
    {
        return $this->procurements()
            ->whereHas('prLotPrstages', function (\Illuminate\Contracts\Database\Query\Builder $q): void {
                $q->whereHas('procurementStage', function (\Illuminate\Contracts\Database\Query\Builder $sq): void {
                    $sq->where('procurementstage', 'not like', '%completed%')
                        ->where('procurementstage', 'not like', '%delivered%')
                        ->where('procurementstage', 'not like', '%closed%');
                });
            });
    }

    /**
     * Scope to get only active divisions
     *
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    #[Scope]
    protected function active(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }
}
