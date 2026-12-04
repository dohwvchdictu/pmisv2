import { router, useForm } from '@inertiajs/react';
import { Columns3, Eye, Pencil, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AdminPage } from '@/components/admin/admin-page';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import {
    PmisInput,
    PmisTextarea,
    PmisToggle,
} from '@/components/pmis/forms/pmis-fields';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';

type FieldDef = {
    name: string;
    label: string;
    type: 'text' | 'email' | 'tel' | 'textarea' | 'toggle' | 'select' | 'slug';
    required: boolean;
    maxLength: number | null;
    default: unknown;
    slugFrom: string | null;
    wide: boolean;
    helperText: string | null;
    placeholder: string | null;
    section: string | null;
    rows: number;
};

type ColumnDef = {
    key: string;
    label: string;
    type: 'text' | 'boolean' | 'datetime' | 'count';
    searchable: boolean;
    sortable: boolean;
    hiddenByDefault: boolean;
};

type ResourceDef = {
    slug: string;
    singular: string;
    plural: string;
    icon: string;
    sectionTitle: string | null;
    gridColumns: number;
    fields: FieldDef[];
    columns: ColumnDef[];
    abilities: { create: boolean; update: boolean; view: boolean };
};

type Row = Record<string, string | number | boolean | null> & {
    id: number | string;
};
type Values = Record<string, string | number | boolean | null>;

type Props = {
    resource: ResourceDef;
    records: Paginated<Row>;
    table: TableState;
    activeFilter: boolean;
    defaults: Values;
    options: Record<string, { value: number | string; label: string }[]>;
    dialog: {
        mode: 'edit' | 'view';
        id: number | string;
        title: string;
        values: Values;
    } | null;
};

/** Laravel's Str::slug for the live preview (the server slugs again on save). */
function slugify(value: string): string {
    return value
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function columnsStorageKey(slug: string): string {
    return `admin-columns:${slug}`;
}

/**
 * One page per admin table (ported from a v1 Filament resource): searchable,
 * sortable server-side list; create / edit / view in a dialog.
 */
export default function ResourceIndex({
    resource,
    records,
    table,
    activeFilter,
    defaults,
    options,
    dialog,
}: Props) {
    const [creating, setCreating] = useState(false);

    // v1's /{slug}/create URL redirects here with ?create=1.
    useEffect(() => {
        if (
            resource.abilities.create &&
            new URLSearchParams(window.location.search).has('create')
        ) {
            setCreating(true);
        }
    }, [resource.abilities.create]);
    const [visible, setVisible] = useState<string[]>(() =>
        resource.columns.filter((c) => !c.hiddenByDefault).map((c) => c.key),
    );

    // Remember which optional columns (created/updated at) are shown.
    useEffect(() => {
        try {
            const saved = localStorage.getItem(
                columnsStorageKey(resource.slug),
            );
            if (saved) {
                setVisible(JSON.parse(saved) as string[]);
            }
        } catch {
            // Ignore unreadable preferences.
        }
    }, [resource.slug]);

    const toggleColumn = (key: string) =>
        setVisible((current) => {
            const next = current.includes(key)
                ? current.filter((k) => k !== key)
                : [...current, key];
            localStorage.setItem(
                columnsStorageKey(resource.slug),
                JSON.stringify(next),
            );

            return next;
        });

    const columns = useMemo<DataTableColumn<Row>[]>(() => {
        const dataColumns: DataTableColumn<Row>[] = resource.columns
            .filter((column) => visible.includes(column.key))
            .map((column) => ({
                id: column.key,
                accessorKey: column.key,
                header: column.label,
                enableSorting: column.sortable,
                cell: ({ row }) => {
                    const value = row.original[column.key];

                    if (column.type === 'count') {
                        return (
                            <span className="inline-flex min-w-7 justify-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums dark:bg-emerald-500/15 dark:text-emerald-300">
                                {Number(value ?? 0).toLocaleString()}
                            </span>
                        );
                    }

                    if (column.type === 'boolean') {
                        return value ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300">
                                <span className="size-1.5 rounded-full bg-emerald-500" />
                                Active
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 ring-1 ring-gray-500/15 dark:bg-neutral-600 dark:text-neutral-200">
                                <span className="size-1.5 rounded-full bg-gray-400" />
                                Inactive
                            </span>
                        );
                    }

                    return value === null ||
                        value === undefined ||
                        value === '' ? (
                        <span className="text-gray-400">—</span>
                    ) : (
                        String(value)
                    );
                },
            }));

        return [
            ...dataColumns,
            {
                id: '__actions',
                header: '',
                cell: ({ row }) => (
                    <div className="flex justify-end gap-1">
                        {resource.abilities.view && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className={ROW_ACTION}
                                onClick={() =>
                                    openDialog('view', row.original.id)
                                }
                                aria-label="View"
                                title="View"
                            >
                                <Eye className="size-4" />
                            </Button>
                        )}
                        {resource.abilities.update && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className={ROW_ACTION}
                                onClick={() =>
                                    openDialog('edit', row.original.id)
                                }
                                aria-label="Edit"
                                title="Edit"
                            >
                                <Pencil className="size-4" />
                            </Button>
                        )}
                    </div>
                ),
            },
        ];
    }, [resource, visible]);

    const optionalColumns = resource.columns.filter((c) => c.hiddenByDefault);

    return (
        <AdminPage
            title={resource.plural}
            actions={
                <>
                    {optionalColumns.length > 0 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline">
                                    <Columns3 className="size-4" />
                                    Columns
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuLabel>
                                    Show columns
                                </DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {resource.columns.map((column) => (
                                    <DropdownMenuCheckboxItem
                                        key={column.key}
                                        checked={visible.includes(column.key)}
                                        onCheckedChange={() =>
                                            toggleColumn(column.key)
                                        }
                                        onSelect={(e) => e.preventDefault()}
                                    >
                                        {column.label}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {resource.abilities.create && (
                        <Button onClick={() => setCreating(true)}>
                            <Plus className="size-4" />
                            New {resource.singular}
                        </Button>
                    )}
                </>
            }
        >
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5 dark:border-neutral-600 dark:bg-neutral-700">
                <DataTable
                    columns={columns}
                    rows={records}
                    state={table}
                    only={['records', 'table']}
                    searchPlaceholder={`Search ${resource.plural.toLowerCase()}...`}
                    getRowId={(row) => String(row.id)}
                    toolbar={
                        activeFilter
                            ? ({ state, setFilter }) => (
                                  <Select
                                      value={state.filter.is_active ?? ALL}
                                      onValueChange={(value) =>
                                          setFilter(
                                              'is_active',
                                              value === ALL ? null : value,
                                          )
                                      }
                                  >
                                      <SelectTrigger
                                          className="w-[150px]"
                                          aria-label="Active filter"
                                      >
                                          <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                          <SelectItem value={ALL}>
                                              All records
                                          </SelectItem>
                                          <SelectItem value="1">
                                              Active only
                                          </SelectItem>
                                          <SelectItem value="0">
                                              Inactive only
                                          </SelectItem>
                                      </SelectContent>
                                  </Select>
                              )
                            : undefined
                    }
                />
            </div>

            {creating && (
                <RecordDialog
                    resource={resource}
                    options={options}
                    mode="create"
                    title={`New ${resource.singular}`}
                    initial={defaults}
                    onClose={() => setCreating(false)}
                />
            )}

            {dialog && (
                <RecordDialog
                    key={`${dialog.mode}-${dialog.id}`}
                    resource={resource}
                    options={options}
                    mode={dialog.mode}
                    id={dialog.id}
                    title={dialog.title}
                    initial={dialog.values}
                    onClose={() =>
                        router.get(
                            window.location.pathname,
                            withoutDialog(currentQuery()),
                            {
                                only: ['dialog'],
                                preserveState: true,
                                preserveScroll: true,
                                replace: true,
                            },
                        )
                    }
                />
            )}
        </AdminPage>
    );
}

const ALL = 'all';

const ROW_ACTION =
    'size-8 text-gray-500 hover:bg-emerald-50 hover:text-emerald-700 dark:text-neutral-300 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300';

function openDialog(mode: 'edit' | 'view', id: number | string): void {
    router.get(
        window.location.pathname,
        { ...withoutDialog(currentQuery()), [mode]: id },
        { only: ['dialog'], preserveState: true, preserveScroll: true },
    );
}

function currentQuery(): Record<string, string> {
    return Object.fromEntries(new URLSearchParams(window.location.search));
}

function withoutDialog(query: Record<string, string>): Record<string, string> {
    const { edit: _edit, view: _view, create: _create, ...rest } = query;

    return rest;
}

function RecordDialog({
    resource,
    options,
    mode,
    id,
    title,
    initial,
    onClose,
}: {
    resource: ResourceDef;
    options: Props['options'];
    mode: 'create' | 'edit' | 'view';
    id?: number | string;
    title: string;
    initial: Values;
    onClose: () => void;
}) {
    const readOnly = mode === 'view';
    const form = useForm<Values>(initial);

    const set = (name: string, value: string | number | boolean | null) => {
        const changes: Values = { [name]: value };

        // v1: the slug follows its source field while creating.
        if (mode === 'create') {
            resource.fields
                .filter((f) => f.type === 'slug' && f.slugFrom === name)
                .forEach((f) => {
                    changes[f.name] = slugify(String(value ?? ''));
                });
        }

        form.setData((data) => ({ ...data, ...changes }));
    };

    const submit = () => {
        const url =
            mode === 'create'
                ? `/administrator/${resource.slug}`
                : `/administrator/${resource.slug}/${id}`;
        const options = { preserveScroll: true, onSuccess: () => onClose() };

        if (mode === 'create') {
            form.post(url, options);
        } else {
            form.put(url, options);
        }
    };

    const renderField = (field: FieldDef) => {
        const value = form.data[field.name];
        const error = form.errors[field.name];
        const span = field.wide ? 'sm:col-span-2' : 'col-span-1';

        if (field.type === 'toggle') {
            return (
                <PmisToggle
                    key={field.name}
                    id={field.name}
                    label={field.label}
                    checked={Boolean(value)}
                    onChange={(checked) => set(field.name, checked)}
                    viewOnly={readOnly}
                    colspan={span}
                    error={error}
                />
            );
        }

        if (field.type === 'select') {
            return (
                <PmisSelect
                    key={field.name}
                    id={field.name}
                    label={field.label}
                    value={(value as string | number | null) ?? null}
                    onChange={(selected) => set(field.name, selected)}
                    options={options[field.name] ?? []}
                    required={field.required}
                    viewOnly={readOnly}
                    colspan={span}
                    error={error}
                />
            );
        }

        if (field.type === 'textarea') {
            return (
                <PmisTextarea
                    key={field.name}
                    id={field.name}
                    label={field.label}
                    value={(value as string | null) ?? ''}
                    onChange={(text) => set(field.name, text)}
                    required={field.required}
                    viewOnly={readOnly}
                    maxLength={field.maxLength ?? undefined}
                    rows={field.rows}
                    placeholder={field.placeholder ?? undefined}
                    colspan={span}
                    error={error}
                />
            );
        }

        return (
            <PmisInput
                key={field.name}
                id={field.name}
                label={field.label}
                type={
                    field.type === 'email' || field.type === 'tel'
                        ? field.type
                        : 'text'
                }
                value={(value as string | number | null) ?? ''}
                onChange={(text) => set(field.name, text)}
                required={field.required}
                viewOnly={readOnly}
                // v1: the slug is generated and disabled.
                readOnly={field.type === 'slug'}
                maxLength={field.maxLength ?? undefined}
                helpText={
                    field.type === 'slug'
                        ? 'Generated from the name.'
                        : field.helperText
                }
                placeholder={field.placeholder ?? undefined}
                colspan={span}
                error={error}
            />
        );
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className={cn(
                    // Simple modal with an emerald accent on top.
                    'border-t-4 border-t-emerald-600 sm:max-w-2xl',
                    // Long forms scroll; short ones stay open so dropdown lists are not clipped.
                    resource.fields.length > 6 &&
                        'max-h-[90dvh] overflow-y-auto',
                )}
            >
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        {mode === 'create'
                            ? title
                            : `${resource.singular}: ${title}`}
                    </DialogTitle>
                    <DialogDescription>
                        {resource.sectionTitle ??
                            (readOnly
                                ? `Viewing this ${resource.singular.toLowerCase()}.`
                                : 'Fields marked * are required.')}
                    </DialogDescription>
                </DialogHeader>

                <form
                    id="resource-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                    className="space-y-6"
                >
                    {sections(resource.fields).map(({ heading, fields }) => (
                        <fieldset
                            key={heading ?? '__default'}
                            className="space-y-4"
                        >
                            {heading && (
                                <legend className="mb-3 w-full border-b border-emerald-100 pb-2 text-sm font-semibold text-emerald-700 dark:border-emerald-500/20 dark:text-emerald-300">
                                    {heading}
                                </legend>
                            )}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                {fields.map((field) => renderField(field))}
                            </div>
                        </fieldset>
                    ))}
                </form>

                <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 rounded-b-2xl border-t border-gray-100 bg-background px-6 py-4 dark:border-neutral-700">
                    <Button variant="outline" type="button" onClick={onClose}>
                        {readOnly ? 'Close' : 'Cancel'}
                    </Button>
                    {!readOnly && (
                        <Button
                            type="submit"
                            form="resource-form"
                            disabled={form.processing}
                        >
                            {mode === 'create' ? 'Save' : 'Save changes'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Groups fields by their v1 form section, keeping v1's field order. */
function sections(
    fields: FieldDef[],
): { heading: string | null; fields: FieldDef[] }[] {
    const groups: { heading: string | null; fields: FieldDef[] }[] = [];

    for (const field of fields) {
        const last = groups.at(-1);

        if (last && last.heading === field.section) {
            last.fields.push(field);
        } else {
            groups.push({ heading: field.section, fields: [field] });
        }
    }

    return groups;
}
