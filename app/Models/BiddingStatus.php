<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;

#[Fillable([
    'name',
    'is_active',
])]
#[Table(name: 'bidding_status')]
class BiddingStatus extends Model
{
    /**
     * @return array<string, string>
     */
    #[\Override]
    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }
}
