<?php

namespace Tests\Unit;

use App\Support\Mop\MopRules;
use PHPUnit\Framework\TestCase;

class DirectContractingRulesTest extends TestCase
{
    /** @var array<string, string> */
    private const array CANVASS = [
        'rfq_no' => 'RFQ-1', 'canvass_date' => '2026-01-01',
        'date_returned_of_canvass' => '2026-01-02', 'abstract_of_canvass_date' => '2026-01-03',
    ];

    public function test_direct_contracting_needs_no_posting_or_resolution(): void
    {
        $row = ['mode_of_procurement_id' => 7, ...self::CANVASS];

        $this->assertTrue(MopRules::postAvailable([$row], 500000));
        $this->assertTrue(MopRules::itemPostEligible($row));
    }

    public function test_other_svp_modes_still_need_them(): void
    {
        $row = ['mode_of_procurement_id' => 10, ...self::CANVASS];

        $this->assertFalse(MopRules::postAvailable([$row], 500000));
        $this->assertFalse(MopRules::itemPostEligible($row));
        $this->assertTrue(MopRules::postAvailable([[...$row, 'resolution_number_mop' => 'R-1']], 100000));
    }
}
