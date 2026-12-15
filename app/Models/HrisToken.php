<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;

/**
 * One signed-in HRIS user's encrypted refresh-token cookie (see HrisTokenStore).
 * Deliberately not audited and never exposed.
 *
 * @property string $token_key
 * @property int $user_id
 * @property string $refresh_cookie encrypted
 * @property CarbonInterface|null $refreshed_at
 */
#[Hidden(['refresh_cookie'])]
#[Table(name: 'hris_sessions')]
class HrisToken extends Model
{
    #[\Override]
    protected $guarded = [];

    protected function casts(): array
    {
        return ['refreshed_at' => 'datetime'];
    }
}
