<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\EmployeePhoto;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class EmployeePhotoController extends Controller
{
    /**
     * The signed-in user's cached HRIS photo (private; never a public URL).
     */
    public function __invoke(#[CurrentUser] User $user): StreamedResponse
    {
        abort_unless(EmployeePhoto::exists($user->hris_id), 404);

        $path = EmployeePhoto::path((int) $user->hris_id);
        $disk = Storage::disk(EmployeePhoto::DISK);

        return $disk->response($path, null, [
            'Content-Type' => $disk->mimeType($path) ?: 'image/jpeg',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }
}
