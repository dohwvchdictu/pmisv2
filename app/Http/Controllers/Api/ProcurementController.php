<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\ProcurementResource;
use App\Models\Procurement;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * v1 App\Http\Controllers\Api\ProcurementController. Only index and show:
 * v1's store, update and destroy were empty stubs.
 */
class ProcurementController extends Controller
{
    private const array RELATIONS = ['division', 'endUser', 'category', 'categoryType', 'bacType', 'venueSpecific', 'venueProvincesHUC', 'fundSource'];

    /**
     * Every PR (soft-deleted excluded), unpaginated, as in v1.
     */
    public function index(): AnonymousResourceCollection
    {
        return ProcurementResource::collection(Procurement::query()->with(self::RELATIONS)->get());
    }

    /**
     * One PR by procID.
     */
    public function show(Procurement $procurement): ProcurementResource
    {
        return new ProcurementResource($procurement->load(self::RELATIONS));
    }
}
