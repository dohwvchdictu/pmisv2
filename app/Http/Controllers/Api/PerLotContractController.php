<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PmuPo;
use Illuminate\Http\JsonResponse;

class PerLotContractController extends Controller
{
    /**
     * Per Lot PRs with their PO / Contract Number and awarded supplier
     * (v1 App\Http\Controllers\Api\PerLotContractController, same query and shape).
     *
     * For Per Lot, pmu_po and post_procurements are both keyed on ref_id = procID.
     */
    public function __invoke(): JsonResponse
    {
        $contracts = PmuPo::query()
            ->join('procurements', 'procurements.procID', '=', 'pmu_po.ref_id')
            ->join('pmus', 'pmus.id', '=', 'pmu_po.pmu_id')
            ->leftJoin('post_procurements', function ($join): void {
                $join->on('post_procurements.ref_id', '=', 'pmu_po.ref_id')
                    ->whereNull('post_procurements.deleted_at');
            })
            ->leftJoin('suppliers', 'suppliers.id', '=', 'post_procurements.supplier_id')
            ->leftJoin('categories', 'categories.id', '=', 'procurements.category_id')
            ->where('procurements.procurement_type', 'perLot')
            ->whereNull('procurements.deleted_at')
            ->whereNull('pmus.deleted_at')
            ->whereNotNull('pmu_po.po_contract_number')
            ->where('pmu_po.po_contract_number', '!=', '')
            ->orderBy('procurements.pr_number')
            // Plain rows (the soft-delete scope on pmu_po still applies), so model
            // casts and appends can't change the five keys v1 returned.
            ->toBase()
            ->get([
                'procurements.pr_number',
                'procurements.procurement_program_project',
                'categories.category',
                'pmu_po.po_contract_number',
                'suppliers.name as supplier_name',
            ]);

        return response()->json(['data' => $contracts]);
    }
}
