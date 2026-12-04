<?php

namespace App\Services;

use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Support\Facades\Auth;
use OwenIt\Auditing\Contracts\Auditable;
use OwenIt\Auditing\Contracts\UserResolver;

/**
 * The user recorded on audit rows: whoever is signed in on the web guard
 * (v1 also checked Filament and Sanctum guards, which v2 does not have).
 */
class CustomUserResolver implements UserResolver
{
    public static function resolve(?Auditable $auditable = null): ?Authenticatable
    {
        return Auth::guard('web')->user();
    }
}
