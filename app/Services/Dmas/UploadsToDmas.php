<?php

namespace App\Services\Dmas;

use App\Exceptions\DmasException;
use App\Support\Alert;
use Closure;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;

/** For controllers that save an uploaded PDF to DMAS and keep its link. */
trait UploadsToDmas
{
    /**
     * Upload $file to the DMAS path $path() returns and give back its link. A DMAS
     * failure saves nothing: it shows DMAS's message on the $field input.
     *
     * @param  Closure(): string  $path  built lazily, as naming can fail too
     */
    private function uploadToDmas(DmasClient $dmas, UploadedFile $file, string $field, Closure $path): string
    {
        try {
            return $dmas->upload($path(), (string) $file->get());
        } catch (DmasException $e) {
            Alert::error('Upload failed!', $e->getMessage());

            throw ValidationException::withMessages([$field => $e->getMessage()]);
        }
    }
}
