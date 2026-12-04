import { Head, router } from '@inertiajs/react';
import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import Heading from '@/components/heading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { exportMethod, index } from '@/routes/administrator/users';
import type { Paginated, TableState } from '@/types';

type UserRow = {
    id: number;
    hris_id: number | null;
    name: string;
    email: string | null;
    roles: string[];
    created_at: string | null;
};

type Props = {
    users: Paginated<UserRow>;
    table: TableState;
    roles: string[];
};

const ALL_ROLES = '__all__';

const columns: DataTableColumn<UserRow>[] = [
    {
        accessorKey: 'name',
        header: 'Name',
        enableSorting: true,
        cell: ({ row }) => (
            <span className="font-medium">{row.original.name}</span>
        ),
    },
    {
        accessorKey: 'email',
        header: 'Email',
        enableSorting: true,
        cell: ({ row }) =>
            row.original.email ?? (
                <span className="text-muted-foreground">—</span>
            ),
    },
    {
        accessorKey: 'hris_id',
        header: 'HRIS ID',
        cell: ({ row }) =>
            row.original.hris_id ?? (
                <span className="text-muted-foreground">—</span>
            ),
    },
    {
        accessorKey: 'roles',
        header: 'Roles',
        cell: ({ row }) => (
            <div className="flex flex-wrap gap-1">
                {row.original.roles.map((role) => (
                    <Badge key={role} variant="secondary">
                        {role}
                    </Badge>
                ))}
            </div>
        ),
    },
    {
        accessorKey: 'created_at',
        header: 'Created',
        enableSorting: true,
    },
];

export default function UsersIndex({ users, table, roles }: Props) {
    const [exporting, setExporting] = useState(false);

    return (
        <>
            <Head title="Users" />

            <div className="space-y-6 p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <Heading
                        title="Users"
                        description="Filtering, sorting and paging run on the server."
                    />
                    <Button
                        variant="outline"
                        disabled={exporting}
                        onClick={() =>
                            router.post(
                                exportMethod.url(),
                                { filter: table.filter, sort: table.sort },
                                {
                                    onStart: () => setExporting(true),
                                    onFinish: () => setExporting(false),
                                },
                            )
                        }
                    >
                        {exporting ? <Spinner /> : <FileSpreadsheet />}
                        Export to Excel
                    </Button>
                </div>

                <DataTable
                    columns={columns}
                    rows={users}
                    state={table}
                    only={['users', 'table']}
                    searchPlaceholder="Search name or email..."
                    getRowId={(row) => String(row.id)}
                    toolbar={({ state, setFilter }) => (
                        <Select
                            value={state.filter.role ?? ALL_ROLES}
                            onValueChange={(value) =>
                                setFilter(
                                    'role',
                                    value === ALL_ROLES ? null : value,
                                )
                            }
                        >
                            <SelectTrigger className="w-[200px]">
                                <SelectValue placeholder="All roles" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL_ROLES}>
                                    All roles
                                </SelectItem>
                                {roles.map((role) => (
                                    <SelectItem key={role} value={role}>
                                        {role}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                />
            </div>
        </>
    );
}

UsersIndex.layout = {
    breadcrumbs: [
        {
            title: 'Users',
            href: index(),
        },
    ],
};
