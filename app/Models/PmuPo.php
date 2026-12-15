<?php

namespace App\Models;

use App\Support\SerializesLocalDates;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'pmu_id',
    'ref_id',
    'po_date_deadline',
    'po_date',
    'date_coa_stamped_received',
    'date_po_receipt_by_supplier',
    'contract_amount',
    'po_contract_number',
    'po_contract_number_link',
    'ntp_link',
    'contract_signing_date',
    'notice_to_proceed_date',
    'remarks',
    'manual_status',
    'forwarded_to_supply_at',
])]
#[Table(name: 'pmu_po')]
class PmuPo extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;
    use SerializesLocalDates;
    use SoftDeletes;

    /** @var list<string> */
    protected $auditInclude = [
        'pmu_id',
        'ref_id',
        'po_date_deadline',
        'po_date',
        'date_coa_stamped_received',
        'date_po_receipt_by_supplier',
        'contract_amount',
        'po_contract_number',
        'po_contract_number_link',
        'ntp_link',
        'contract_signing_date',
        'notice_to_proceed_date',
        'remarks',
        'manual_status',
        'forwarded_to_supply_at',
    ];

    /** @var bool */
    protected $auditTimestamps = true;

    /** @var bool */
    protected $auditStrict = false;

    public function generateTags(): array
    {
        return ['pmu_po', (string) $this->ref_id];
    }

    /**
     * @return BelongsTo<Pmu, $this>
     */
    public function pmu(): BelongsTo
    {
        return $this->belongsTo(Pmu::class, 'pmu_id');
    }

    /**
     * @return BelongsTo<Procurement, $this>
     */
    public function procurement(): BelongsTo
    {
        return $this->belongsTo(Procurement::class, 'ref_id', 'procID');
    }

    protected function casts(): array
    {
        return [
            'po_date_deadline' => 'date',
            'po_date' => 'date',
            'date_coa_stamped_received' => 'date',
            'date_po_receipt_by_supplier' => 'date',
            'contract_signing_date' => 'date',
            'notice_to_proceed_date' => 'date',
            'contract_amount' => 'decimal:2',
            'forwarded_to_supply_at' => 'datetime',
        ];
    }
}
