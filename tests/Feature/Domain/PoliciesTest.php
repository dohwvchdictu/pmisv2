<?php

namespace Tests\Feature\Domain;

use App\Models\Audit;
use App\Models\BACApprovedPR;
use App\Models\ModeOfProcurement;
use App\Models\Pmu;
use App\Models\Procurement;
use App\Models\ScheduleForProcurement;
use App\Models\Supply;
use App\Models\User;
use App\Policies\PermissionPolicy;
use App\Policies\ProcurementPolicy;
use App\Policies\RolePolicy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Gate;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * The 28 policies ported from PMIS v1 resolve and check v1's permission names.
 */
class PoliciesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->artisan('permissions:sync');
    }

    public function test_every_v1_policy_is_resolved_for_its_model(): void
    {
        foreach (glob(app_path('Policies/*Policy.php')) ?: [] as $file) {
            $policy = 'App\\Policies\\'.basename($file, '.php');
            $model = match ($policy) {
                RolePolicy::class => Role::class,
                PermissionPolicy::class => Permission::class,
                default => 'App\\Models\\'.substr(basename($file, '.php'), 0, -strlen('Policy')),
            };

            $this->assertInstanceOf($policy, Gate::getPolicyFor($model), "No policy for {$model}");
        }
    }

    public function test_abilities_follow_the_shield_permission_names(): void
    {
        $user = User::factory()->create();
        $user->givePermissionTo(['view_any_procurement', 'update_b::a::c::approved::p::r', 'view_any_mode::of::procurement']);

        $this->assertTrue($user->can('viewAny', Procurement::class));
        $this->assertFalse($user->can('create', Procurement::class));
        $this->assertTrue($user->can('update', new BACApprovedPR));
        $this->assertTrue($user->can('viewAny', ModeOfProcurement::class));
        $this->assertFalse($user->can('viewAny', Pmu::class));
        $this->assertFalse($user->can('viewAny', Supply::class));
        $this->assertFalse($user->can('viewAny', ScheduleForProcurement::class));
        $this->assertFalse($user->can('viewAny', Audit::class));
    }

    public function test_bulk_abilities_are_always_denied_as_in_v1(): void
    {
        $user = User::factory()->create();
        $user->assignRole('super_admin');

        $this->assertTrue($user->can('delete', new Procurement));
        // v1 Shield left these permission names unfilled ('{{ DeleteAny }}').
        $this->assertFalse($user->can('deleteAny', Procurement::class));
        $this->assertFalse($user->can('restore', new Procurement));
        $this->assertFalse($user->can('forceDelete', new Procurement));
        $this->assertInstanceOf(ProcurementPolicy::class, Gate::getPolicyFor(Procurement::class));

        // ...except roles, where v1 does check delete_any_role.
        $this->assertTrue($user->can('deleteAny', Role::class));
    }
}
