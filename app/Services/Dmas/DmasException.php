<?php

namespace App\Services\Dmas;

use RuntimeException;

/** A DMAS call failed; the message is safe to show the user. */
class DmasException extends RuntimeException
{
    /** DMAS's "Session expired or Invalid ticket" error code. */
    public const string INVALID_TICKET = '901';

    public function __construct(string $message, public readonly ?string $dmasCode = null)
    {
        parent::__construct($message);
    }
}
