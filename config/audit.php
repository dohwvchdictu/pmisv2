<?php

use App\Services\CustomUserResolver;
use OwenIt\Auditing\Models\Audit;
use OwenIt\Auditing\Resolvers\IpAddressResolver;
use OwenIt\Auditing\Resolvers\UrlResolver;
use OwenIt\Auditing\Resolvers\UserAgentResolver;

/*
|--------------------------------------------------------------------------
| Auditing (owen-it/laravel-auditing), matching PMIS v1's effective behaviour
|--------------------------------------------------------------------------
|
| v1's config tried to switch off the IP/user-agent/URL resolvers under a
| `resolver` key the package never read, so v1 has always recorded them
| (all 25,593 audit rows have them). v2 records them too, so the shared
| `audits` table and the Audit Trail screen stay consistent.
|
*/

return [

    'enabled' => env('AUDITING_ENABLED', true),

    'implementation' => Audit::class,

    'user' => [
        'morph_prefix' => 'user',
        'guards' => [
            'web',
        ],
        'resolver' => CustomUserResolver::class,
    ],

    'resolvers' => [
        'ip_address' => IpAddressResolver::class,
        'user_agent' => UserAgentResolver::class,
        'url' => UrlResolver::class,
    ],

    'events' => [
        'created',
        'updated',
        'deleted',
        'restored',
    ],

    'strict' => false,

    'exclude' => [],

    'empty_values' => true,

    'allowed_empty_values' => [
        'retrieved',
    ],

    'allowed_array_values' => false,

    // v1: audit created_at/updated_at changes as well.
    'timestamps' => true,

    'threshold' => 0,

    'driver' => 'database',

    'drivers' => [
        'database' => [
            'table' => 'audits',
            'connection' => null,
        ],
    ],

    'queue' => [
        'enable' => false,
        'connection' => 'sync',
        'queue' => 'default',
        'delay' => 0,
    ],

    // As v1: console commands (seeders, imports) are not audited.
    'console' => false,

];
