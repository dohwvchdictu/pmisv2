import { Link, usePage } from '@inertiajs/react';
import { Fragment } from 'react';
import { cn } from '@/lib/utils';

/**
 * PMIS v1 breadcrumb bar (components/partials/breadcrumb.blade.php), built on
 * the server from the route name (App\Support\Breadcrumbs).
 */
export function PmisBreadcrumb({ collapsed }: { collapsed: boolean }) {
    const crumbs = usePage().props.breadcrumbs ?? [];

    return (
        <div className="fixed inset-x-0 top-[124px] z-50 h-7">
            <div
                id="app-breadcrumb"
                className={cn(
                    'h-full bg-gray-50 px-2 transition-[padding-left] duration-[250ms] ease-in-out sm:px-2 lg:px-4 dark:bg-neutral-800',
                    collapsed ? 'lg:pl-[3.5rem]' : 'lg:pl-[12rem]',
                )}
            >
                <div className="flex h-full items-center">
                    <ol className="ms-3 flex items-center whitespace-nowrap">
                        {crumbs.map((crumb, index) => {
                            const isLast = index === crumbs.length - 1;
                            const className =
                                'hover:underline text-gray-800 dark:text-neutral-400';

                            return (
                                <li
                                    key={`${crumb.label}-${index}`}
                                    className={cn(
                                        'flex items-center text-xs text-gray-800 dark:text-neutral-400',
                                        isLast && 'font-semibold',
                                    )}
                                >
                                    {crumb.url === '#' ? (
                                        <a href="#" className={className}>
                                            {crumb.label}
                                        </a>
                                    ) : (
                                        <Link
                                            href={crumb.url}
                                            className={className}
                                        >
                                            {crumb.label}
                                        </Link>
                                    )}
                                    {!isLast && (
                                        <Fragment>
                                            <svg
                                                className="mx-3 size-2.5 shrink-0 overflow-visible text-gray-400 dark:text-neutral-500"
                                                width="16"
                                                height="16"
                                                viewBox="0 0 16 16"
                                                fill="none"
                                                xmlns="http://www.w3.org/2000/svg"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    d="M5 1L10.6869 7.16086C10.8637 7.35239 10.8637 7.64761 10.6869 7.83914L5 14"
                                                    stroke="currentColor"
                                                    strokeWidth="2"
                                                    strokeLinecap="round"
                                                />
                                            </svg>
                                        </Fragment>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>
        </div>
    );
}
