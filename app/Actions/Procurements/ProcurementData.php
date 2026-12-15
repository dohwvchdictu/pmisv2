<?php

namespace App\Actions\Procurements;

use App\Models\Category;
use App\Models\ProvinceHuc;
use App\Models\VenueSpecific;

/**
 * The procurements row as v1's confirmSave() built it from the form
 * (ProcurementCreatePage / ProcurementEditPage).
 */
final class ProcurementData
{
    /** Optional fields v1 saved as NULL when empty. */
    private const array OPTIONAL = ['dtrack_no', 'venue_specific_id', 'venue_province_huc_id', 'expense_class'];

    /**
     * @param  array<string, mixed>  $form  validated form fields
     * @return array<string, mixed> procurements columns (without procID)
     */
    public static function attributes(array $form): array
    {
        foreach (self::OPTIONAL as $field) {
            $form[$field] = empty($form[$field]) ? null : $form[$field];
        }

        $category = is_numeric($form['category_id'] ?? null) ? Category::query()->find((int) $form['category_id']) : null;
        $abc = (float) ($form['abc'] ?? 0);

        return [
            'pr_number' => $form['pr_number'] ?? null,
            'procurement_type' => $form['procurement_type'],
            'procurement_program_project' => $form['procurement_program_project'],
            'date_receipt' => $form['date_receipt'],
            'dtrack_no' => $form['dtrack_no'],
            'unicode' => $form['unicode'],
            'divisions_id' => $form['divisions_id'],
            'cluster_committees_id' => $form['cluster_committees_id'],
            'category_id' => $form['category_id'],
            // Hydrated from the category, as v1 did.
            'category_type_id' => $category?->category_type_id,
            'bac_type_id' => $category?->bac_type_id,
            'venue_specific_id' => $form['venue_specific_id'],
            'venue_province_huc_id' => $form['venue_province_huc_id'],
            'category_venue' => self::categoryVenue($category, $form['venue_specific_id'], $form['venue_province_huc_id']),
            'approved_ppmp' => (bool) ($form['approved_ppmp'] ?? false),
            'app_updated' => (bool) ($form['app_updated'] ?? false),
            'immediate_date_needed' => $form['immediate_date_needed'],
            'date_needed' => $form['date_needed'],
            'end_users_id' => $form['end_users_id'],
            'early_procurement' => (bool) ($form['early_procurement'] ?? false),
            'fund_source_id' => $form['fund_source_id'],
            'expense_class' => $form['expense_class'],
            'abc' => $abc,
            'abc_50k' => self::abc50k($abc),
        ];
    }

    public static function abc50k(float $abc): string
    {
        return $abc >= 50000 ? 'above 50k' : '50k or less';
    }

    /**
     * v1 updateCategoryVenue(): "Category - Venue[, Province/HUC]", or null
     * without a category and a specific venue.
     */
    public static function categoryVenue(?Category $category, mixed $venueSpecificId, mixed $provinceHucId): ?string
    {
        if (! $category instanceof Category || ! is_numeric($venueSpecificId) || (int) $venueSpecificId === 0) {
            return null;
        }

        $venue = VenueSpecific::query()->find((int) $venueSpecificId);
        if (! $venue instanceof VenueSpecific) {
            return null;
        }

        $province = is_numeric($provinceHucId) ? ProvinceHuc::query()->find((int) $provinceHucId)?->province_huc : null;

        return $category->category.' - '.$venue->name.($province ? ', '.$province : '');
    }
}
