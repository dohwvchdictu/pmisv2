<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\Request;
use Spatie\QueryBuilder\QueryBuilder;

/**
 * Server-side table helpers shared by every list page.
 *
 * Query string contract (used by resources/js/components/data-table.tsx):
 *   ?filter[search]=...&filter[<name>]=...  whitelisted per query class
 *   ?sort=name | ?sort=-created_at           whitelisted per query class
 *   ?page=2&per_page=25
 */
class DataTable
{
    public const array PER_PAGE_OPTIONS = [10, 25, 50, 100];

    public const int DEFAULT_PER_PAGE = 25;

    /**
     * @param  list<int>  $options
     */
    public static function perPage(Request $request, array $options = self::PER_PAGE_OPTIONS, int $default = self::DEFAULT_PER_PAGE): int
    {
        $perPage = $request->integer('per_page', $default);

        return in_array($perPage, $options, true) ? $perPage : $default;
    }

    /**
     * @template TModel of \Illuminate\Database\Eloquent\Model
     *
     * @param  QueryBuilder<TModel>  $query
     * @return LengthAwarePaginator<int, TModel>
     */
    public static function paginate(QueryBuilder $query, Request $request): LengthAwarePaginator
    {
        return $query
            ->paginate(self::perPage($request), ['*'], 'page', max(1, $request->integer('page', 1)))
            ->withQueryString();
    }

    /**
     * The current table state, echoed back so the page can render controls.
     *
     * @param  list<int>  $options
     * @return array{filter: array<string, string>, sort: string|null, per_page: int, per_page_options: list<int>}
     */
    public static function state(Request $request, string $defaultSort, array $options = self::PER_PAGE_OPTIONS, int $default = self::DEFAULT_PER_PAGE): array
    {
        /** @var array<string, string> $filter */
        $filter = array_filter(
            (array) $request->query('filter', []),
            fn ($value): bool => is_string($value) && $value !== '',
        );

        return [
            'filter' => $filter,
            'sort' => $request->string('sort')->toString() ?: $defaultSort,
            'per_page' => self::perPage($request, $options, $default),
            'per_page_options' => $options,
        ];
    }
}
