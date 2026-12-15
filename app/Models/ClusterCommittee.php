<?php

namespace App\Models;

use Database\Factories\ClusterCommitteeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['clustercommittee', 'slug', 'is_active'])]
class ClusterCommittee extends Model
{
    /** @use HasFactory<ClusterCommitteeFactory> */
    use HasFactory;

    /**
     * @return HasMany<Procurement, $this>
     */
    public function procurements(): HasMany
    {
        return $this->hasMany(Procurement::class, 'cluster_committees_id');
    }
}
