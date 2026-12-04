<?php

namespace App\Http\Controllers\Administrator;

use App\Http\Controllers\Controller;
use App\Http\Queries\UserIndexQuery;
use App\Http\Resources\UserResource;
use App\Support\DataTable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Role;

class UserController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('administrator/users/index', [
            'users' => fn () => UserResource::collection(
                DataTable::paginate(UserIndexQuery::make($request), $request),
            ),
            'table' => DataTable::state($request, UserIndexQuery::DEFAULT_SORT),
            // Static options: cached, and skipped on partial reloads of the table.
            'roles' => fn () => Cache::remember(
                'administrator.users.role-options',
                now()->addHour(),
                fn () => Role::query()->orderBy('name')->pluck('name')->all(),
            ),
        ]);
    }
}
