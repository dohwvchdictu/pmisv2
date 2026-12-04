<?php

namespace App\Http\Queries;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

/**
 * The users list: every filter and sort runs in SQL. Shared by the table
 * page and the Excel export so both always return the same rows.
 */
class UserIndexQuery
{
    public const string DEFAULT_SORT = 'name';

    /**
     * @return QueryBuilder<User>
     */
    public static function make(Request $request): QueryBuilder
    {
        $query = QueryBuilder::for(User::query()->with('roles:id,name'), $request)
            ->allowedFilters(
                AllowedFilter::callback('search', function (Builder $query, mixed $value): void {
                    $term = '%'.str_replace(['%', '_'], ['\%', '\_'], (string) $value).'%';

                    $query->where(fn (Builder $q) => $q
                        ->where('name', 'like', $term)
                        ->orWhere('email', 'like', $term));
                }),
                AllowedFilter::callback('role', function (Builder $query, mixed $value): void {
                    $query->whereHas('roles', fn (Builder $q) => $q->where('name', (string) $value));
                }),
            )
            ->allowedSorts('name', 'email', 'created_at')
            ->defaultSort(self::DEFAULT_SORT);

        // Tie-breaker after the requested sort: stable order across pages and export chunks.
        $query->getEloquentBuilder()->orderBy('users.id');

        return $query;
    }
}
