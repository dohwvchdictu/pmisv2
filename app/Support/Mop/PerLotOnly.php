<?php

namespace App\Support\Mop;

use App\Models\Procurement;
use Illuminate\Validation\ValidationException;

/**
 * A Per Lot window left open while the PR was converted to Per Item must not
 * write lot-level data onto it (v1 did not check).
 */
final class PerLotOnly
{
    /**
     * @throws ValidationException
     */
    public static function check(Procurement $procurement): void
    {
        if ($procurement->procurement_type !== 'perLot') {
            throw ValidationException::withMessages(['type' => 'This PR is now Per Item. Close this window and open it again.']);
        }
    }
}
