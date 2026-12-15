<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\WithoutIncrementing;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['year', 'last_number'])]
#[WithoutIncrementing]
class PrCounter extends Model
{
    #[\Override]
    protected $primaryKey = 'year';

    #[\Override]
    protected $keyType = 'int';
}
