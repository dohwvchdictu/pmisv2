<?php

namespace App\Support\Mop;

use Exception;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * v1's try/catch around a Mode of Procurement save or forward: an unexpected
 * error is logged and shown as a toast ("Save Failed" / "Forward Failed"),
 * and the page keeps the user's input (user, 2026-12-10: follow v1,
 * module-wide).
 *
 * The error comes back as a validation error under SAVE or FORWARD, so
 * Inertia calls the page's onError (not onSuccess, which would reload the
 * rows) and `errorToast` shows v1's title.
 */
final class SaveFailure
{
    /** Error key for a failed save; the page titles it "Save Failed". */
    public const string SAVE = 'save_failed';

    /** Error key for a failed forward; the page titles it "Forward Failed". */
    public const string FORWARD = 'forward_failed';

    /** Error key for a failed Post Bulk Edit (Bulk Edit per Lot); the page titles it "Error!". */
    public const string POST_BULK = 'post_bulk_failed';

    /**
     * @template T
     *
     * @param  callable(): T  $work
     * @param  string|null  $log  the log message (null: not logged, as v1's Post Bulk Edit)
     * @param  array<string, mixed>  $context  logged with the error (v1 logged the procID)
     * @param  bool  $withError  append the error's own text to $message (v1's Post Bulk Edit)
     * @return T
     *
     * @throws ValidationException
     */
    public static function guard(callable $work, string $key, string $message, ?string $log, array $context = [], bool $withError = false): mixed
    {
        try {
            return $work();
        } catch (ValidationException $e) {
            throw $e;
        } catch (Exception $e) {
            if ($log !== null) {
                Log::error($log, [...$context, 'error' => $e->getMessage(), 'trace' => $e->getTraceAsString()]);
            }

            throw ValidationException::withMessages([$key => $message.($withError ? $e->getMessage() : '')]);
        }
    }
}
