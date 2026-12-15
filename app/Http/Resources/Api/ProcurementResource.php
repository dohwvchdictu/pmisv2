<?php

namespace App\Http\Resources\Api;

use App\Models\BACType;
use App\Models\Category;
use App\Models\CategoryType;
use App\Models\Division;
use App\Models\EndUser;
use App\Models\FundSource;
use App\Models\Procurement;
use App\Models\ProvinceHuc;
use App\Models\VenueSpecific;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * v1 App\Http\Resources\ProcurementResource, field for field, with v1's small
 * lookup resources (DivisionResource, CategoryResource, ...) inlined. A missing
 * relation gives null, as in v1. VenueSpecific's key is "venue_province_huc"
 * in v1 too (copy-paste there); kept so callers get the same JSON.
 *
 * @mixin Procurement
 */
class ProcurementResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'procID' => $this->procID,
            'pr_number' => $this->pr_number,
            'procurement_type' => $this->procurement_type,
            'procurement_program_project' => $this->procurement_program_project,
            'date_receipt' => $this->date_receipt,
            'dtrack_no' => $this->dtrack_no,
            'unicode' => $this->unicode,
            'division' => $this->whenLoaded('division', fn (Division $d): array => ['id' => $d->id, 'divisions' => $d->divisions]),
            'cluster_committees_id' => $this->cluster_committees_id,
            'category' => $this->whenLoaded('category', fn (Category $c): array => ['id' => $c->id, 'category' => $c->category]),
            'category_type' => $this->whenLoaded('categoryType', fn (CategoryType $t): array => ['id' => $t->id, 'category_type' => $t->category_type]),
            'bac_type' => $this->whenLoaded('bacType', fn (BACType $b): array => ['id' => $b->id, 'bac_type' => $b->name]),
            'venue_specific' => $this->whenLoaded('venueSpecific', fn (VenueSpecific $v): array => ['id' => $v->id, 'venue_province_huc' => $v->name]),
            'venue_province_huc' => $this->whenLoaded('venueProvincesHUC', fn (ProvinceHuc $p): array => ['id' => $p->id, 'venue_province_huc' => $p->province_huc]),
            'category_venue' => $this->category_venue,
            'approved_ppmp' => $this->approved_ppmp,
            'app_updated' => $this->app_updated,
            'immediate_date_needed' => $this->immediate_date_needed,
            'date_needed' => $this->date_needed,
            'end_user' => $this->whenLoaded('endUser', fn (EndUser $e): array => ['id' => $e->id, 'endusers' => $e->endusers]),
            'early_procurement' => $this->early_procurement,
            'fund_source' => $this->whenLoaded('fundSource', fn (FundSource $f): array => ['id' => $f->id, 'fund_source' => $f->fundsources]),
            'expense_class' => $this->expense_class,
            'abc' => (float) $this->abc,
            'abc_50k' => $this->abc_50k,
        ];
    }
}
