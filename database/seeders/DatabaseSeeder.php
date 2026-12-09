<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seeds nothing, on purpose.
     *
     * PMISv2 shares PMIS v1's live database and never creates user rows
     * (accounts come from HRIS). Roles and permissions already exist there;
     * `php artisan permissions:sync` adds any that are missing.
     */
    public function run(): void
    {
        //
    }
}
