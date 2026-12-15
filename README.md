# PMISv2

The Procurement Management Information System (PMIS) of DOH-CHD, rebuilt on
Laravel 13, Inertia 3 and React 19 (TypeScript, optional SSR). It replaces PMIS v1
(Laravel 10 with Livewire and Filament) and **shares its database**: migrations
are additive only, and PMISv2 never creates, edits or deletes user rows (accounts
come from HRIS).

PMISv2 follows v1's processes, screens, URLs and permission names. Where it
differs from v1 on purpose, it is recorded in [docs/v1-quirks.md](docs/v1-quirks.md).

## Stack

PHP 8.5, Laravel 13, Inertia 3, React 19, TypeScript 7, Vite, Tailwind,
MySQL 8, spatie/laravel-permission, owen-it/laravel-auditing, Laravel Excel 4.
Tests: Pest. Static checks: PHPStan (level 8), Rector, Pint, Pest architecture rules.

## Modules

Dashboard, Procurements, BAC Approved PR, Schedule for PR, Mode of Procurement
(Per Lot, Per Item, Bulk Edit), PMU, Supply, Reports (PMR, PR's Received,
Procurement Status, exported in the background), and Administrator (lookups,
users, roles, permissions, audit trail).

## Local setup

```
composer install
copy .env.example .env      # set DB_* to a copy of the PMIS database
php artisan key:generate
npm install
php artisan wayfinder:generate --with-form
npm run build               # or `composer dev` while working
```

Exports need a queue worker: `php artisan queue:work`.

## Checks

```
composer ci:check           # audits, JS lint, types, Rector, PHPStan, Pest
composer test               # Pint (check only) + Pest
vendor\bin\pint app tests   # fix code style
```

The tests run on MySQL (`pmisv2_testing`, see `phpunit.xml`) and load
`database/schema/mysql-schema.sql`, so the `mysql` client must be on `PATH`.
Run `npm run build` first when you add a page (the feature tests read the Vite manifest).

## Deploying

See [deploy/README.md](deploy/README.md) (Windows + Laragon, WinSW services,
backups, cutover and rollback).
