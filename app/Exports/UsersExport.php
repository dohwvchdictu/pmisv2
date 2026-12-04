<?php

namespace App\Exports;

use App\Http\Queries\UserIndexQuery;
use App\Models\Export;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Maatwebsite\Excel\Concerns\Exportable;
use Maatwebsite\Excel\Concerns\FromQuery;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;
use Maatwebsite\Excel\Events\BeforeExport;
use Throwable;

/**
 * Queued users export. Runs the same SQL as the users table, in chunks
 * (config excel.exports.chunk_size), so large exports never time out.
 *
 * @implements WithMapping<User>
 */
class UsersExport implements FromQuery, WithEvents, WithHeadings, WithMapping
{
    use Exportable;

    /**
     * @param  array<string, mixed>  $query  The table's query string (filter, sort).
     */
    public function __construct(
        public readonly int $exportId,
        public readonly array $query,
    ) {}

    /**
     * @return Builder<User>
     */
    public function query(): Builder
    {
        return UserIndexQuery::make(Request::create('/', 'GET', $this->query))->getEloquentBuilder();
    }

    /**
     * @return list<string>
     */
    public function headings(): array
    {
        return ['ID', 'HRIS ID', 'Name', 'Email', 'Roles', 'Created'];
    }

    /**
     * @param  User  $user
     * @return list<mixed>
     */
    public function map($user): array
    {
        return [
            $user->id,
            $user->hris_id,
            $user->name,
            $user->email,
            $user->roles->pluck('name')->implode(', '),
            $user->created_at?->toDateString(),
        ];
    }

    /**
     * @return array<class-string, callable>
     */
    public function registerEvents(): array
    {
        return [
            BeforeExport::class => function (): void {
                Export::query()->whereKey($this->exportId)->update([
                    'status' => Export::PROCESSING,
                    'started_at' => now(),
                ]);
            },
        ];
    }

    public function failed(Throwable $exception): void
    {
        Export::query()->whereKey($this->exportId)->update([
            'status' => Export::FAILED,
            'error' => mb_substr($exception->getMessage(), 0, 1000),
            'finished_at' => now(),
        ]);

        report($exception);
    }
}
