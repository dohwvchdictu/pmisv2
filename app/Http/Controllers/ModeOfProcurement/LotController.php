<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveLotModes;
use App\Http\Controllers\Controller;
use App\Models\ModeOfProcurement;
use App\Models\PostProcurement;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Alert;
use App\Support\Mop\LotData;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Inertia\Inertia;
use Inertia\Response;

/**
 * v1 ModeOfProcurementPerLotPage (/mode-of-procurement/{procID}/update-per-lot):
 * a Per Lot PR's modes and schedules (tab 1) and award details (tab 2).
 */
class LotController extends Controller
{
    public const string TIMEZONE = 'Asia/Manila';

    public function edit(Request $request, Procurement $procurement): Response|RedirectResponse
    {
        if ($procurement->procurement_type === 'perItem') {
            return redirect("/mode-of-procurement/{$procurement->procID}/update-per-item");
        }

        $procID = (string) $procurement->procID;
        $post = PostProcurement::query()->where('ref_id', $procID)->first();
        $stage7 = PrLotPrstage::query()->where('procID', $procID)->where('pr_stage_id', 7);

        return Inertia::render('mode-of-procurement/per-lot', [
            'procurement' => [
                'procID' => $procID,
                'pr_number' => $procurement->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project,
                'abc' => $procurement->abc === null ? null : (float) $procurement->abc,
            ],
            'rows' => LotData::rows($procID),
            'post' => LotData::post($post),
            'hasPost' => $post instanceof PostProcurement,
            'canForward' => LotData::canForward($post),
            'forwarded' => (clone $stage7)->whereNotNull('actual_date_forwarded')->exists(),
            'forwardedAt' => $this->manila((clone $stage7)->latest()->value('actual_date_forwarded'), 'F d, Y g:i A'),
            'forwardDefault' => $this->manila((clone $stage7)->value('actual_date_forwarded'), 'Y-m-d\TH:i')
                ?? now(self::TIMEZONE)->format('Y-m-d\TH:i'),
            'modes' => ModeOfProcurement::query()->orderBy('id')->get(['id', 'modeofprocurements'])
                ->map(fn (ModeOfProcurement $m): array => ['id' => $m->id, 'name' => (string) $m->modeofprocurements])->all(),
            'suppliers' => Supplier::query()->get(['id', 'name'])
                ->map(fn (Supplier $s): array => ['id' => $s->id, 'name' => (string) $s->name])->all(),
            'backQuery' => $request->getQueryString() ?? '',
        ]);
    }

    /**
     * v1 saveTab1() (and updateHistoryItem() with editing_index).
     */
    public function update(Request $request, Procurement $procurement, SaveLotModes $save, #[CurrentUser] User $user): RedirectResponse
    {
        $data = $request->validate([
            'rows' => ['present', 'array'],
            'rows.*' => ['array'],
            'editing_index' => ['nullable', 'integer', 'min:0'],
        ]);

        /** @var list<array<string, mixed>> $rows */
        $rows = array_values($data['rows']);
        $alert = $save->handle($procurement, $rows, $data['editing_index'] ?? null, $user->can('edit_mode::of::procurement'));

        $alert['icon'] === 'success' ? Alert::success($alert['title'], $alert['text']) : Alert::info($alert['title'], $alert['text']);

        return back();
    }

    private function manila(mixed $utc, string $format): ?string
    {
        return is_string($utc) && $utc !== '' ? Date::parse($utc, 'UTC')->setTimezone(self::TIMEZONE)->format($format) : null;
    }
}
