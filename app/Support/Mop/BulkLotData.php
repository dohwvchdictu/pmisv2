<?php

namespace App\Support\Mop;

use App\Models\ModeOfProcurement;
use App\Models\PostProcurement;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Models\Supplier;
use Illuminate\Support\Facades\Date;

/**
 * @phpstan-type Group array{procID: string, pr_number: string|null, procurement_program_project: string|null, abc: float|null, modes: list<array<string, mixed>>}
 *
 * The PRs of v1's Bulk Edit per Lot page (ModeOfProcurementBulkEditPerLotPage
 * loadProcurementData() / loadPostProcurementData()): each Per Lot PR with
 * its modes oldest first, and the award details, forwarded state and which
 * PRs may be forwarded.
 */
final class BulkLotData
{
    /**
     * The Bulk Edit modal's data for the PRs picked on the list (v1
     * ModeOfProcurementBulkEditPerLotPage mount()).
     *
     * @param  list<string>  $ids
     * @return array<string, mixed>
     */
    public static function page(array $ids): array
    {
        $groups = self::groups($ids);
        $procIDs = array_column($groups, 'procID');
        $posts = self::posts($procIDs);

        return [
            'groups' => $groups,
            'posts' => $posts,
            'withPost' => array_map(strval(...), array_keys($posts)),
            'canForward' => self::canForward($procIDs),
            'forwarded' => self::forwarded($procIDs),
            'now' => now()->format('Y-m-d\TH:i'),
            'modes' => ModeOfProcurement::query()->orderBy('id')->get(['id', 'modeofprocurements', 'is_active'])
                ->map(fn (ModeOfProcurement $m): array => ['id' => $m->id, 'name' => (string) $m->modeofprocurements, 'active' => (bool) $m->getAttribute('is_active')])->all(),
            'suppliers' => Supplier::query()->get(['id', 'name', 'is_active'])
                ->map(fn (Supplier $s): array => ['id' => $s->id, 'name' => (string) $s->name, 'active' => (bool) $s->getAttribute('is_active')])->all(),
            'ids' => $ids,
        ];
    }

    /**
     * The Per Lot PRs among $procIDs (by PR number, as v1), each with its
     * modes. A PR without a mode has no row in v1 and is left out.
     *
     * @param  list<string>  $procIDs
     * @return list<Group>
     */
    public static function groups(array $procIDs): array
    {
        if ($procIDs === []) {
            return [];
        }

        $procurements = Procurement::query()->whereIn('procID', $procIDs)->where('procurement_type', 'perLot')->orderBy('pr_number')->get();
        // v1's Bulk Edit has its own schedule map: an SVP row's fields, PhilGEPS / Ads included, come from pr_svps only.
        $rows = LotData::rowsFor(array_values($procurements->map(fn (Procurement $p): string => (string) $p->procID)->all()), philgepsFallback: false);

        $groups = [];
        foreach ($procurements as $procurement) {
            $procID = (string) $procurement->procID;
            if (! isset($rows[$procID])) {
                continue;
            }

            $groups[] = [
                'procID' => $procID,
                'pr_number' => $procurement->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project,
                'abc' => $procurement->abc === null ? null : (float) $procurement->abc,
                'modes' => $rows[$procID],
            ];
        }

        return $groups;
    }

    /**
     * A PR's current mode: the highest mode_order (v1 getCurrentItems()).
     *
     * @param  Group  $group
     * @return array<string, mixed>
     */
    public static function current(array $group): array
    {
        $current = $group['modes'][0] ?? [];
        foreach ($group['modes'] as $mode) {
            if (($mode['mode_order'] ?? 0) > ($current['mode_order'] ?? 0)) {
                $current = $mode;
            }
        }

        return $current;
    }

    /**
     * v1 isItemEligibleForPost(): the PR's current mode opens the Post tab.
     *
     * @param  Group  $group
     */
    public static function eligible(array $group): bool
    {
        return MopRules::postAvailable([self::current($group)], $group['abc']);
    }

    /**
     * The saved award details, by PR.
     *
     * @param  list<string>  $procIDs
     * @return array<string, array<string, string|int|null>>
     */
    public static function posts(array $procIDs): array
    {
        $posts = [];
        foreach (PostProcurement::query()->whereIn('ref_id', $procIDs)->get() as $post) {
            $posts[(string) $post->ref_id] = LotData::post($post);
        }

        return $posts;
    }

    /**
     * PRs whose seven award fields are saved (v1 canForwardToPmu).
     *
     * @param  list<string>  $procIDs
     * @return list<string>
     */
    public static function canForward(array $procIDs): array
    {
        return array_values(PostProcurement::query()->whereIn('ref_id', $procIDs)->get()
            ->filter(fn (PostProcurement $post): bool => LotData::canForward($post))
            ->map(fn (PostProcurement $post): string => (string) $post->ref_id)
            ->all());
    }

    /**
     * PRs already forwarded to PMU (stage 7 with a date), with the date.
     *
     * @param  list<string>  $procIDs
     * @return array<string, array{at: string, input: string}>
     */
    public static function forwarded(array $procIDs): array
    {
        $forwarded = [];
        $stages = PrLotPrstage::query()->whereIn('procID', $procIDs)->where('pr_stage_id', 7)->whereNotNull('actual_date_forwarded')
            ->latest()->orderByDesc('id')->get();

        foreach ($stages as $stage) {
            $key = (string) $stage->procID;
            if (isset($forwarded[$key])) {
                continue;
            }
            $at = Date::parse((string) $stage->actual_date_forwarded);
            $forwarded[$key] = ['at' => $at->format('M j, Y g:i A'), 'input' => $at->format('Y-m-d\TH:i')];
        }

        return $forwarded;
    }
}
