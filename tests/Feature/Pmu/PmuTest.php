<?php

namespace Tests\Feature\Pmu;

use App\Actions\Pmu\CorrectNoaNumber;
use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Supplier;
use App\Models\Supply;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /pmu (v1 App\Livewire\PMU\PmuIndexPage and PmuEditPage).
 */
class PmuTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        Date::setTestNow('2026-12-07 10:00:00');
        Cache::flush();
        config(['dmas.user' => 'svc', 'dmas.password' => 'pw', 'dmas.base_url' => 'http://dmas.test']);
        Http::preventStrayRequests();
        $this->user = User::factory()->create();
        foreach (['view_any_pmu', 'view_pmu', 'update_pmu'] as $name) {
            $this->user->givePermissionTo(Permission::findOrCreate($name, 'web'));
        }
        foreach ([1, 7, 14] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
    }

    protected function tearDown(): void
    {
        Date::setTestNow();

        parent::tearDown();
    }

    /** A Per Lot PR awarded under $noa and forwarded to PMU (stage 7). */
    private function forwardedLot(string $noa, string $pr, float $awarded = 1000, ?string $received = null): Procurement
    {
        $procurement = Procurement::factory()->create(['pr_number' => $pr, 'abc' => $awarded]);
        DB::table('pr_lot_prstage')->insert(['procID' => $procurement->procID, 'pr_stage_id' => 7, 'stage_history' => '1', 'created_at' => '2026-12-01 00:00:00']);
        PostProcurement::query()->create(['ref_id' => $procurement->procID, 'notice_of_award_number' => $noa, 'notice_of_award' => '2026-11-20', 'awarded_amount' => $awarded]);
        Pmu::query()->firstOrCreate(['notice_of_award_number' => $noa], ['date_forwarded' => '2026-12-01 09:30:00', 'date_received' => $received]);

        return $procurement;
    }

    private function po(string $noa, string $ref, array $values): PmuPo
    {
        return PmuPo::query()->create(['pmu_id' => Pmu::query()->where('notice_of_award_number', $noa)->value('id'), 'ref_id' => $ref, ...$values]);
    }

    public function test_it_needs_view_any_pmu(): void
    {
        $this->actingAs(User::factory()->create())->get('/pmu')->assertForbidden();
    }

    public function test_received_is_the_default_tab_and_pending_is_one_filter_away(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001');
        $received = $this->forwardedLot('NOA-2', '2026-0002', received: '2026-12-02 11:00:00');
        $this->forwardedLot('NOA-2', '2026-0003', received: '2026-12-02 11:00:00');
        $this->po('NOA-2', $received->procID, ['po_date' => '2026-12-03', 'po_contract_number' => 'PO-1', 'po_date_deadline' => '2026-12-05']);

        $this->actingAs($this->user)
            ->get('/pmu?filter[tab]=pending')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('pmu/index')
                ->where('tab', 'pending')
                ->where('counts', ['pending' => 1, 'received' => 1])
                ->where('noas.meta.total', 1)
                ->where('noas.data.0.noa', 'NOA-1')
                // Stored and shown in Manila time.
                ->where('noas.data.0.date_forwarded', 'Dec 1, 2026 9:30 AM')
                ->where('table.sort', '-notice_of_award_number'));

        // No filter[tab]: Received (v1 opened on Pending; user, 2026-12-14).
        $this->actingAs($this->user)
            ->get('/pmu')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('tab', 'received')
                ->where('counts', ['pending' => 1, 'received' => 1])
                ->where('noas.data.0.noa', 'NOA-2')
                ->where('noas.data.0.date_received', 'Dec 2, 2026 11:00 AM')
                ->where('noas.data.0.count', 1)
                ->where('noas.data.0.po_status', [['label' => '1/1 PO Preparation', 'tone' => 'amber']])
                ->where('noas.data.0.po_issuance', [['label' => 'On Track', 'tone' => 'emerald']])
                ->where('table.sort', '-date_received'));

        $this->actingAs($this->user)
            ->get('/pmu?view=NOA-2')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->reloadOnly('noaDetails', fn (Assert $reload): Assert => $reload
                    ->has('noaDetails.rows', 2)
                    ->where('noaDetails.rows.0.status', 'PO Preparation')));
    }

    public function test_po_filters(): void
    {
        $late = $this->forwardedLot('NOA-L', '2026-0011', received: '2026-12-02 11:00:00');
        $this->forwardedLot('NOA-N', '2026-0012', received: '2026-12-02 11:00:00');
        // Not issued and the deadline has passed: overdue.
        $this->po('NOA-L', $late->procID, ['po_date_deadline' => '2026-12-01', 'manual_status' => 'return_to_bac']);

        $get = fn (string $query) => $this->actingAs($this->user)->get('/pmu?filter[tab]=received&'.$query);

        $get('filter[po_issuance]=overdue')->assertInertia(fn (Assert $page): Assert => $page->where('noas.meta.total', 1)->where('noas.data.0.noa', 'NOA-L'));
        $get('filter[po_issuance]=on_track')->assertInertia(fn (Assert $page): Assert => $page->where('noas.meta.total', 1)->where('noas.data.0.noa', 'NOA-N'));
        $get('filter[po_status]=return_to_bac')->assertInertia(fn (Assert $page): Assert => $page->where('noas.meta.total', 1));
        $get('filter[po_status]=not_started')->assertInertia(fn (Assert $page): Assert => $page->where('noas.data.0.noa', 'NOA-N'));
        $get('filter[search]=2026-0012')->assertInertia(fn (Assert $page): Assert => $page->where('noas.meta.total', 1));
    }

    public function test_sort_and_per_page_are_whitelisted(): void
    {
        $this->forwardedLot('NOA-A', '2026-0021', received: '2026-12-02 11:00:00');
        $this->forwardedLot('NOA-B', '2026-0022', received: '2026-12-03 03:00:00');

        $get = fn (string $query) => $this->actingAs($this->user)->get('/pmu?filter[tab]=received&'.$query);

        $get('sort=notice_of_award_number&per_page=7')->assertInertia(fn (Assert $page): Assert => $page
            ->where('noas.data.0.noa', 'NOA-A')
            ->where('table.per_page', 10));
        $get('sort=-notice_of_award_number&per_page=25')->assertInertia(fn (Assert $page): Assert => $page
            ->where('noas.data.0.noa', 'NOA-B')
            ->where('table.per_page', 25));
        // Newest received first by default; an unknown sort is ignored.
        $get('sort=remarks;drop')->assertInertia(fn (Assert $page): Assert => $page->where('noas.data.0.noa', 'NOA-B'));
    }

    public function test_list_also_sorts_by_date_forwarded_and_noa_date(): void
    {
        $this->forwardedLot('NOA-A', '2026-0021', received: '2026-12-02 11:00:00');
        $this->forwardedLot('NOA-B', '2026-0022', received: '2026-12-03 03:00:00');
        Pmu::query()->where('notice_of_award_number', 'NOA-A')->update(['date_forwarded' => '2026-12-05 09:30:00']);
        PostProcurement::query()->where('notice_of_award_number', 'NOA-B')->update(['notice_of_award' => '2026-11-25']);

        $order = fn (string $sort): array => collect($this->actingAs($this->user)
            ->get('/pmu?filter[tab]=received&sort='.$sort)
            ->viewData('page')['props']['noas']['data'])->pluck('noa')->all();

        $this->assertSame(['NOA-B', 'NOA-A'], $order('date_forwarded'));
        $this->assertSame(['NOA-A', 'NOA-B'], $order('-date_forwarded'));
        $this->assertSame(['NOA-A', 'NOA-B'], $order('notice_of_award'));
        $this->assertSame(['NOA-B', 'NOA-A'], $order('-notice_of_award'));
    }

    public function test_bulk_receive_takes_manila_time(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001');
        $this->forwardedLot('NOA-2', '2026-0002');

        $this->actingAs($this->user)
            ->from('/pmu')
            ->post('/pmu/receive', ['noas' => ['NOA-1', 'NOA-2'], 'date_received' => '2026-12-07T09:15', 'remarks' => 'Complete docs'])
            ->assertRedirect('/pmu');

        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1', 'date_received' => '2026-12-07 09:15:00', 'received_remarks' => 'Complete docs']);
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-2', 'date_received' => '2026-12-07 09:15:00']);
    }

    public function test_a_mistyped_year_is_rejected_and_nothing_is_saved(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 11:00:00');

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'po_date' => '0026-12-04'])
            ->assertSessionHasErrors(['po_date' => 'Please check the year of po date. It must be from 2000 to 2099.']);
        $this->assertDatabaseMissing('pmu_po', ['ref_id' => $a->procID]);
    }

    public function test_bulk_po_edit_checks_the_awarded_amount(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');

        $this->actingAs($this->user)
            ->from('/pmu?edit=NOA-1')
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'contract_amount' => '4000'])
            ->assertRedirect('/pmu?edit=NOA-1');
        $this->assertDatabaseMissing('pmu_po', ['ref_id' => $a->procID]);
        $this->assertSame('Contract Amount Mismatch', session('inertia.flash_data')['alert']['title'] ?? null);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => '', 'po_date' => '2026-12-04'])
            ->assertSessionHasErrors(['po_contract_number' => 'PO / Contract number is required.']);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'contract_amount' => '5000', 'po_date' => '2026-12-04', 'manual_status' => 'for_end_user_compliance'])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'po_contract_number' => 'PO-9', 'contract_amount' => 5000, 'po_date' => '2026-12-04', 'manual_status' => 'for_end_user_compliance']);
    }

    /** DMAS answering sign-in and uploads (bodies mirror the live service's); records the upload paths. */
    private function fakeDmas(array &$paths, string $upload = '<response success="true" error="" xmlns="" />'): void
    {
        $soap = fn (string $op, string $r): string => '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>'
            ."<{$op}Response xmlns=\"http://tempuri.org/\"><{$op}Result>{$r}</{$op}Result></{$op}Response></soap:Body></soap:Envelope>";

        Http::fake(['dmas.test/srv.asmx' => function ($request) use (&$paths, $soap, $upload) {
            $body = $request->body();
            if (str_contains($body, '<AuthenticateUser')) {
                return Http::response($soap('AuthenticateUser', '<response success="true" error="" ticket="T-1" xmlns="" />'));
            }
            preg_match('#<Path>(.*?)</Path>#', $body, $m);
            $paths[] = $m[1] ?? '';

            return Http::response($soap('UploadDocument3', $upload));
        }]);
    }

    private function pdf(string $name = 'signed.pdf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, '%PDF-1.4 test');
    }

    public function test_bulk_po_edit_uploads_the_po_and_ntp_pdfs_to_dmas_by_year(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $b = $this->forwardedLot('NOA-1', '2026-0002', 5000, '2026-12-02 03:00:00');
        $supplier = Supplier::factory()->create(['name' => 'ACME HOTEL, INC.']);
        PostProcurement::query()->whereIn('ref_id', [$a->procID, $b->procID])->update(['supplier_id' => $supplier->id]);
        $paths = [];
        $this->fakeDmas($paths);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', [
                'rows' => [$a->procID, $b->procID],
                'po_contract_number' => 'FA 2026-02-007',
                'po_date' => '2026-02-10',
                'contract_amount' => '5000',
                'notice_to_proceed_date' => '2026-02-12',
                'po_contract_number_file' => $this->pdf(),
                'ntp_file' => $this->pdf('ntp.pdf'),
            ])
            ->assertSessionHasNoErrors();

        // One file per picker, shared by both selected rows: PO in <year>/PO, NTP in <year>/NTP.
        $this->assertSame([
            '/Bids and Awards Committee/PMU/2026/PO/PO FA 2026-02-007 2026-02-10 ACME HOTEL, INC. 5,000.00.pdf',
            '/Bids and Awards Committee/PMU/2026/NTP/NTP FA 2026-02-007 2026-02-12 ACME HOTEL, INC.pdf',
        ], $paths);
        foreach ([$a, $b] as $row) {
            $this->assertDatabaseHas('pmu_po', [
                'ref_id' => $row->procID,
                'po_contract_number_link' => 'http://dmas.test/docs/Bids%20and%20Awards%20Committee/PMU/2026/PO/PO%20FA%202026-02-007%202026-02-10%20ACME%20HOTEL%2C%20INC.%205%2C000.00.pdf',
                'ntp_link' => 'http://dmas.test/docs/Bids%20and%20Awards%20Committee/PMU/2026/NTP/NTP%20FA%202026-02-007%202026-02-12%20ACME%20HOTEL%2C%20INC.pdf',
            ]);
        }
    }

    public function test_selected_items_of_different_suppliers_are_refused_for_an_upload(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $b = $this->forwardedLot('NOA-1', '2026-0002', 5000, '2026-12-02 03:00:00');
        PostProcurement::query()->where('ref_id', $a->procID)->update(['supplier_id' => Supplier::factory()->create(['name' => 'SUPPLIER A'])->id]);
        PostProcurement::query()->where('ref_id', $b->procID)->update(['supplier_id' => Supplier::factory()->create(['name' => 'SUPPLIER B'])->id]);
        $paths = [];
        $this->fakeDmas($paths);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID, $b->procID], 'po_contract_number' => '2026-03-0052', 'po_contract_number_file' => $this->pdf()])
            ->assertSessionHasErrors(['po_contract_number_file' => 'The selected items have different suppliers (SUPPLIER A, SUPPLIER B). Select the items of one supplier before uploading the document.']);

        $this->assertSame([], $paths);
        $this->assertDatabaseMissing('pmu_po', ['ref_id' => $a->procID]);

        // Without a file, a mixed selection saves as before.
        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID, $b->procID], 'po_contract_number' => 'PO-9'])
            ->assertSessionHasNoErrors();
    }

    public function test_the_dmas_year_falls_back_to_the_dates_and_the_names_are_sanitised(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $paths = [];
        $this->fakeDmas($paths);

        // No year in the PO number: the PO date's / the NTP date's year; no supplier or amount: parts left out.
        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO/9', 'po_date' => '2025-12-04', 'notice_to_proceed_date' => '2025-12-09', 'po_contract_number_file' => $this->pdf(), 'ntp_file' => $this->pdf()])
            ->assertSessionHasNoErrors();

        $this->assertSame([
            '/Bids and Awards Committee/PMU/2025/PO/PO PO-9 2025-12-04.pdf',
            '/Bids and Awards Committee/PMU/2025/NTP/NTP PO-9 2025-12-09.pdf',
        ], $paths);
    }

    public function test_a_new_year_creates_the_year_and_type_folders_then_uploads(): void
    {
        $a = $this->forwardedLot('NOA-1', '2027-0001', 5000, '2026-12-02 03:00:00');
        $uploads = 0;
        Http::fake(['dmas.test/srv.asmx' => function ($request) use (&$uploads) {
            $body = $request->body();
            $soap = fn (string $op, string $r): string => '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>'
                ."<{$op}Response xmlns=\"http://tempuri.org/\"><{$op}Result>{$r}</{$op}Result></{$op}Response></soap:Body></soap:Envelope>";
            if (str_contains($body, '<AuthenticateUser')) {
                return Http::response($soap('AuthenticateUser', '<response success="true" error="" ticket="T-1" xmlns="" />'));
            }
            if (str_contains($body, '<CreateFolder1')) {
                return Http::response($soap('CreateFolder1', '<response success="true" error="" xmlns="" />'));
            }

            return Http::response($soap('UploadDocument3', ++$uploads === 1
                ? '<response success="false" error="[100]Path not found" xmlns="" />'
                : '<response success="true" error="" xmlns="" />'));
        }]);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => '2027-01-0001', 'po_contract_number_file' => $this->pdf()])
            ->assertSessionHasNoErrors();

        $this->assertSame(2, $uploads);
        // The year folder first, then the PO folder inside it.
        Http::assertSent(fn ($r): bool => str_contains($r->body(), '<ParentFolderPath>/Bids and Awards Committee/PMU</ParentFolderPath>') && str_contains($r->body(), '<NewFolderName>2027</NewFolderName>'));
        Http::assertSent(fn ($r): bool => str_contains($r->body(), '<ParentFolderPath>/Bids and Awards Committee/PMU/2027</ParentFolderPath>') && str_contains($r->body(), '<NewFolderName>PO</NewFolderName>'));
    }

    public function test_a_po_number_with_no_year_and_no_po_date_saves_nothing(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $paths = [];
        $this->fakeDmas($paths);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'po_contract_number_file' => $this->pdf()])
            ->assertSessionHasErrors('po_contract_number_file');

        $this->assertSame([], $paths);
        $this->assertDatabaseMissing('pmu_po', ['ref_id' => $a->procID]);
    }

    public function test_without_a_file_the_current_links_are_kept_and_only_pdfs_are_accepted(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');

        // No file: DMAS is not called (stray requests are blocked) and the carried link is saved.
        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'po_contract_number_link' => 'http://192.168.100.8/docs/old.pdf'])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'po_contract_number_link' => 'http://192.168.100.8/docs/old.pdf']);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'ntp_file' => UploadedFile::fake()->create('a.docx', 10)])
            ->assertSessionHasErrors(['ntp_file' => 'The NTP document must be a PDF.']);
    }

    public function test_the_po_document_can_be_removed_until_it_is_forwarded_to_supply(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $base = ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'po_contract_number_link' => 'http://docs/po.pdf', 'ntp_link' => 'http://docs/ntp.pdf'];

        // Not forwarded: either link can be removed (DMAS not called).
        $this->actingAs($this->user)->put('/pmu/NOA-1/po', [...$base, 'remove_ntp_file' => '1', 'remove_po_contract_number_file' => '1'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'po_contract_number_link' => null, 'ntp_link' => null]);

        // Forwarded to Supply: the PO document is locked (a remove request is ignored), the NTP still removable.
        PmuPo::query()->where('ref_id', $a->procID)->update(['manual_status' => 'forwarded_to_supply', 'po_contract_number_link' => 'http://docs/po.pdf', 'ntp_link' => 'http://docs/ntp.pdf']);
        $this->actingAs($this->user)->put('/pmu/NOA-1/po', [...$base, 'remove_ntp_file' => '1', 'remove_po_contract_number_file' => '1'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'po_contract_number_link' => 'http://docs/po.pdf', 'ntp_link' => null]);

        // Replacing is still allowed, and wins over a remove request.
        $paths = [];
        $this->fakeDmas($paths);
        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', [...$base, 'po_date' => '2026-03-01', 'remove_po_contract_number_file' => '1', 'po_contract_number_file' => $this->pdf()])
            ->assertSessionHasNoErrors();
        $this->assertSame(['/Bids and Awards Committee/PMU/2026/PO/PO PO-9 2026-03-01.pdf'], $paths);
    }

    private function superAdmin(): User
    {
        $this->user->assignRole(Role::findOrCreate('super_admin', 'web'));

        return $this->user;
    }

    /** A lot whose PO is forwarded to Supply, with its Supply record. */
    private function suppliedLot(string $pr, string $number): Procurement
    {
        $lot = $this->forwardedLot('NOA-1', $pr);
        $this->po('NOA-1', $lot->procID, ['po_contract_number' => $number, 'manual_status' => 'forwarded_to_supply', 'forwarded_to_supply_at' => '2026-12-03 09:00:00']);
        Supply::query()->firstOrCreate(['po_contract_number' => $number], ['date_forwarded' => '2026-12-03', 'date_received' => null]);

        return $lot;
    }

    public function test_the_po_number_is_locked_once_forwarded_to_supply(): void
    {
        $lot = $this->suppliedLot('2026-0001', 'PO-9');

        $this->actingAs($this->user)->put('/pmu/NOA-1/po', ['rows' => [$lot->procID], 'po_contract_number' => 'PO-10'])
            ->assertSessionHasErrors('po_contract_number');
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $lot->procID, 'po_contract_number' => 'PO-9']);
    }

    public function test_a_super_admin_correction_renames_the_supply_record(): void
    {
        $lot = $this->suppliedLot('2026-0001', 'PO-9');

        $this->actingAs($this->superAdmin())->put('/pmu/NOA-1/po', ['rows' => [$lot->procID], 'po_contract_number' => 'PO-10'])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('supplies', ['po_contract_number' => 'PO-10']);
        $this->assertDatabaseMissing('supplies', ['po_contract_number' => 'PO-9']);
    }

    public function test_a_shared_po_number_moves_only_the_corrected_rows(): void
    {
        $a = $this->suppliedLot('2026-0001', 'PO-9');
        $b = $this->suppliedLot('2026-0002', 'PO-9');
        $old = Supply::query()->where('po_contract_number', 'PO-9')->firstOrFail();
        $old->supplyPos()->create(['ref_id' => $a->procID, 'description' => 'A']);
        $old->supplyPos()->create(['ref_id' => $b->procID, 'description' => 'B']);

        $this->actingAs($this->superAdmin())->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-10'])
            ->assertSessionHasNoErrors();

        $new = Supply::query()->where('po_contract_number', 'PO-10')->firstOrFail();
        $this->assertDatabaseHas('supply_po', ['supply_id' => $new->id, 'ref_id' => $a->procID]);
        $this->assertDatabaseHas('supply_po', ['supply_id' => $old->id, 'ref_id' => $b->procID]);
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $b->procID, 'po_contract_number' => 'PO-9']);
    }

    public function test_a_correction_never_merges_into_a_record_with_its_own_data(): void
    {
        $lot = $this->suppliedLot('2026-0001', 'PO-9');
        Supply::query()->create(['po_contract_number' => 'PO-10', 'date_received' => '2026-12-04']);

        $this->actingAs($this->superAdmin())->put('/pmu/NOA-1/po', ['rows' => [$lot->procID], 'po_contract_number' => 'PO-10'])
            ->assertSessionHasErrors('po_contract_number');
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $lot->procID, 'po_contract_number' => 'PO-9']);
    }

    public function test_a_po_correction_onto_an_empty_supply_record_keeps_the_receipt_and_can_be_undone(): void
    {
        $lot = $this->suppliedLot('2026-0001', 'PO-9');
        Supply::query()->where('po_contract_number', 'PO-9')->update(['date_received' => '2026-12-04']);
        Supply::query()->create(['po_contract_number' => 'PO-10']);

        foreach (['PO-10' => 'PO-9', 'PO-9' => 'PO-10'] as $new => $old) {
            $this->actingAs($this->superAdmin())->put('/pmu/NOA-1/po', ['rows' => [$lot->procID], 'po_contract_number' => $new])
                ->assertSessionHasNoErrors();
            $this->assertNotNull(Supply::query()->where('po_contract_number', $new)->value('date_received'));
            $this->assertNull(Supply::query()->where('po_contract_number', $old)->value('date_received'));
        }
    }

    public function test_a_noa_correction_onto_an_empty_pmu_record_keeps_the_receipt(): void
    {
        $lot = $this->forwardedLot('NOA-1', '2026-0001', received: '2026-12-02 11:00:00');
        Pmu::query()->create(['notice_of_award_number' => 'NOA-2']);

        $this->actingAs($this->superAdmin());
        resolve(CorrectNoaNumber::class)->handle([$lot->procID => 'NOA-2']);

        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-2', 'date_received' => '2026-12-02 11:00:00']);
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1', 'date_received' => null]);
    }

    public function test_the_noa_number_of_a_forwarded_pr_is_locked_and_a_correction_moves_its_pmu_record(): void
    {
        $lot = $this->forwardedLot('NOA-1', '2026-0001');
        $pmuId = Pmu::query()->where('notice_of_award_number', 'NOA-1')->value('id');
        $correct = fn () => resolve(CorrectNoaNumber::class)->handle([$lot->procID => 'NOA-2']);

        $this->actingAs($this->user);
        $this->assertThrows($correct, ValidationException::class);

        $this->actingAs($this->superAdmin());
        $correct();
        $this->assertDatabaseHas('pmus', ['id' => $pmuId, 'notice_of_award_number' => 'NOA-2']);
    }

    public function test_a_shared_noa_number_keeps_its_record_for_the_other_prs(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001');
        $b = $this->forwardedLot('NOA-1', '2026-0002');
        $this->po('NOA-1', $a->procID, ['po_contract_number' => 'PO-9']);

        $this->actingAs($this->superAdmin());
        resolve(CorrectNoaNumber::class)->handle([$a->procID => 'NOA-2']);

        $new = Pmu::query()->where('notice_of_award_number', 'NOA-2')->firstOrFail();
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'pmu_id' => $new->id]);
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1']);
        $this->assertDatabaseHas('post_procurements', ['ref_id' => $b->procID, 'notice_of_award_number' => 'NOA-1']);
    }

    public function test_a_po_rename_never_gives_the_receipt_to_rows_already_on_the_new_number(): void
    {
        $lot = $this->suppliedLot('2026-0001', 'PO-9');
        Supply::query()->where('po_contract_number', 'PO-9')->update(['date_received' => '2026-12-04']);
        $other = $this->forwardedLot('NOA-1', '2026-0002');
        $this->po('NOA-1', $other->procID, ['po_contract_number' => 'PO-10']);

        $this->actingAs($this->superAdmin())->put('/pmu/NOA-1/po', ['rows' => [$lot->procID], 'po_contract_number' => 'PO-10'])
            ->assertSessionHasErrors('po_contract_number');

        $this->assertDatabaseHas('pmu_po', ['ref_id' => $lot->procID, 'po_contract_number' => 'PO-9']);
        $this->assertDatabaseHas('supplies', ['po_contract_number' => 'PO-9', 'date_received' => '2026-12-04']);
        $this->assertDatabaseMissing('supplies', ['po_contract_number' => 'PO-10']);
    }

    public function test_a_noa_rename_never_gives_the_receipt_to_prs_already_on_the_new_number(): void
    {
        $lot = $this->forwardedLot('NOA-1', '2026-0001', received: '2026-12-02 11:00:00');
        $other = $this->forwardedLot('NOA-3', '2026-0002');
        // On the new number, but not forwarded: it has no PMU record yet.
        PostProcurement::query()->where('ref_id', $other->procID)->update(['notice_of_award_number' => 'NOA-2']);

        $this->actingAs($this->superAdmin());
        $this->assertThrows(fn () => resolve(CorrectNoaNumber::class)->handle([$lot->procID => 'NOA-2']), ValidationException::class);

        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1', 'date_received' => '2026-12-02 11:00:00']);
        $this->assertDatabaseMissing('pmus', ['notice_of_award_number' => 'NOA-2']);
    }

    public function test_one_save_never_puts_a_supply_receipt_on_rows_from_another_po_number(): void
    {
        $a = $this->suppliedLot('2026-0001', 'PO-8');
        $b = $this->suppliedLot('2026-0002', 'PO-9');
        Supply::query()->where('po_contract_number', 'PO-9')->update(['date_received' => '2026-12-04']);

        $this->actingAs($this->superAdmin())->put('/pmu/NOA-1/po', ['rows' => [$a->procID, $b->procID], 'po_contract_number' => 'PO-10'])
            ->assertSessionHasErrors('po_contract_number');

        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'po_contract_number' => 'PO-8']);
        $this->assertDatabaseHas('supplies', ['po_contract_number' => 'PO-9', 'date_received' => '2026-12-04']);
        $this->assertDatabaseMissing('supplies', ['po_contract_number' => 'PO-10']);
    }

    public function test_one_save_never_puts_a_pmu_receipt_on_prs_from_another_noa_number(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001');
        $b = $this->forwardedLot('NOA-2', '2026-0002', received: '2026-12-02 11:00:00');

        $this->actingAs($this->superAdmin());
        $this->assertThrows(fn () => resolve(CorrectNoaNumber::class)->handle([$a->procID => 'NOA-3', $b->procID => 'NOA-3']), ValidationException::class);

        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1', 'date_received' => null]);
        $this->assertDatabaseMissing('pmus', ['notice_of_award_number' => 'NOA-3']);
    }

    public function test_a_refused_po_correction_uploads_nothing_to_dmas(): void
    {
        $lot = $this->suppliedLot('2026-0001', 'PO-9');
        Supply::query()->create(['po_contract_number' => 'PO-10', 'date_received' => '2026-12-04']);
        Http::fake();

        $this->actingAs($this->superAdmin())
            ->put('/pmu/NOA-1/po', ['rows' => [$lot->procID], 'po_contract_number' => 'PO-10', 'po_contract_number_file' => $this->pdf()])
            ->assertSessionHasErrors('po_contract_number');

        Http::assertNothingSent();
    }

    public function test_a_noa_correction_never_overwrites_the_remarks_of_another_pmu_record(): void
    {
        $lot = $this->forwardedLot('NOA-1', '2026-0001');
        Pmu::query()->create(['notice_of_award_number' => 'NOA-2', 'received_remarks' => 'Kept']);

        $this->actingAs($this->superAdmin());
        $this->assertThrows(fn () => resolve(CorrectNoaNumber::class)->handle([$lot->procID => 'NOA-2']), ValidationException::class);

        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-2', 'received_remarks' => 'Kept']);
    }

    public function test_a_dmas_failure_keeps_the_po_details_unsaved(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $paths = [];
        $this->fakeDmas($paths, '<response success="false" error="[901]Session expired or Invalid ticket" xmlns="" />');

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => '2026-03-0052', 'po_contract_number_file' => $this->pdf()])
            ->assertSessionHasErrors(['po_contract_number_file' => 'DMAS: Session expired or Invalid ticket']);

        $this->assertDatabaseMissing('pmu_po', ['ref_id' => $a->procID]);
    }

    public function test_forward_to_supply_writes_stage_14_and_the_supply_row(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $complete = [
            'po_date' => '2026-12-03', 'po_contract_number' => 'PO-9', 'contract_amount' => 5000,
            'contract_signing_date' => '2026-12-04', 'po_contract_number_link' => 'https://docs/po.pdf',
            'date_po_receipt_by_supplier' => '2026-12-05', 'date_coa_stamped_received' => '2026-12-05',
        ];

        // Incomplete (no COA stamp): refused, as in v1.
        $this->po('NOA-1', $a->procID, [...$complete, 'date_coa_stamped_received' => null]);
        $this->actingAs($this->user)->post('/pmu/NOA-1/forward', ['rows' => [$a->procID], 'actual_date_forwarded' => '2026-12-07T10:00']);
        $this->assertSame('Incomplete Data', session('inertia.flash_data')['alert']['title'] ?? null);
        $this->assertDatabaseMissing('pr_lot_prstage', ['procID' => $a->procID, 'pr_stage_id' => 14]);

        PmuPo::query()->where('ref_id', $a->procID)->update(['date_coa_stamped_received' => '2026-12-05']);

        $this->actingAs($this->user)
            ->post('/pmu/NOA-1/forward', ['rows' => [$a->procID], 'actual_date_forwarded' => '2026-12-07T10:00'])
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'manual_status' => 'forwarded_to_supply', 'forwarded_to_supply_at' => '2026-12-07 10:00:00']);
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $a->procID, 'pr_stage_id' => 14, 'stage_history' => '7', 'actual_date_forwarded' => '2026-12-07 10:00:00']);
        $this->assertDatabaseHas('supplies', ['po_contract_number' => 'PO-9', 'date_forwarded' => '2026-12-07']);

        // Forwarding again updates the stage 14 row instead of adding one.
        $this->actingAs($this->user)->post('/pmu/NOA-1/forward', ['rows' => [$a->procID], 'actual_date_forwarded' => '2026-12-07T15:30']);
        $this->assertSame(1, DB::table('pr_lot_prstage')->where('procID', $a->procID)->where('pr_stage_id', 14)->count());
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $a->procID, 'pr_stage_id' => 14, 'actual_date_forwarded' => '2026-12-07 15:30:00']);
    }

    public function test_noa_remarks_and_v1_urls(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001', received: '2026-12-02 11:00:00');

        $this->actingAs($this->user)->put('/pmu/NOA-1/remarks', ['remarks' => 'Missing NTP'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1', 'received_remarks' => 'Missing NTP']);

        $this->actingAs($this->user)->get('/pmu/NOA-1/view')->assertRedirect('/pmu?view=NOA-1');
    }

    public function test_the_noa_details_modal_loads_the_nois_prs_on_demand(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001');

        $this->actingAs($this->user)
            ->get('/pmu?filter[tab]=pending&view=NOA-1')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('pmu/index')
                ->reloadOnly('noaDetails', fn (Assert $reload): Assert => $reload
                    ->where('noaDetails.noa', 'NOA-1')
                    ->has('noaDetails.rows', 1)
                    ->where('noaDetails.rows.0.pr_number', '2026-0001')));
    }

    public function test_the_pr_number_opens_the_procurements_view_details_modal(): void
    {
        $procurement = $this->forwardedLot('NOA-1', '2026-0001', received: '2026-12-02 11:00:00');
        $id = $procurement->procID;

        $this->actingAs($this->user)
            ->get('/pmu')
            ->assertInertia(fn (Assert $page): Assert => $page->where('details', null)->missing('stageHistory'));

        // Same permission as the Procurements view (view_procurement).
        $this->actingAs($this->user)->get("/pmu?pr={$id}")->assertForbidden();

        $this->user->givePermissionTo(Permission::findOrCreate('view_procurement', 'web'));
        $this->actingAs($this->user)
            ->get("/pmu?pr={$id}&edit=NOA-1&history=lot")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('pmu/index')
                ->where('details.procID', $id)
                ->where('details.pr_number', '2026-0001')
                ->has('details.steps')
                // The Update modal stays open under it.
                ->where('edit.noa', 'NOA-1')
                ->reloadOnly('stageHistory', fn (Assert $reload): Assert => $reload->has('stageHistory')));

        $this->actingAs($this->user)->get('/pmu?pr=NOPE')->assertNotFound();
    }

    public function test_update_opens_as_a_modal_over_the_list(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001', received: '2026-12-02 11:00:00');
        Pmu::query()->where('notice_of_award_number', 'NOA-1')->update(['received_remarks' => 'Missing NTP']);

        // v1's page URL: the list on the Received tab with the modal open; the query is kept.
        $this->actingAs($this->user)->get('/pmu/NOA-1/edit?page=2')
            ->assertRedirect('/pmu?'.http_build_query(['page' => 2, 'filter' => ['tab' => 'received'], 'edit' => 'NOA-1']));

        $this->actingAs($this->user)->get('/pmu?filter[tab]=received')
            ->assertInertia(fn (Assert $page): Assert => $page->where('edit', null));
        $this->actingAs($this->user)
            ->get('/pmu?filter[tab]=received&edit=NOA-1')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('pmu/index')
                ->where('edit.noa', 'NOA-1')
                ->where('edit.remarks', 'Missing NTP')
                ->has('edit.rows', 1));

        $this->actingAs($this->user)->get('/pmu?edit=NOPE')->assertNotFound();

        // Same permission as v1's page (update_pmu).
        $viewer = User::factory()->create();
        $viewer->givePermissionTo(Permission::findOrCreate('view_any_pmu', 'web'));
        $this->actingAs($viewer)->get('/pmu?edit=NOA-1')->assertForbidden();

        // Actions return to the list with the modal open.
        $this->actingAs($this->user)->from('/pmu?edit=NOA-1')->put('/pmu/NOA-1/remarks', ['remarks' => 'OK'])
            ->assertRedirect('/pmu?edit=NOA-1');
    }

    public function test_po_edit_ignores_rows_of_another_noa(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $other = $this->forwardedLot('NOA-2', '2026-0002', 5000, '2026-12-02 03:00:00');

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID, $other->procID, 'NOPE'], 'po_contract_number' => 'PO-9'])
            ->assertSessionHasNoErrors();

        $this->assertDatabaseCount('pmu_po', 1);
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID]);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$other->procID], 'po_contract_number' => 'PO-9'])
            ->assertSessionHasErrors('rows');
    }

    public function test_a_forwarded_po_document_is_only_changed_by_an_upload(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $this->po('NOA-1', $a->procID, ['manual_status' => 'forwarded_to_supply', 'po_contract_number_link' => 'http://docs/signed.pdf']);

        foreach (['', 'http://docs/other.pdf'] as $link) {
            $this->actingAs($this->user)
                ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'po_contract_number_link' => $link])
                ->assertSessionHasNoErrors();
            $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'po_contract_number' => 'PO-9', 'po_contract_number_link' => 'http://docs/signed.pdf']);
        }
    }

    public function test_noa_details_need_view_pmu_and_receiving_again_changes_nothing(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001', 1000, '2026-12-02 03:00:00');
        $this->actingAs($this->user)->post('/pmu/receive', ['noas' => ['NOA-1'], 'date_received' => '2026-12-07T10:00'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1', 'date_received' => '2026-12-02 03:00:00']);

        $lister = User::factory()->create();
        $lister->givePermissionTo('view_any_pmu');
        $this->actingAs($lister)->get('/pmu?view=NOA-1')->assertOk();
        $this->actingAs($lister)->get('/pmu?view=NOA-1', [
            'X-Inertia' => 'true',
            'X-Inertia-Version' => (string) Inertia::getVersion(),
            'X-Inertia-Partial-Component' => 'pmu/index',
            'X-Inertia-Partial-Data' => 'noaDetails',
        ])->assertForbidden();
    }
}
