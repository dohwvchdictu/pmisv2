<?php

namespace App\Http\Controllers\Administrator;

use App\Exports\UsersExport;
use App\Http\Controllers\Controller;
use App\Http\Queries\UserIndexQuery;
use App\Models\User;
use App\Support\QueuedExports;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;

class UserExportController extends Controller
{
    /**
     * Queue an Excel export of the users table as currently filtered/sorted.
     */
    public function __invoke(Request $request): RedirectResponse
    {
        $query = $request->only(['filter', 'sort']);

        // Builds the same query as the table: rejects unknown filters/sorts (400).
        $rowCount = UserIndexQuery::make(Request::create('/', 'GET', $query))->count();

        /** @var User $user */
        $user = $request->user();

        QueuedExports::start(
            user: $user,
            type: 'users',
            baseName: 'users',
            query: $query,
            rowCount: $rowCount,
            makeExport: fn (int $exportId): UsersExport => new UsersExport($exportId, $query),
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => __('Export of :count users started. It will be ready on the Exports page.', ['count' => $rowCount]),
        ]);

        return to_route('exports.index');
    }
}
