<?php

namespace Tests\Feature\Procurements;

use App\Actions\Procurements\UpdateProcurement;
use App\Http\Requests\Procurements\ProcurementRequest;
use App\Models\Audit;
use App\Models\BACApprovedPR;
use App\Models\BACType;
use App\Models\Category;
use App\Models\ClusterCommittee;
use App\Models\Division;
use App\Models\EndUser;
use App\Models\FundSource;
use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\ProvinceHuc;
use App\Models\ScheduleForProcurement;
use App\Models\User;
use App\Models\VenueSpecific;
use App\Support\ProcurementViewData;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Create and Edit (v1 ProcurementCreatePage / ProcurementEditPage
 * confirmSave): the rows v1 writes for the same form.
 */
class ProcurementSaveTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    /** @var array<string, mixed> */
    private array $form;

    private Category $category;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        Date::setTestNow('2026-12-07 09:15:30');
        Cache::flush();
        config(['dmas.user' => 'svc', 'dmas.password' => 'pw', 'dmas.base_url' => 'http://dmas.test']);
        Http::preventStrayRequests();

        $this->user = User::factory()->create();
        foreach (['view_any_procurement', 'create_procurement', 'update_procurement'] as $name) {
            $this->user->givePermissionTo(Permission::findOrCreate($name, 'web'));
        }

        // Seeded rows every PR starts on (Mode 1, Stage 1).
        ModeOfProcurement::factory()->create(['id' => 1]);
        ProcurementStage::factory()->create(['id' => 1]);
        ProcurementStage::factory()->create(['id' => 3]);
        ProcurementStage::factory()->create(['id' => 7]);

        $bac = BACType::query()->create(['abbreviation' => 'CAT A', 'name' => 'Category A', 'slug' => 'cat-a']);
        $this->category = Category::factory()->create(['category' => 'Drugs & Medicines', 'bac_type_id' => $bac->id]);

        $this->form = [
            'pr_number' => '2026-0042',
            'procurement_program_project' => 'Purchase of medicines',
            'procurement_type' => 'perLot',
            'date_receipt' => '2026-12-01',
            'dtrack_no' => '',
            'unicode' => 'UC-1',
            'divisions_id' => Division::factory()->create()->id,
            'cluster_committees_id' => ClusterCommittee::factory()->create()->id,
            'category_id' => $this->category->id,
            'venue_specific_id' => VenueSpecific::query()->create(['name' => 'Iloilo City Hall', 'slug' => 'ich', 'is_active' => true])->id,
            'venue_province_huc_id' => ProvinceHuc::query()->create(['province_huc' => 'Iloilo City', 'slug' => 'ic', 'is_active' => true])->id,
            'approved_ppmp' => true,
            'app_updated' => false,
            'immediate_date_needed' => 'ASAP',
            'date_needed' => 'January 2027',
            'end_users_id' => EndUser::factory()->create()->id,
            'early_procurement' => false,
            'fund_source_id' => FundSource::query()->create(['fundsources' => 'GAA 2026', 'slug' => 'gaa', 'is_active' => true])->id,
            'expense_class' => '',
            'abc' => '75,000.50',
            'items' => [],
        ];
    }

    protected function tearDown(): void
    {
        Date::setTestNow();

        parent::tearDown();
    }

    public function test_create_needs_create_procurement(): void
    {
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_any_procurement');

        $this->actingAs($viewer)->get('/procurements/create')->assertForbidden();
        // The modal on the list checks the same permission.
        $this->actingAs($viewer)->get('/procurements?create=1')->assertForbidden();
    }

    public function test_v1_page_url_opens_the_new_procurement_modal(): void
    {
        $this->actingAs($this->user)
            ->get('/procurements/create?early=1')
            ->assertRedirect('/procurements?early=1&create=1');

        $this->actingAs($this->user)
            ->get('/procurements?create=1&early=1')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('procurements/index')
                ->where('form.mode', 'create')
                ->where('form.procurement.pr_number', '')
                ->where('form.procurement.early_procurement', true)
                ->where('form.canConvertType', true)
                ->has('form.options.categories'));
    }

    public function test_review_validates_without_saving(): void
    {
        // "Save" (review) keeps the modal open.
        $this->actingAs($this->user)
            ->from('/procurements?page=2&create=1')
            ->post('/procurements?page=2&create=1', [...$this->form, 'review' => true])
            ->assertRedirect('/procurements?page=2&create=1')
            ->assertSessionHasNoErrors();

        $this->assertDatabaseCount('procurements', 0);

        // "Confirm & Save": back to the list's page, modal closed.
        $this->actingAs($this->user)
            ->post('/procurements?page=2&create=1&early=1', $this->form)
            ->assertRedirect('/procurements?page=2');
        $this->assertDatabaseCount('procurements', 1);
    }

    public function test_v1_validation(): void
    {
        Procurement::factory()->create(['pr_number' => '2026-0042']);

        $this->actingAs($this->user)
            ->post('/procurements', [...$this->form, 'unicode' => '', 'abc' => '0', 'pr_number' => '2026-0042'])
            ->assertSessionHasErrors([
                'pr_number' => 'The PR Number has already been taken.',
                'unicode' => 'The UniCode field is required.',
                'abc' => 'The ABC field must be at least 1.',
            ]);

        $this->actingAs($this->user)
            ->post('/procurements', [...$this->form, 'pr_number' => '26-1'])
            ->assertSessionHasErrors(['pr_number' => 'The PR Number field format is invalid.']);

        $this->actingAs($this->user)
            ->post('/procurements', [...$this->form, 'procurement_type' => 'perItem', 'items' => [
                ['uid' => 'a', 'item_no' => 1, 'description' => '', 'amount' => '10'],
            ]])
            ->assertSessionHasErrors(['items.0.description' => 'Item Description is Empty']);

        $this->actingAs($this->user)
            ->post('/procurements', [...$this->form, 'procurement_type' => 'perItem', 'items' => [
                ['uid' => 'a', 'item_no' => 1, 'description' => 'Paper', 'amount' => ''],
                ['uid' => 'b', 'item_no' => 2, 'description' => 'Ink', 'amount' => '0'],
            ]])
            ->assertSessionHasErrors(['items.0.amount' => 'Item Amount is required'])
            ->assertSessionDoesntHaveErrors(['items.1.amount']);
    }

    public function test_create_per_lot_writes_v1_rows(): void
    {
        $this->actingAs($this->user)
            ->post('/procurements', $this->form)
            ->assertRedirect('/procurements');
        $this->assertSame('Your Procurement has been created successfully.', session('inertia.flash_data')['alert']['text'] ?? null);

        $procID = 'BAC2026-004220261207091530';
        $procurement = Procurement::query()->findOrFail($procID);

        $this->assertSame('perLot', $procurement->procurement_type);
        $this->assertSame('75000.50', (string) $procurement->abc);
        $this->assertSame('above 50k', $procurement->abc_50k);
        $this->assertSame('Drugs & Medicines - Iloilo City Hall, Iloilo City', $procurement->category_venue);
        $this->assertSame($this->category->category_type_id, $procurement->category_type_id);
        $this->assertSame((string) $this->category->bac_type_id, (string) $procurement->bac_type_id);
        $this->assertNull($procurement->dtrack_no);
        $this->assertNull($procurement->expense_class);
        $this->assertSame(1, (int) $procurement->approved_ppmp);

        $this->assertDatabaseHas('mop_lot', ['procID' => $procID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $procID, 'pr_stage_id' => 1, 'stage_history' => '1']);
        $this->assertDatabaseCount('pr_items', 0);
    }

    /** DMAS answering sign-in and upload (bodies mirror the live service's); records the upload paths. */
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

    private function pdf(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('signed.pdf', '%PDF-1.4 test');
    }

    public function test_create_uploads_the_pdf_and_saves_it_as_the_bac_approved_pr(): void
    {
        $paths = [];
        $this->fakeDmas($paths);

        $this->actingAs($this->user)
            ->post('/procurements', [...$this->form, 'document' => $this->pdf()])
            ->assertRedirect('/procurements');

        // The same DMAS path and link BAC Approved PR uses for this PR number.
        $this->assertSame(['/Bids and Awards Committee/Approved Purchase Request/Approved PRs 2026/2026-0042.pdf'], $paths);
        $this->assertDatabaseHas('bac_approved_prs', [
            'procID' => 'BAC2026-004220261207091530',
            'filepath' => 'http://dmas.test/docs/Bids%20and%20Awards%20Committee/Approved%20Purchase%20Request/Approved%20PRs%202026/2026-0042.pdf',
        ]);
    }

    public function test_a_dmas_failure_keeps_the_new_pr_and_says_the_pdf_is_missing(): void
    {
        $paths = [];
        $this->fakeDmas($paths, '<response success="false" error="[901]Session expired or Invalid ticket" xmlns="" />');

        $this->actingAs($this->user)
            ->from('/procurements?create=1')
            ->post('/procurements?create=1', [...$this->form, 'document' => $this->pdf()])
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('procurements', ['pr_number' => '2026-0042']);
        $this->assertSame('Saved without the PDF', session('inertia.flash_data.alert.title'));
        $this->assertDatabaseCount('bac_approved_prs', 0);
    }

    public function test_an_unexpected_error_attaching_the_pdf_does_not_read_as_a_failed_save(): void
    {
        Exceptions::fake();
        $paths = [];
        $this->fakeDmas($paths);
        BACApprovedPR::saving(fn (): never => throw new RuntimeException('boom'));

        $this->actingAs($this->user)
            ->from('/procurements?create=1')
            ->post('/procurements?create=1', [...$this->form, 'document' => $this->pdf()])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('procurements', ['pr_number' => '2026-0042']);
        $this->assertSame('Saved without the PDF', session('inertia.flash_data.alert.title'));
        Exceptions::assertReported(RuntimeException::class);
    }

    public function test_only_a_pdf_is_accepted_and_review_does_not_upload(): void
    {
        $this->actingAs($this->user)
            ->from('/procurements?create=1')
            ->post('/procurements?create=1', [...$this->form, 'document' => UploadedFile::fake()->create('a.docx', 10)])
            ->assertSessionHasErrors(['document' => 'The Approved PR Document must be a PDF.']);

        // "Save" (review) only validates: DMAS is not called (stray requests are blocked).
        $this->actingAs($this->user)
            ->from('/procurements?create=1')
            ->post('/procurements?create=1', [...$this->form, 'review' => true, 'document' => $this->pdf()])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseMissing('procurements', ['pr_number' => '2026-0042']);
    }

    public function test_the_pdf_size_limit_is_20_mb(): void
    {
        config(['dmas.max_upload_kb' => 20480]);
        $pdf = fn (int $kb): UploadedFile => UploadedFile::fake()->create('signed.pdf', $kb, 'application/pdf');

        // "Save" (review) only validates, so DMAS is not called.
        $this->actingAs($this->user)
            ->from('/procurements?create=1')
            ->post('/procurements?create=1', [...$this->form, 'review' => true, 'document' => $pdf(20481)])
            ->assertSessionHasErrors('document');

        $this->actingAs($this->user)
            ->from('/procurements?create=1')
            ->post('/procurements?create=1', [...$this->form, 'review' => true, 'document' => $pdf(20480)])
            ->assertSessionHasNoErrors();
    }

    public function test_edit_replaces_or_adds_the_bac_approved_pr_link_and_shows_the_current_one(): void
    {
        config(['dmas.max_upload_kb' => 20480]);

        $procurement = Procurement::factory()->create(['pr_number' => '2026-0042']);
        $id = $procurement->procID;

        $this->actingAs($this->user)->get("/procurements?edit={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page->where('form.approvedPrUrl', null)->where('form.maxUploadMb', 20));

        // No file: nothing is created or changed (DMAS not called).
        $this->actingAs($this->user)->put("/procurements/{$id}", $this->form)->assertSessionHasNoErrors();
        $this->assertDatabaseCount('bac_approved_prs', 0);

        // A PR with no approved PR yet gets one; a later upload replaces its link, keeping the remarks.
        $paths = [];
        $this->fakeDmas($paths);
        $this->actingAs($this->user)->put("/procurements/{$id}", [...$this->form, 'document' => $this->pdf()])->assertSessionHasNoErrors();
        $link = 'http://dmas.test/docs/Bids%20and%20Awards%20Committee/Approved%20Purchase%20Request/Approved%20PRs%202026/2026-0042.pdf';
        $this->assertDatabaseHas('bac_approved_prs', ['procID' => $id, 'filepath' => $link]);

        BACApprovedPR::query()->where('procID', $id)->update(['filepath' => 'http://old/x.pdf', 'remarks' => 'Keep me']);
        $this->actingAs($this->user)->put("/procurements/{$id}", [...$this->form, 'document' => $this->pdf()])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('bac_approved_prs', ['procID' => $id, 'filepath' => $link, 'remarks' => 'Keep me']);
        $this->assertDatabaseCount('bac_approved_prs', 1);

        $this->actingAs($this->user)->get("/procurements?edit={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page->where('form.approvedPrUrl', $link));
    }

    public function test_create_per_item_saves_items_in_reverse_like_v1(): void
    {
        $this->actingAs($this->user)
            ->post('/procurements', [...$this->form, 'procurement_type' => 'perItem', 'abc' => '1', 'items' => [
                ['uid' => 'a', 'item_no' => 1, 'description' => 'Paracetamol', 'amount' => '1,000.00'],
                ['uid' => 'b', 'item_no' => 2, 'description' => 'Amoxicillin', 'amount' => '2500.25'],
            ]])
            ->assertRedirect('/procurements');

        $procID = 'BAC2026-004220261207091530';
        // v1 saved array_reverse(items): the last item is "-1".
        $this->assertSame('Amoxicillin', PrItem::query()->findOrFail("{$procID}-1")->description);
        $this->assertSame('2', (string) PrItem::query()->findOrFail("{$procID}-1")->item_no);
        $this->assertSame('Paracetamol', PrItem::query()->findOrFail("{$procID}-2")->description);
        // ABC is the item total.
        $this->assertSame('3500.25', (string) Procurement::query()->findOrFail($procID)->abc);

        foreach (["{$procID}-1", "{$procID}-2"] as $prItemID) {
            $this->assertDatabaseHas('mop_item', ['procID' => $procID, 'prItemID' => $prItemID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1]);
            $this->assertDatabaseHas('pr_item_prstage', ['procID' => $procID, 'prItemID' => $prItemID, 'pr_stage_id' => 1, 'stage_history' => '1']);
        }
        $this->assertDatabaseCount('mop_lot', 0);
    }

    public function test_edit_updates_and_returns_to_the_list(): void
    {
        $procurement = Procurement::factory()->create(['pr_number' => '2026-0042']);
        $id = $procurement->procID;

        // v1's page URL opens the Edit modal on the list, keeping its query.
        $this->actingAs($this->user)
            ->get("/procurements/{$id}/edit?page=2&filter%5Bdivision%5D=3")
            ->assertRedirect("/procurements?page=2&filter%5Bdivision%5D=3&edit={$id}");

        $this->actingAs($this->user)
            ->get('/procurements')
            ->assertInertia(fn (Assert $page): Assert => $page->where('form', null));

        $this->actingAs($this->user)
            ->get("/procurements?page=2&edit={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('procurements/index')
                ->where('form.mode', 'edit')
                ->where('form.procID', $id)
                ->where('form.procurement.pr_number', '2026-0042')
                ->has('form.options.divisions'));

        // "Save" (review) keeps the modal open.
        $this->actingAs($this->user)
            ->from("/procurements?page=2&edit={$id}")
            ->put("/procurements/{$id}?page=2&edit={$id}", [...$this->form, 'review' => true])
            ->assertRedirect("/procurements?page=2&edit={$id}");

        // "Confirm & Save": back to the list's page, modal closed.
        $this->actingAs($this->user)
            ->put("/procurements/{$id}?page=2&edit={$id}", [...$this->form, 'procurement_program_project' => 'Renamed'])
            ->assertRedirect('/procurements?page=2');

        $this->assertSame('Renamed', $procurement->fresh()?->procurement_program_project);
    }

    public function test_the_edit_modal_needs_update_procurement(): void
    {
        $procurement = Procurement::factory()->create();
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_any_procurement');

        $this->actingAs($viewer)->get("/procurements/{$procurement->procID}/edit")->assertForbidden();
        $this->actingAs($viewer)->get("/procurements?edit={$procurement->procID}")->assertForbidden();
        $this->actingAs($this->user)->get('/procurements?edit=NOPE')->assertNotFound();
    }

    public function test_edit_with_a_blank_pr_number_generates_one(): void
    {
        $procurement = Procurement::factory()->create(['pr_number' => null]);
        DB::table('pr_counters')->insert(['year' => 2027, 'last_number' => 7]);

        $this->actingAs($this->user)
            ->put("/procurements/{$procurement->procID}", [...$this->form, 'pr_number' => '', 'early_procurement' => true])
            ->assertSessionHasNoErrors();

        // Early Procurement takes next year's series.
        $this->assertSame('2027-0008', $procurement->fresh()?->pr_number);
    }

    public function test_type_conversion_rules(): void
    {
        // Untouched Per Lot PR: may become Per Item; lot rows stay as history.
        $lot = Procurement::factory()->create(['pr_number' => '2026-0042']);
        MopLot::query()->create(['procID' => $lot->procID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
        DB::table('pr_lot_prstage')->insert(['procID' => $lot->procID, 'pr_stage_id' => 1, 'stage_history' => '1']);

        $this->actingAs($this->user)
            ->put("/procurements/{$lot->procID}", [...$this->convertForm(), ...$this->confirmation($lot)])
            ->assertSessionHasNoErrors();

        $this->assertSame('perItem', $lot->fresh()?->procurement_type);
        $this->assertDatabaseHas('pr_items', ['prItemID' => "{$lot->procID}-1", 'item_no' => '1']);
        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => "{$lot->procID}-1", 'pr_stage_id' => 1]);
        $this->assertDatabaseHas('mop_lot', ['procID' => $lot->procID]);

        // Per Item -> Per Lot is never allowed.
        $this->actingAs($this->user)
            ->put("/procurements/{$lot->procID}", [...$this->form, 'procurement_type' => 'perLot'])
            ->assertSessionHasErrors(['procurement_type' => ProcurementRequest::TYPE_LOCKED]);

        // A Per Lot PR forwarded from the MOP stage is locked.
        $moved = Procurement::factory()->create(['pr_number' => '2026-0050']);
        DB::table('pr_lot_prstage')->insert(['procID' => $moved->procID, 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-12-05 10:00:00']);
        $this->actingAs($this->user)
            ->put("/procurements/{$moved->procID}", [...$this->form, 'pr_number' => '2026-0050', 'procurement_type' => 'perItem', 'items' => [
                ['uid' => 'x', 'item_no' => 1, 'description' => 'Gloves', 'amount' => '100'],
            ]])
            ->assertSessionHasErrors(['procurement_type' => ProcurementRequest::TYPE_LOCKED]);
        $this->assertSame('perLot', $moved->fresh()?->procurement_type);
    }

    /** A Per Lot PR whose MOP page was used: bidding, SVP, award, stage 3 and a remark. */
    private function prWithMopData(string $prNumber = '2026-0042'): Procurement
    {
        $pr = Procurement::factory()->create(['pr_number' => $prNumber]);
        $id = $pr->procID;
        $other = Procurement::factory()->create(['pr_number' => '2026-0099']);

        foreach ([$id, $other->procID] as $ref) {
            // The other PR uses the same uid, so a delete by mop_uid alone would wipe it too.
            DB::table('mop_lot')->insert(['procID' => $ref, 'uid' => 'MOP-2-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
            DB::table('bid_schedules')->insert(['ref_id' => $ref, 'mop_uid' => 'MOP-2-1', 'ib_number' => 'IB-1']);
            DB::table('pr_svps')->insert(['ref_id' => $ref, 'mop_uid' => 'MOP-2-1']);
            DB::table('post_procurements')->insert(['ref_id' => $ref]);
            DB::table('pr_lot_prstage')->insert(['procID' => $ref, 'pr_stage_id' => 3]);
        }

        return $pr;
    }

    /** @return array<string, mixed> */
    private function convertForm(): array
    {
        return [...$this->form, 'procurement_type' => 'perItem', 'items' => [
            ['uid' => 'x', 'item_no' => 1, 'description' => 'Gloves', 'amount' => '100'],
        ]];
    }

    /** @return array<string, mixed> what the password dialog adds on the final save */
    private function confirmation(Procurement $pr): array
    {
        return ['confirm_conversion' => true, 'current_password' => 'password', 'conversion_version' => $pr->conversionVersion()];
    }

    private function untouchedPr(string $prNumber = '2026-0042'): Procurement
    {
        $pr = Procurement::factory()->create(['pr_number' => $prNumber]);
        MopLot::query()->create(['procID' => $pr->procID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
        DB::table('pr_lot_prstage')->insert(['procID' => $pr->procID, 'pr_stage_id' => 1]);

        return $pr;
    }

    public function test_an_untouched_pr_needs_the_password_and_keeps_its_lot_rows(): void
    {
        $pr = $this->untouchedPr();
        $url = "/procurements/{$pr->procID}";

        $this->actingAs($this->user)->put($url, $this->convertForm())
            ->assertSessionHasErrors('conversion_version');
        $this->actingAs($this->user)->put($url, [...$this->convertForm(), ...$this->confirmation($pr), 'confirm_conversion' => false])
            ->assertSessionHasErrors('confirm_conversion');
        $this->actingAs($this->user)->put($url, [...$this->convertForm(), ...$this->confirmation($pr), 'current_password' => 'wrong'])
            ->assertSessionHasErrors('current_password');
        $this->assertSame('perLot', $pr->fresh()?->procurement_type);

        $this->actingAs($this->user)->put($url, [...$this->convertForm(), ...$this->confirmation($pr)])
            ->assertSessionHasNoErrors();
        $this->assertSame('perItem', $pr->fresh()?->procurement_type);
        $this->assertDatabaseHas('mop_lot', ['procID' => $pr->procID]);
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $pr->procID]);
    }

    public function test_an_untouched_pr_with_a_purchase_order_cannot_be_converted(): void
    {
        $pr = $this->untouchedPr();
        DB::table('pmu_po')->insert(['ref_id' => $pr->procID]);

        $this->actingAs($this->user)
            ->put("/procurements/{$pr->procID}", [...$this->convertForm(), ...$this->confirmation($pr)])
            ->assertSessionHasErrors(['procurement_type' => ProcurementRequest::TYPE_LOCKED]);
        $this->assertSame('perLot', $pr->fresh()?->procurement_type);
    }

    public function test_mop_data_changed_after_the_review_refuses_the_conversion(): void
    {
        $edited = $this->prWithMopData();
        $confirmation = $this->confirmation($edited);
        // Same number of rows, different content.
        DB::table('bid_schedules')->where('ref_id', $edited->procID)->update(['ib_number' => 'IB-2']);

        $gained = $this->untouchedPr('2026-0050');
        $stale = $this->confirmation($gained);
        DB::table('pr_svps')->insert(['ref_id' => $gained->procID, 'mop_uid' => 'MOP-1-1']);

        $this->actingAs($this->user)
            ->put("/procurements/{$edited->procID}", [...$this->convertForm(), ...$confirmation])
            ->assertSessionHasErrors(['conversion_version' => Procurement::CONVERSION_STALE]);
        $this->actingAs($this->user)
            ->put("/procurements/{$gained->procID}", [...$this->convertForm(), 'pr_number' => '2026-0050', ...$stale])
            ->assertSessionHasErrors('conversion_version');

        $this->assertDatabaseHas('mop_lot', ['procID' => $edited->procID]);
        $this->assertDatabaseHas('pr_svps', ['ref_id' => $gained->procID, 'deleted_at' => null]);
        $this->assertDatabaseCount('pr_items', 0);

        // Editing the PR without converting is not affected by MOP saves.
        $this->actingAs($this->user)
            ->put("/procurements/{$edited->procID}", $this->form)
            ->assertSessionHasNoErrors();
    }

    public function test_item_history_shows_the_change_to_per_item(): void
    {
        // Auditing is off in the console, where tests run.
        config(['audit.console' => true]);

        foreach (['untouched' => $this->untouchedPr('2026-0051'), 'reset' => $this->prWithMopData()] as $case => $pr) {
            $this->actingAs($this->user)
                ->put("/procurements/{$pr->procID}", [...$this->convertForm(), 'pr_number' => $pr->pr_number, ...$this->confirmation($pr)])
                ->assertSessionHasNoErrors();

            $history = ProcurementViewData::stageHistory($pr->refresh(), "{$pr->procID}-1");
            $this->assertSame(1, collect($history)->where('stage', 'Change to per item')->count(), $case);
            $this->assertSame('Change to per item', $history[count($history) - 1]['stage'], $case);
        }

        $created = Procurement::factory()->perItem()->create(['pr_number' => '2026-0060']);
        $this->assertSame([], ProcurementViewData::stageHistory($created, "{$created->procID}-1"));
    }

    public function test_the_edit_form_lists_the_lot_schedules(): void
    {
        $pr = $this->untouchedPr();
        $schedule = ScheduleForProcurement::query()->create(['ib_number' => 'IB-9', 'opening_of_bids' => '2026-12-01', 'project_name' => 'Gloves', 'google_drive_link' => 'https://example.com', 'ABC' => 100, 'two_percent' => 2, 'five_percent' => 5, 'thirty_percent' => 30]);
        $schedule->items()->create(['itemable_UID' => $pr->procID, 'itemable_type' => 'perLot']);

        $this->actingAs($this->user)
            ->get("/procurements?edit={$pr->procID}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('form.conversionVersion', $pr->conversionVersion())
                ->where('form.lotSchedules', [['ib_number' => 'IB-9', 'project_name' => 'Gloves']]));
    }

    public function test_a_per_lot_pr_with_mop_data_converts_after_confirmation_and_password(): void
    {
        $pr = $this->prWithMopData();
        $other = Procurement::query()->where('pr_number', '2026-0099')->sole();
        $this->assertTrue($pr->conversionNeedsConfirm());
        foreach ([$pr->procID, $other->procID] as $ref) {
            DB::table('pr_lot_remark')->insert(['procID' => $ref, 'remark_history' => now()]);
            DB::table('ntf_bid_schedules')->insert(['uid' => 'MOP-2-1-1', 'ref_id' => $ref, 'mop_uid' => 'MOP-2-1']);
        }

        $this->actingAs($this->user)
            ->put("/procurements/{$pr->procID}", [...$this->convertForm(), ...$this->confirmation($pr)])
            ->assertSessionHasNoErrors();

        $this->assertSame('perItem', $pr->fresh()?->procurement_type);
        // Fresh Per Item PR: item at Mode 1 / Stage 1, and no lot MOP data left.
        $this->assertDatabaseHas('mop_item', ['prItemID' => "{$pr->procID}-1", 'mode_of_procurement_id' => 1]);
        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => "{$pr->procID}-1", 'pr_stage_id' => 1]);
        // [key column, soft-deleted?]
        $tables = ['mop_lot' => ['procID', false], 'pr_lot_prstage' => ['procID', false], 'bid_schedules' => ['ref_id', true], 'pr_svps' => ['ref_id', true], 'post_procurements' => ['ref_id', true], 'pr_lot_remark' => ['procID', false], 'ntf_bid_schedules' => ['ref_id', true]];
        foreach ($tables as $table => [$column, $soft]) {
            $live = fn (string $ref): int => DB::table($table)->where($column, $ref)->when($soft, fn ($q) => $q->whereNull('deleted_at'))->count();
            $this->assertSame(0, $live($pr->procID), $table);
            // The other PR (same mop_uid) is untouched.
            $this->assertSame(1, $live($other->procID), "{$table} of the other PR");
        }
        $this->assertDatabaseHas('audits', ['auditable_id' => $pr->procID, 'event' => 'mop_reset']);
    }

    public function test_converting_a_pr_with_mop_data_needs_the_confirmation_and_the_right_password(): void
    {
        $pr = $this->prWithMopData();
        $url = "/procurements/{$pr->procID}";
        $version = ['conversion_version' => $pr->conversionVersion()];

        $this->actingAs($this->user)->put($url, [...$this->convertForm(), ...$version])
            ->assertSessionHasErrors('confirm_conversion');
        $this->actingAs($this->user)->put($url, [...$this->convertForm(), ...$version, 'confirm_conversion' => true])
            ->assertSessionHasErrors('current_password');
        $this->actingAs($this->user)->put($url, [...$this->convertForm(), ...$version, 'confirm_conversion' => true, 'current_password' => 'wrong'])
            ->assertSessionHasErrors('current_password');

        $this->assertSame('perLot', $pr->fresh()?->procurement_type);
        $this->assertDatabaseHas('mop_lot', ['procID' => $pr->procID]);
        $this->assertDatabaseCount('pr_items', 0);

        // "Save" (review) only validates: no confirmation or password yet, nothing deleted.
        $this->actingAs($this->user)->put($url, [...$this->convertForm(), 'review' => true])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('mop_lot', ['procID' => $pr->procID]);
    }

    public function test_a_forwarded_pr_or_one_with_a_purchase_order_cannot_be_converted(): void
    {
        $forwarded = $this->prWithMopData();
        DB::table('pr_lot_prstage')->insert(['procID' => $forwarded->procID, 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-12-05 10:00:00']);
        $this->assertFalse($forwarded->canConvertWithReset());

        $withPo = $this->prWithMopData('2026-0050');
        DB::table('pmu_po')->insert(['ref_id' => $withPo->procID]);
        $this->assertFalse($withPo->canConvertWithReset());

        $this->actingAs($this->user)
            ->put("/procurements/{$withPo->procID}", [...$this->convertForm(), 'pr_number' => '2026-0050', 'confirm_conversion' => true, 'current_password' => 'password'])
            ->assertSessionHasErrors(['procurement_type' => ProcurementRequest::TYPE_LOCKED]);
        $this->assertDatabaseHas('mop_lot', ['procID' => $withPo->procID]);
    }

    public function test_the_edit_form_reports_the_conversion_and_what_it_would_delete(): void
    {
        $pr = $this->prWithMopData();

        $this->actingAs($this->user)
            ->get("/procurements?edit={$pr->procID}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('form.canConvertType', true)
                ->where('form.conversionNeedsConfirm', true)
                ->where('form.lotMopSummary.0', ['label' => 'Modes of Procurement', 'count' => 1]));
    }

    public function test_edit_items_are_matched_renumbered_and_removed(): void
    {
        $procurement = Procurement::factory()->perItem()->create(['pr_number' => '2026-0042']);
        $id = $procurement->procID;
        foreach ([['-1', '2', 'Second'], ['-2', '1', 'First']] as [$suffix, $no, $description]) {
            PrItem::factory()->create(['procID' => $id, 'prItemID' => $id.$suffix, 'item_no' => $no, 'description' => $description, 'amount' => 10]);
        }

        $this->actingAs($this->user)
            ->put("/procurements/{$id}", [...$this->form, 'procurement_type' => 'perItem', 'items' => [
                // "First" is removed; "Second" moves up to item 1; a new item is added.
                ['uid' => $id.'-1', 'prItemID' => $id.'-1', 'item_no' => 2, 'description' => 'Second (edited)', 'amount' => '20'],
                ['uid' => 'new', 'prItemID' => null, 'item_no' => 3, 'description' => 'Third', 'amount' => '30'],
            ]])
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('pr_items', ['prItemID' => $id.'-1', 'item_no' => '1', 'description' => 'Second (edited)']);
        // New item: the next unused suffix (v1 reused "-2" here).
        $this->assertDatabaseHas('pr_items', ['prItemID' => $id.'-3', 'item_no' => '2', 'description' => 'Third']);
        $this->assertDatabaseMissing('pr_items', ['prItemID' => $id.'-2']);
        $this->assertDatabaseCount('pr_items', 2);
        $this->assertSame('50.00', (string) $procurement->fresh()?->abc);
    }

    public function test_the_edit_form_audits_each_item_it_adds_changes_or_removes(): void
    {
        $pr = Procurement::factory()->perItem()->create(['pr_number' => '2026-0044']);
        $id = $pr->procID;
        foreach ([1 => 'Edited', 2 => 'Untouched', 3 => 'Removed'] as $no => $description) {
            PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-{$no}", 'item_no' => (string) $no, 'description' => $description, 'amount' => 10]);
        }
        config(['audit.console' => true]);

        $row = fn (?string $itemId, int $no, string $description, string $amount): array => ['uid' => $itemId ?? 'new', 'prItemID' => $itemId, 'item_no' => $no, 'description' => $description, 'amount' => $amount];

        $this->actingAs($this->user)
            ->put("/procurements/{$id}", [...$this->form, 'pr_number' => '2026-0044', 'procurement_type' => 'perItem', 'items' => [
                $row("{$id}-1", 1, 'Edited', '25'),
                $row("{$id}-2", 2, 'Untouched', '10'),
                $row(null, 3, 'Added', '30'),
            ]])
            ->assertSessionHasNoErrors();

        $rows = Audit::query()->where('auditable_type', PrItem::class)->get()
            ->map(fn (Audit $a): string => $a->getAttribute('event').' '.$a->getAttribute('auditable_id'))->sort()->values()->all();

        $this->assertSame(["created {$id}-4", "deleted {$id}-3", "updated {$id}-1"], $rows);
    }

    public function test_edit_rejects_an_empty_item_amount(): void
    {
        $procurement = Procurement::factory()->perItem()->create(['pr_number' => '2026-0043']);
        $id = $procurement->procID;
        PrItem::factory()->create(['procID' => $id, 'prItemID' => $id.'-1', 'item_no' => '1', 'description' => 'Paper', 'amount' => 10]);

        $this->actingAs($this->user)
            ->put("/procurements/{$id}", [...$this->form, 'procurement_type' => 'perItem', 'items' => [
                ['uid' => $id.'-1', 'prItemID' => $id.'-1', 'item_no' => 1, 'description' => 'Paper', 'amount' => ''],
            ]])
            ->assertSessionHasErrors(['items.0.amount' => 'Item Amount is required']);

        $this->assertDatabaseHas('pr_items', ['prItemID' => $id.'-1', 'amount' => 10]);
    }

    public function test_a_new_item_does_not_take_over_another_items_id(): void
    {
        $procurement = Procurement::factory()->perItem()->create(['pr_number' => '2026-0042']);
        $id = $procurement->procID;
        foreach ([1, 2, 3] as $n) {
            PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-{$n}", 'item_no' => (string) $n, 'description' => "Item {$n}", 'amount' => 10]);
        }
        $row = fn (int $n): array => ['uid' => "{$id}-{$n}", 'prItemID' => "{$id}-{$n}", 'item_no' => $n, 'description' => "Item {$n}", 'amount' => '10'];

        // "Item 2" is removed and a new one added at position 3, where v1 overwrote "Item 3".
        $this->actingAs($this->user)
            ->put("/procurements/{$id}", [...$this->form, 'procurement_type' => 'perItem', 'items' => [
                $row(1), $row(3),
                ['uid' => 'new', 'prItemID' => null, 'item_no' => 3, 'description' => 'New', 'amount' => '5'],
            ]])
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('pr_items', ['prItemID' => "{$id}-3", 'description' => 'Item 3']);
        $this->assertDatabaseHas('pr_items', ['prItemID' => "{$id}-4", 'description' => 'New']);
        $this->assertDatabaseCount('pr_items', 3);
    }

    public function test_a_generated_pr_number_skips_ones_already_used(): void
    {
        DB::table('pr_counters')->insert(['year' => 2026, 'last_number' => 7]);
        Procurement::factory()->create(['pr_number' => '2026-0008']);
        Procurement::factory()->create(['pr_number' => '2026-0009'])->delete();

        $this->assertSame('2026-0010', Procurement::generatePrNumber());
    }

    public function test_a_stale_edit_form_cannot_delete_someone_elses_items(): void
    {
        $this->actingAs($this->user)->post('/procurements', [...$this->form, 'procurement_type' => 'perItem', 'items' => [['item_no' => 1, 'description' => 'Gauze', 'amount' => 100]]])
            ->assertSessionHasNoErrors();
        $procurement = Procurement::query()->sole();
        $version = UpdateProcurement::version($procurement);

        // Someone else adds an item after the form was opened.
        $procurement->pr_items()->create(['procID' => $procurement->procID, 'prItemID' => $procurement->procID.'-9', 'item_no' => 2, 'description' => 'Tape', 'amount' => 5]);

        $old = [...$this->form, 'procurement_type' => 'perItem', 'items' => [['prItemID' => $procurement->procID.'-1', 'item_no' => 1, 'description' => 'Gauze', 'amount' => 100]]];
        $this->actingAs($this->user)->put("/procurements/{$procurement->procID}", [...$old, 'version' => $version])
            ->assertSessionHasErrors('version');
        $this->assertDatabaseCount('pr_items', 2);
    }

    public function test_saving_an_unchanged_edit_form_with_its_version_works(): void
    {
        foreach (['perLot', 'perItem'] as $i => $type) {
            $form = [...$this->form, 'pr_number' => '2026-010'.$i, 'procurement_type' => $type, 'abc' => 100,
                'items' => $type === 'perItem' ? [['item_no' => 1, 'description' => 'Gauze', 'amount' => 100]] : []];
            $this->actingAs($this->user)->post('/procurements', $form)->assertSessionHasNoErrors();
            $procurement = Procurement::query()->where('pr_number', $form['pr_number'])->sole();

            $opened = [];
            $this->actingAs($this->user)->get("/procurements?edit={$procurement->procID}")
                ->assertInertia(function (Assert $page) use (&$opened): void {
                    $opened = $page->toArray()['props']['form']['procurement'];
                });
            $this->assertNotEmpty($opened['version']);

            $this->travel(1)->minutes();
            $this->actingAs($this->user)->put("/procurements/{$procurement->procID}", [...$opened, 'procurement_program_project' => 'Renamed '.$type])
                ->assertSessionHasNoErrors();
            $this->assertDatabaseHas('procurements', ['procID' => $procurement->procID, 'procurement_program_project' => 'Renamed '.$type]);
        }
    }

    public function test_an_inactive_record_cannot_be_picked_but_a_saved_one_stays(): void
    {
        Division::query()->whereKey($this->form['divisions_id'])->update(['is_active' => false]);

        $this->actingAs($this->user)->post('/procurements', $this->form)
            ->assertSessionHasErrors(['divisions_id' => 'The selected Division is inactive or does not exist.']);
        $this->assertDatabaseCount('procurements', 0);

        // Saved while active, deactivated later: the PR can still be edited.
        Division::query()->whereKey($this->form['divisions_id'])->update(['is_active' => true]);
        $this->actingAs($this->user)->post('/procurements', $this->form)->assertSessionHasNoErrors();
        Division::query()->whereKey($this->form['divisions_id'])->update(['is_active' => false]);
        $procurement = Procurement::query()->firstOrFail();

        $this->actingAs($this->user)
            ->put("/procurements/{$procurement->procID}", [...$this->form, 'unicode' => 'UC-2'])
            ->assertSessionHasNoErrors();
        $this->assertSame('UC-2', $procurement->refresh()->unicode);

        $this->actingAs($this->user)->get('/procurements?create=1')
            ->assertInertia(fn (Assert $page): Assert => $page->where('form.options.divisions.0.active', false));
    }
}
