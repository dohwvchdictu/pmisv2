<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Guarded;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

/**
 * A queued Excel export and its generated file.
 *
 * @property int $id
 * @property int $user_id
 * @property string $type
 * @property array<string, mixed>|null $query
 * @property string $status
 * @property int|null $row_count
 * @property string $disk
 * @property string|null $file_path
 * @property string $file_name
 * @property string|null $error
 * @property Carbon|null $started_at
 * @property Carbon|null $finished_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Guarded(['id'])]
class Export extends Model
{
    use Prunable;

    public const string QUEUED = 'queued';

    public const string PROCESSING = 'processing';

    public const string COMPLETED = 'completed';

    public const string FAILED = 'failed';

    /** Days to keep export files before they are pruned. */
    public const int KEEP_DAYS = 7;

    protected function casts(): array
    {
        return [
            'query' => 'array',
            'started_at' => 'datetime',
            'finished_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isPending(): bool
    {
        return in_array($this->status, [self::QUEUED, self::PROCESSING], true);
    }

    /**
     * @return Builder<static>
     */
    public function prunable(): Builder
    {
        return static::query()->where('created_at', '<', now()->subDays(self::KEEP_DAYS));
    }

    protected function pruning(): void
    {
        if ($this->file_path) {
            Storage::disk($this->disk)->delete($this->file_path);
        }
    }
}
