<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class LoginPageController extends Controller
{
    /**
     * The login page at "/" (guests only; signed-in users go to the dashboard).
     */
    public function __invoke(Request $request): Response
    {
        return Inertia::render('auth/login', [
            'status' => $request->session()->get('status'),
            'error' => $request->session()->get('error'),
        ]);
    }
}
