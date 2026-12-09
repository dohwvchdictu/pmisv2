<?php

namespace App\Http\Controllers\BacApprovedPr;

use App\Http\Controllers\Controller;
use App\Models\BACApprovedPR;
use App\Models\Procurement;
use App\Queries\BacApprovedPrIndexQuery;
use App\Queries\ProcurementIndexQuery;
use App\Support\Alert;
use App\Support\DataTable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Date;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * BAC Approved PR (v1 App\Livewire\BacApprovedPr\*): the link to each PR's
 * signed copy, at v1's URLs.
 */
class BacApprovedPrController extends Controller
{
    private const array ATTRIBUTES = [
        'pr_number' => 'PR Number',
        'filepath' => 'Approved PR Document URL',
    ];

    public function index(Request $request): Response
    {
        $perPage = DataTable::perPage($request, BacApprovedPrIndexQuery::PER_PAGE_OPTIONS, BacApprovedPrIndexQuery::DEFAULT_PER_PAGE);

        $rows = BacApprovedPrIndexQuery::make($request)
            ->paginate($perPage, ['*'], 'page', max(1, $request->integer('page', 1)))
            ->withQueryString()
            ->through(function (BACApprovedPR $pr): array {
                $lastUpdated = (string) $pr->getAttribute('last_updated_at');

                return [
                    'procID' => $pr->procID,
                    'pr_number' => $pr->procurement->pr_number ?? 'N/A',
                    'procurement_program_project' => $pr->procurement->procurement_program_project ?? 'N/A',
                    'cluster' => $pr->procurement?->clusterCommittee?->clustercommittee,
                    'division' => $pr->procurement?->division?->abbreviation,
                    'bac_category' => $pr->procurement?->category?->bacType->abbreviation ?? 'N/A',
                    'category' => $pr->procurement?->category?->category,
                    'abc' => (float) ($pr->procurement->abc ?? 0),
                    'filepath' => $pr->filepath,
                    'date_receipt' => $pr->procurement?->getRawOriginal('date_receipt'),
                    'last_updated' => $lastUpdated !== '' && $lastUpdated !== '1970-01-01 00:00:00'
                        ? Date::parse($lastUpdated)->format('M j, Y')
                        : null,
                ];
            });

        return Inertia::render('bac-approved-pr/index', [
            'approvedPrs' => JsonResource::collection($rows),
            'table' => DataTable::state($request, '-created_at', BacApprovedPrIndexQuery::PER_PAGE_OPTIONS, BacApprovedPrIndexQuery::DEFAULT_PER_PAGE),
            'options' => fn (): array => BacApprovedPrIndexQuery::options(ProcurementIndexQuery::filters($request)),
        ]);
    }

    /**
     * v1 BacApprovedPrCreatePage: pick a PR that has no approved PR yet.
     */
    public function create(): Response
    {
        return Inertia::render('bac-approved-pr/form', [
            'mode' => 'create',
            'record' => ['pr_number' => null, 'procurement_program_project' => '', 'filepath' => '', 'remarks' => ''],
            'procurements' => array_values(Procurement::query()
                ->whereDoesntHave('bacApprovedPr')
                ->orderByDesc('pr_number')
                ->get(['procID', 'pr_number', 'procurement_program_project'])
                ->map(fn (Procurement $p): array => [
                    'value' => $p->procID,
                    'label' => (string) $p->pr_number,
                    'project' => $p->procurement_program_project,
                ])->all()),
            'backQuery' => '',
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        // The PR picker's value is the procID (v1).
        $data = $request->validate([
            'pr_number' => ['required', 'exists:procurements,procID'],
            'filepath' => ['required', 'url', 'max:255'],
            'remarks' => ['nullable', 'string'],
        ], [], self::ATTRIBUTES);

        if (BACApprovedPR::query()->where('procID', $data['pr_number'])->exists()) {
            Alert::error('Error!', 'This PR has already been saved and cannot be added again.');

            throw ValidationException::withMessages(['pr_number' => 'This PR has already been recorded.']);
        }

        BACApprovedPR::query()->create([
            'procID' => $data['pr_number'],
            'filepath' => $data['filepath'],
            'remarks' => $data['remarks'] ?? null,
        ]);

        Alert::success('Saved!', 'Your BAC Approved Procurement has been created successfully.');

        return to_route('bac-approved-pr.index');
    }

    /**
     * v1 BacApprovedPrEditPage: only the document URL and remarks change.
     */
    public function edit(Request $request, BACApprovedPR $bacapprovedpr): Response
    {
        $procurement = $bacapprovedpr->procurement;

        return Inertia::render('bac-approved-pr/form', [
            'mode' => 'edit',
            'procID' => $bacapprovedpr->procID,
            'record' => [
                'pr_number' => $procurement?->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project ?? '',
                'filepath' => $bacapprovedpr->filepath,
                'remarks' => $bacapprovedpr->remarks ?? '',
            ],
            'procurements' => [],
            'backQuery' => http_build_query($request->query()),
        ]);
    }

    public function update(Request $request, BACApprovedPR $bacapprovedpr): RedirectResponse
    {
        $data = $request->validate([
            'filepath' => ['required', 'url', 'max:255'],
            'remarks' => ['nullable', 'string'],
        ], [], self::ATTRIBUTES);

        $bacapprovedpr->filepath = $data['filepath'];
        $bacapprovedpr->remarks = $data['remarks'] ?? null;
        $bacapprovedpr->save();

        Alert::success('Saved!', 'BAC Approved Procurement has been updated successfully.');

        return to_route('bac-approved-pr.index', $request->query());
    }

    /**
     * v1's view page was empty; v2 shows the record read-only.
     */
    public function show(BACApprovedPR $bacapprovedpr): Response
    {
        $procurement = $bacapprovedpr->procurement;

        return Inertia::render('bac-approved-pr/form', [
            'mode' => 'view',
            'procID' => $bacapprovedpr->procID,
            'record' => [
                'pr_number' => $procurement?->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project ?? '',
                'filepath' => $bacapprovedpr->filepath,
                'remarks' => $bacapprovedpr->remarks ?? '',
            ],
            'procurements' => [],
            'backQuery' => '',
        ]);
    }
}
