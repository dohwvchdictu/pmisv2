<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\RouteKey;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\Pivot;

#[Fillable([
    'ref_number',
    'status',
    'procurable_type',
])]
#[RouteKey('ref_number')]
class MopGroup extends Model
{
    /**
     * CORRECTED RELATIONSHIP
     *
     * We must specify the parent key ('id' on MopGroup) and
     * the related key ('procID' on Procurement) as the 5th and 6th arguments.
     *
     * @return BelongsToMany<Procurement, $this, Pivot>
     */
    public function procurements(): BelongsToMany
    {
        return $this->belongsToMany(
            Procurement::class,
            'mop_group_procurement', // pivot table
            'mop_group_id',          // foreign pivot key
            'procurement_id',        // related pivot key
            'id',                    // parent key (on MopGroup)
            'procID'                 // related key (on Procurement)
        );
    }

    /**
     * CORRECTED RELATIONSHIP
     *
     * We must specify the parent key ('id' on MopGroup) and
     * the related key ('prItemID' on PrItem) as the 5th and 6th arguments.
     *
     * @return BelongsToMany<PrItem, $this, Pivot>
     */
    public function prItems(): BelongsToMany
    {
        return $this->belongsToMany(
            PrItem::class,
            'mop_group_pr_item',     // pivot table
            'mop_group_id',          // foreign pivot key
            'pr_item_id',            // related pivot key
            'id',                    // parent key (on MopGroup)
            'prItemID'               // related key (on PrItem)
        );
    }
}
