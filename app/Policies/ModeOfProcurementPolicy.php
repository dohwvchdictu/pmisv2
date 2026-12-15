<?php

namespace App\Policies;

use App\Models\ModeOfProcurement;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class ModeOfProcurementPolicy
{
    use HandlesAuthorization;

    /**
     * Determine whether the user can view any models.
     */
    public function viewAny(User $user): bool
    {
        return $user->can('view_any_mode::of::procurement');
    }

    /**
     * Determine whether the user can view the model.
     */
    public function view(User $user, ModeOfProcurement $modeOfProcurement): bool
    {
        return $user->can('view_mode::of::procurement');
    }

    /**
     * Determine whether the user can create models.
     */
    public function create(User $user): bool
    {
        return $user->can('create_mode::of::procurement');
    }

    /**
     * Determine whether the user can update the model.
     */
    public function update(User $user, ModeOfProcurement $modeOfProcurement): bool
    {
        return $user->can('update_mode::of::procurement');
    }

    /**
     * Determine whether the user can delete the model.
     */
    public function delete(User $user, ModeOfProcurement $modeOfProcurement): bool
    {
        return $user->can('delete_mode::of::procurement');
    }

    /**
     * Determine whether the user can bulk delete.
     */
    public function deleteAny(User $user): bool
    {
        // PMIS v1 quirk: Shield left the DeleteAny permission name unfilled, so v1 always denies this.
        return false;
    }

    /**
     * Determine whether the user can permanently delete.
     */
    public function forceDelete(User $user, ModeOfProcurement $modeOfProcurement): bool
    {
        // PMIS v1 quirk: Shield left the ForceDelete permission name unfilled, so v1 always denies this.
        return false;
    }

    /**
     * Determine whether the user can permanently bulk delete.
     */
    public function forceDeleteAny(User $user): bool
    {
        // PMIS v1 quirk: Shield left the ForceDeleteAny permission name unfilled, so v1 always denies this.
        return false;
    }

    /**
     * Determine whether the user can restore.
     */
    public function restore(User $user, ModeOfProcurement $modeOfProcurement): bool
    {
        // PMIS v1 quirk: Shield left the Restore permission name unfilled, so v1 always denies this.
        return false;
    }

    /**
     * Determine whether the user can bulk restore.
     */
    public function restoreAny(User $user): bool
    {
        // PMIS v1 quirk: Shield left the RestoreAny permission name unfilled, so v1 always denies this.
        return false;
    }

    /**
     * Determine whether the user can replicate.
     */
    public function replicate(User $user, ModeOfProcurement $modeOfProcurement): bool
    {
        // PMIS v1 quirk: Shield left the Replicate permission name unfilled, so v1 always denies this.
        return false;
    }

    /**
     * Determine whether the user can reorder.
     */
    public function reorder(User $user): bool
    {
        // PMIS v1 quirk: Shield left the Reorder permission name unfilled, so v1 always denies this.
        return false;
    }
}
