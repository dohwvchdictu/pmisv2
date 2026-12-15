<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveItemPosts;
use App\Http\Controllers\Controller;
use App\Models\Procurement;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Update per Item, tab 2: v1 savePost() (each item's award details).
 */
class ItemPostController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, SaveItemPosts $save): RedirectResponse
    {
        $data = $request->validate([
            'posts' => ['present', 'array'],
            'posts.*' => ['array'],
        ]);

        /** @var array<string, array<string, mixed>> $posts */
        $posts = $data['posts'];
        Alert::show($save->handle($procurement, $posts));

        return back();
    }
}
