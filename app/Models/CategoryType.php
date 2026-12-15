<?php

namespace App\Models;

use Database\Factories\CategoryTypeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['category_type', 'slug', 'is_active'])]
class CategoryType extends Model
{
    /** @use HasFactory<CategoryTypeFactory> */
    use HasFactory;

    /**
     * @return HasMany<Category, $this>
     */
    public function category(): HasMany
    {
        return $this->hasMany(Category::class);
    }

    /**
     * @return HasMany<Procurement, $this>
     */
    public function procurements(): HasMany
    {
        return $this->hasMany(Procurement::class);
    }
}
