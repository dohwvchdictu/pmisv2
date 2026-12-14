<?php

namespace App\Http\Controllers\BacApprovedPr;

use App\Http\Controllers\Controller;
use App\Models\BACApprovedPR;
use App\Models\Procurement;
use App\Queries\BacApprovedPrIndexQuery;
use App\Queries\ProcurementIndexQuery;
use App\Support\Alert;
use App\Support\DataTable;
use App\Services\Dmas\DmasClient;
use App\Services\Dmas\DmasException;
use App\Support\ProcurementViewData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\UploadedFile;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Gate;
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
        'document' => 'Approved PR Document',
    ];

    /** @return list<string> */
    private function documentRules(bool $required): array
    {
        return [
            $required ? 'required' : 'nullable',
            'file',
            'mimes:pdf',
            'max:'.config('dmas.max_upload_kb'),
        ];
    }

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
            // The form modal, open while the URL has ?create=1, ?edit= or ?view=procID.
            'form' => fn (): ?array => $this->formDialog($request),
            // The PR number opens the Procurements View Details modal over this
            // list (?pr=procID; ?view= is this record's own view).
            ...ProcurementViewData::modalProps($request, 'pr'),
        ]);
    }

    /**
     * The form modal's data, or null when closed: New for ?create=1, Edit for
     * ?edit=procID, read-only View for ?view=procID, with the same permissions
     * as v1's pages.
     *
     * @return array<string, mixed>|null
     */
    private function formDialog(Request $request): ?array
    {
        if ($request->boolean('create')) {
            abort_unless(Gate::allows('create_b::a::c::approved::p::r'), 403);

            // v1: pick a PR that has no approved PR yet.
            return [
                'mode' => 'create',
                'record' => ['pr_number' => null, 'procurement_program_project' => '', 'filepath' => '', 'remarks' => ''],
                'maxUploadMb' => round(config('dmas.max_upload_kb') / 1024, 1),
                'procurements' => array_values(Procurement::query()
                    ->whereDoesntHave('bacApprovedPr')
                    ->orderByDesc('pr_number')
                    ->get(['procID', 'pr_number', 'procurement_program_project'])
                    ->map(fn (Procurement $p): array => [
                        'value' => $p->procID,
                        'label' => (string) $p->pr_number,
                        'project' => $p->procurement_program_project,
                    ])->all()),
            ];
        }

        foreach (['edit' => 'edit_b::a::c::approved::p::r', 'view' => 'view_b::a::c::approved::p::r'] as $mode => $ability) {
            $procID = $request->query($mode);
            if (! is_string($procID) || $procID === '') {
                continue;
            }

            abort_unless(Gate::allows($ability), 403);

            return $this->recordForm($mode, BACApprovedPR::query()->where('procID', $procID)->firstOrFail());
        }

        return null;
    }

    /**
     * An approved PR for the Edit / View form: only the URL and remarks change.
     *
     * @return array<string, mixed>
     */
    private function recordForm(string $mode, BACApprovedPR $approved): array
    {
        $procurement = $approved->procurement;

        return [
            'mode' => $mode,
            'procID' => $approved->procID,
            'record' => [
                'pr_number' => $procurement?->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project ?? '',
                'filepath' => $approved->filepath,
                'remarks' => $approved->remarks ?? '',
            ],
            'maxUploadMb' => round(config('dmas.max_upload_kb') / 1024, 1),
            'procurements' => [],
        ];
    }

    /**
     * v1 BacApprovedPrCreatePage: now the list with the New modal open
     * (?create=1), keeping the list's query.
     */
    public function create(Request $request): RedirectResponse
    {
        return to_route('bac-approved-pr.index', [...$request->query(), 'create' => 1]);
    }

    /**
     * Upload the chosen PDF to DMAS under the PR's number and return its link.
     * A DMAS failure saves nothing and shows DMAS's message on the file field.
     */
    private function uploadToDmas(DmasClient $dmas, UploadedFile $file, string $prNumber): string
    {
        try {
            return $dmas->upload($dmas->approvedPrPath($prNumber), (string) $file->get());
        } catch (DmasException $e) {
            Alert::error('Upload failed!', $e->getMessage());

            throw ValidationException::withMessages(['document' => $e->getMessage()]);
        }
    }

    public function store(Request $request, DmasClient $dmas): RedirectResponse
    {
        // The PR picker's value is the procID (v1).
        $data = $request->validate([
            'pr_number' => ['required', 'exists:procurements,procID'],
            'document' => $this->documentRules(true),
            'remarks' => ['nullable', 'string'],
        ], [], self::ATTRIBUTES);

        if (BACApprovedPR::query()->where('procID', $data['pr_number'])->exists()) {
            Alert::error('Error!', 'This PR has already been saved and cannot be added again.');

            throw ValidationException::withMessages(['pr_number' => 'This PR has already been recorded.']);
        }

        $prNumber = (string) Procurement::query()->whereKey($data['pr_number'])->value('pr_number');

        BACApprovedPR::query()->create([
            'procID' => $data['pr_number'],
            'filepath' => $this->uploadToDmas($dmas, $request->file('document'), $prNumber),
            'remarks' => $data['remarks'] ?? null,
        ]);

        Alert::success('Saved!', 'Your BAC Approved Procurement has been created successfully.');

        // Back to the list's page and filters, modal closed.
        return to_route('bac-approved-pr.index', Arr::except($request->query(), ['create']));
    }

    /**
     * v1 BacApprovedPrEditPage: now the list with the Edit modal open
     * (?edit=procID), keeping the list's query.
     */
    public function edit(Request $request, BACApprovedPR $bacapprovedpr): RedirectResponse
    {
        return to_route('bac-approved-pr.index', [...$request->query(), 'edit' => $bacapprovedpr->procID]);
    }

    public function update(Request $request, BACApprovedPR $bacapprovedpr, DmasClient $dmas): RedirectResponse
    {
        // A new PDF is optional here: without one the current link stays.
        $data = $request->validate([
            'document' => $this->documentRules(false),
            'remarks' => ['nullable', 'string'],
        ], [], self::ATTRIBUTES);

        if ($request->hasFile('document')) {
            $bacapprovedpr->filepath = $this->uploadToDmas(
                $dmas,
                $request->file('document'),
                (string) $bacapprovedpr->procurement?->pr_number,
            );
        }

        $bacapprovedpr->remarks = $data['remarks'] ?? null;
        $bacapprovedpr->save();

        Alert::success('Saved!', 'BAC Approved Procurement has been updated successfully.');

        // Back to the list's page and filters, modal closed.
        return to_route('bac-approved-pr.index', Arr::except($request->query(), ['edit']));
    }

    /**
     * v1's view page was empty; v2 shows the record read-only, now in the
     * list's View modal (?view=procID). Always redirects: every role with
     * view_ also has view_any_ (checked 2026-12-10), so no full-page fallback.
     */
    public function show(Request $request, BACApprovedPR $bacapprovedpr): RedirectResponse
    {
        return to_route('bac-approved-pr.index', [...$request->query(), 'view' => $bacapprovedpr->procID]);
    }
}
