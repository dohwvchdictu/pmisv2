import { useForm, usePage } from '@inertiajs/react';
import {
    IconColumns3 as Columns3,
    IconEye as Eye,
    IconPencil as Pencil,
    IconPlus as Plus,
} from '@tabler/icons-react';
import { useEffect, useMemo, useState, useRef } from 'react';
import { AdminDialog } from '@/components/admin/admin-dialog';
import { focusFirstError } from '@/components/pmis/focus-first-error';
import { AdminPage } from '@/components/admin/admin-page';
import {
    ROW_ACTION,
    visitDialog,
    wantsCreate,
} from '@/components/admin/dialog-routing';
import { StatusBadge } from '@/components/pmis/status-badge';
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
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
    // ?create=1 (also v1's /{slug}/create URL, which redirects here).
    const { url } = usePage();
    const creating = resource.abilities.create && wantsCreate(url);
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
                            <StatusBadge
                                tone="emerald"
                                dot={false}
                                className="min-w-7 justify-center tabular-nums"
                            >
                                {Number(value ?? 0).toLocaleString()}
                            </StatusBadge>
                        );
                    }

                    if (column.type === 'boolean') {
                        return value ? (
                            <StatusBadge tone="emerald">Active</StatusBadge>
                        ) : (
                            <StatusBadge>Inactive</StatusBadge>
                        );
                    }

                    return value === null ||
                        value === undefined ||
                        value === '' ? (
                        <span className="text-muted-foreground">—</span>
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
                                    visitDialog({ view: row.original.id })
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
                                    visitDialog({ edit: row.original.id })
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
                        <Button onClick={() => visitDialog({ create: 1 })}>
                            <Plus className="size-4" />
                            New {resource.singular}
                        </Button>
                    )}
                </>
            }
        >
            <DataTable
                columns={columns}
                rows={records}
                state={table}
                only={['records', 'table']}
                searchPlaceholder={`Search ${resource.plural.toLowerCase()}...`}
                getRowId={(row) => String(row.id)}
                emptyAction={
                    resource.abilities.create ? (
                        <Button onClick={() => visitDialog({ create: 1 })}>
                            <Plus className="size-4" />
                            New {resource.singular}
                        </Button>
                    ) : undefined
                }
                toolbar={
                    activeFilter
                        ? ({ state, setFilter }) => (
                              <div
                                  role="group"
                                  aria-label="Active filter"
                                  className="inline-flex rounded-lg border bg-card p-0.5"
                              >
                                  {ACTIVE_FILTERS.map((option) => {
                                      const on =
                                          (state.filter.is_active ?? ALL) ===
                                          option.value;

                                      return (
                                          <button
                                              key={option.value}
                                              type="button"
                                              aria-pressed={on}
                                              onClick={() =>
                                                  setFilter(
                                                      'is_active',
                                                      option.value === ALL
                                                          ? null
                                                          : option.value,
                                                  )
                                              }
                                              className={cn(
                                                  'rounded-md px-3 py-1 text-sm font-medium transition-colors',
                                                  on
                                                      ? 'bg-primary text-primary-foreground'
                                                      : 'text-muted-foreground hover:bg-muted',
                                              )}
                                          >
                                              {option.label}
                                          </button>
                                      );
                                  })}
                              </div>
                          )
                        : undefined
                }
            />

            {creating && !dialog && (
                <RecordDialog
                    resource={resource}
                    options={options}
                    mode="create"
                    title={`New ${resource.singular}`}
                    initial={defaults}
                    onClose={() => visitDialog()}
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
                    onClose={() => visitDialog()}
                />
            )}
        </AdminPage>
    );
}

const ALL = 'all';

const ACTIVE_FILTERS = [
    { value: ALL, label: 'All' },
    { value: '1', label: 'Active' },
    { value: '0', label: 'Inactive' },
];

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
    const formRef = useRef<HTMLFormElement>(null);
    // Bumped by a failed save; the effect runs after the errors have rendered.
    const [errorRound, setErrorRound] = useState(0);
    useEffect(() => {
        if (errorRound > 0) {
            focusFirstError(formRef.current);
        }
    }, [errorRound]);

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
        const options = {
            preserveScroll: true,
            onSuccess: () => onClose(),
            onError: () => setErrorRound((n) => n + 1),
        };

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
        <AdminDialog
            title={mode === 'create' ? title : `${resource.singular}: ${title}`}
            description={
                resource.sectionTitle ??
                (readOnly
                    ? `Viewing this ${resource.singular.toLowerCase()}.`
                    : undefined)
            }
            mode={mode}
            formId="resource-form"
            processing={form.processing}
            scroll={resource.fields.length > 6}
            dirty={form.isDirty}
            onClose={onClose}
        >
            <form
                ref={formRef}
                id="resource-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                }}
                className="space-y-5"
            >
                {sections(resource.fields).map(({ heading, fields }) => (
                    <fieldset
                        key={heading ?? '__default'}
                        className="space-y-3"
                    >
                        {heading && (
                            <legend className="mb-3 w-full border-b border-emerald-100 pb-2 text-sm font-semibold text-emerald-700 dark:border-emerald-500/20 dark:text-emerald-300">
                                {heading}
                            </legend>
                        )}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {fields.map((field) => renderField(field))}
                        </div>
                    </fieldset>
                ))}
            </form>
        </AdminDialog>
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
