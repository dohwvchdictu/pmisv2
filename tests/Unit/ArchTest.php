<?php

use App\Exports\ProcurementStatusExport;
use App\Providers\TelescopeServiceProvider;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Maatwebsite\Excel\Concerns\FromQuery;

/*
|--------------------------------------------------------------------------
| Architecture rules
|--------------------------------------------------------------------------
| Fast, static checks on the code's structure (no database). They keep the
| conventions PMISv2 relies on as PMIS modules are ported.
*/

arch('PHP preset: no debugging or unsafe language functions')
    ->preset()->php();

arch('security preset')
    ->preset()->security();

// TelescopeServiceProvider is registered from AppServiceProvider on purpose:
// only in the local environment, so it can't be listed in bootstrap/providers.php.
arch('Laravel preset: framework conventions')
    ->preset()->laravel()
    ->ignoring(TelescopeServiceProvider::class);

arch('no debug helpers left in application code')
    ->expect(['dd', 'dump', 'ddd', 'ray', 'var_dump', 'print_r'])
    ->not->toBeUsed();

arch('env() is only read in config files')
    ->expect('env')
    ->toOnlyBeUsedIn('config');

arch('models are Eloquent models')
    ->expect('App\Models')
    ->toExtend(Model::class);

arch('list queries are *IndexQuery classes building a QueryBuilder')
    ->expect('App\Queries')
    ->toHaveSuffix('IndexQuery')
    ->toHaveMethod('make');

// ProcurementStatusExport needs every row before its totals and summary, so
// it is built whole by App\Jobs\StoreExport (QueuedExports::startWhole()).
arch('Excel exports are suffixed and query-based (chunked, queue-safe)')
    ->expect('App\Exports')
    ->toHaveSuffix('Export')
    ->toImplement(FromQuery::class)
    ->ignoring(ProcurementStatusExport::class);

arch('support helpers do not depend on HTTP controllers')
    ->expect('App\Support')
    ->not->toUse('App\Http\Controllers');

arch('controllers do not query the database directly')
    ->expect('App\Http\Controllers')
    ->not->toUse(DB::class);
