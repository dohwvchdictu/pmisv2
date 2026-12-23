import { Link, usePage } from '@inertiajs/react';
import { IconChevronRight as ChevronRight } from '@tabler/icons-react';
import { Fragment } from 'react';

/**
 * Route-based trail built on the server (App\Support\Breadcrumbs). A single
 * crumb would only repeat the page title, so the trail shows from two levels.
 */
export function PmisBreadcrumb() {
    const crumbs = usePage().props.breadcrumbs ?? [];

    if (crumbs.length <= 1) {
        return null;
    }

    return (
        <nav aria-label="Breadcrumb">
            <ol className="flex min-w-0 items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
                {crumbs.map((crumb, index) => {
                    const last = index === crumbs.length - 1;

                    return (
                        <Fragment key={`${crumb.label}-${index}`}>
                            {index > 0 && (
                                <ChevronRight
                                    className="size-3.5 shrink-0"
                                    aria-hidden="true"
                                />
                            )}
                            <li
                                className={
                                    last
                                        ? 'truncate font-semibold text-foreground'
                                        : undefined
                                }
                                aria-current={last ? 'page' : undefined}
                            >
                                {crumb.url === '#' || last ? (
                                    crumb.label
                                ) : (
                                    <Link
                                        href={crumb.url}
                                        className="hover:text-foreground"
                                    >
                                        {crumb.label}
                                    </Link>
                                )}
                            </li>
                        </Fragment>
                    );
                })}
            </ol>
        </nav>
    );
}
