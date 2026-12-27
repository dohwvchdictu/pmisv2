<?php

namespace App\Exceptions;

use RuntimeException;

/** A DMAS call failed; the message is safe to show the user. */
class DmasException extends RuntimeException
{
    /** DMAS's "Session expired or Invalid ticket" error code. */
    public const string INVALID_TICKET = '901';

    /**
     * @param  bool  $refused  DMAS was reached and did not do the operation (not a connection or sign-in failure).
     * @param  string|null  $problem  an App\Support\Connections code when DMAS itself is not working
     */
    public function __construct(string $message, public readonly ?string $dmasCode = null, public readonly bool $refused = false, public readonly ?string $problem = null)
    {
        parent::__construct($message);
    }
}
