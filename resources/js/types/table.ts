/** Laravel resource collection of a LengthAwarePaginator. */
export type Paginated<T> = {
    data: T[];
    links: {
        first: string | null;
        last: string | null;
        prev: string | null;
        next: string | null;
    };
    meta: {
        current_page: number;
        from: number | null;
        last_page: number;
        path: string;
        per_page: number;
        to: number | null;
        total: number;
    };
};

/** Echoed by App\Support\DataTable::state(). */
export type TableState = {
    filter: Record<string, string>;
    sort: string | null;
    per_page: number;
    per_page_options: number[];
};
