/** Same cookie the server reads (DataTable::PER_PAGE_COOKIE). */
const ROWS_PER_PAGE_COOKIE = 'rows_per_page';

/** Keeps the picked page size for every list in this browser, for a year. */
export function rememberRowsPerPage(rows: number): void {
    document.cookie = `${ROWS_PER_PAGE_COOKIE}=${rows};path=/;max-age=${60 * 60 * 24 * 365};SameSite=Lax`;
}
