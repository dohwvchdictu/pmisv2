<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Read-only profile: names and emails are maintained in HRIS, and the users
 * table is shared with the live PMIS, so PMISv2 never edits them.
 */
class ProfileController extends Controller
{
    public function edit(#[CurrentUser] User $user): Response
    {
        return Inertia::render('settings/profile', [
            'profile' => [
                'name' => $user->name,
                'email' => $user->email,
                'hris_id' => $user->hris_id,
            ],
        ]);
    }
}
