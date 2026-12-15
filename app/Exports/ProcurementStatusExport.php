<?php

namespace App\Exports;

use App\Queries\ProcurementStatusIndexQuery;
use App\Support\Reports\ProcurementStatus;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;

/**
 * v1 App\Exports\ProcurementStatusExport: the formatted report (title rows,
 * two-row headers, the Completed and On-Going sections with their totals,
 * the summary table and the signature block).
 *
 * Its totals and summary need every row first, so it is not written in
 * chunks: App\Jobs\StoreExport builds the whole file in the background.
 *
 * Rows 1–5 (titles and headers) are written as rows of the file and filled
 * in after. v1 started its data at A6 with a custom start cell; A6 (the blank
 * section row) was never written, so Laravel Excel restarted every 1,000-row
 * chunk at A6 and, in a longer report, rows 1,006 on overwrote rows 6 on,
 * mixing two PRs' cells.
 */
class ProcurementStatusExport implements FromArray, WithEvents
{
    private const string LAST_COL = 'W';

    private const int COLUMNS = 23;

    private const string NUM_FMT = '#,##0.00';

    /** @var array<int, string> sheet row => section title */
    private array $sectionRows = [];

    /** @var array<int, array{subtype: string, label: string, value: float}> sheet row => total */
    private array $totalRows = [];

    /** @var array{completed_abc: float, completed_contract: float, savings: float, ongoing_abc: float, total_abc: float, pct_completed: float, pct_ongoing: float}|null */
    private ?array $totals = null;

    /**
     * @param  array{year: int, quarter: int, search?: string, end_user?: string, fund_source?: string, category?: string}  $filters
     */
    public function __construct(public readonly array $filters) {}

    /**
     * @return list<list<mixed>>
     */
    public function array(): array
    {
        $this->totals = ProcurementStatus::totals($this->filters);
        $t = $this->totals;
        // Rows 1–5: title and header rows, filled in by format(). A1 must hold a
        // value: Laravel Excel appends each 1,000-row chunk below the existing rows
        // only when the first cell exists (empty cells are never written).
        $out = array_fill(0, 5, array_fill(0, self::COLUMNS, ''));
        $out[0][0] = 'Procurement Status Report';

        $section = function (string $title) use (&$out): void {
            $this->sectionRows[count($out) + 1] = $title;
            $out[] = array_fill(0, self::COLUMNS, '');
        };
        $total = function (string $subtype, string $label, float $value) use (&$out): void {
            $this->totalRows[count($out) + 1] = ['subtype' => $subtype, 'label' => $label, 'value' => $value];
            $row = array_fill(0, self::COLUMNS, '');
            $row[0] = $label;
            $row[$subtype === 'contract' ? 20 : 17] = $value;
            $out[] = $row;
        };
        $data = function (bool $completed) use (&$out): void {
            $query = ProcurementStatusIndexQuery::make($this->filters, $completed ? 'completed' : 'ongoing');
            $query->chunk(200, function ($chunk) use (&$out, $completed): void {
                $ctx = ProcurementStatus::context($chunk, $completed);
                foreach ($chunk as $p) {
                    foreach (ProcurementStatus::rows($p, $ctx, $completed, export: true) as $row) {
                        $out[] = [
                            $row['code_pap'], $row['project'], $row['end_user'], $row['mode'],
                            ...array_map(fn (string $k): string => (string) ($row[$k] ?? ''), ProcurementStatus::DATES),
                            $row['fund_source'],
                            ...array_map(
                                fn (string $k): float|string => $row[$k] ?? '',
                                ['abc_total', 'abc_mooe', 'abc_co', 'contract_total', 'contract_mooe', 'contract_co'],
                            ),
                        ];
                    }
                }
            });
        };

        $section('COMPLETED PROCUREMENT ACTIVITIES');
        $data(true);
        $total('abc', 'Total Allotted Budget of Procurement Activities', $t['completed_abc']);
        $total('contract', 'Contract Price of Procurement Activities Conducted', $t['completed_contract']);
        $total('savings', 'Total Savings (Total Allotted Budget - Total Contract Price)', $t['savings']);

        $section('ON-GOING PROCUREMENT ACTIVITIES');
        $data(false);
        $total('ongoing_abc', 'Total Allotted Budget of On-Going Procurement Activities', $t['ongoing_abc']);

        return $out;
    }

    /**
     * @return array<class-string, callable>
     */
    public function registerEvents(): array
    {
        return [AfterSheet::class => $this->format(...)];
    }

    /**
     * v1's AfterSheet: titles, headers, column styles, section and total
     * rows, summary table, signatures, freeze pane and widths.
     */
    private function format(AfterSheet $event): void
    {
        $sheet = $event->sheet->getDelegate();
        $last = self::LAST_COL;
        $t = $this->totals ?? ProcurementStatus::totals($this->filters);
        $thin = ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => '000000']];
        $numFmt = ['numberFormat' => ['formatCode' => self::NUM_FMT]];
        $center = ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER];
        $right = ['horizontal' => Alignment::HORIZONTAL_RIGHT, 'vertical' => Alignment::VERTICAL_CENTER];

        // Rows 1–3: title, year / quarter, region.
        foreach ([
            1 => ['Procurement Status Report', 14, 24, 0],
            2 => ['Year: '.$this->filters['year'].'    Quarter: '.ProcurementStatus::quarterName($this->filters['quarter']), 11, 18, 2],
            3 => ['Region/Hospital:    DEPARTMENT OF HEALTH - WESTERN VISAYAS CENTER FOR HEALTH DEVELOPMENT', 11, 18, 2],
        ] as $r => [$text, $size, $height, $indent]) {
            $sheet->mergeCells("A{$r}:{$last}{$r}");
            $sheet->setCellValue("A{$r}", $text);
            $sheet->getStyle("A{$r}")->applyFromArray([
                'font' => ['bold' => true, 'size' => $size],
                'alignment' => [...$center, ...($indent > 0 ? ['indent' => $indent] : [])],
            ]);
            $sheet->getRowDimension($r)->setRowHeight($height);
        }

        // Rows 4–5: column headers.
        foreach (['A', 'B', 'C', 'D', 'Q'] as $col) {
            $sheet->mergeCells("{$col}4:{$col}5");
        }
        $sheet->mergeCells('E4:P4');
        $sheet->mergeCells('R4:T4');
        $sheet->mergeCells('U4:W4');
        foreach ([
            'A4' => 'Code (PAP)', 'B4' => 'Procurement Project', 'C4' => 'PMO/End-User (Cluster)',
            'D4' => 'Mode of Procurement', 'Q4' => 'Source of Funds', 'E4' => 'Actual Procurement Activity',
            'R4' => 'ABC (PhP)', 'U4' => 'Contract Cost (PhP)',
            'E5' => 'Pre-Proc Conference', 'F5' => 'Ads/Post of IB', 'G5' => 'Pre-bid Conf', 'H5' => 'Eligibility Check',
            'I5' => 'Sub/Open of Bids', 'J5' => 'Bid Evaluation', 'K5' => 'Post Qual', 'L5' => 'Notice of Award',
            'M5' => 'Contract Signing', 'N5' => 'Notice to Proceed', 'O5' => 'Delivery/Completion',
            'P5' => 'Inspection & Acceptance', 'R5' => 'Total', 'S5' => 'MOOE', 'T5' => 'CO',
            'U5' => 'Total', 'V5' => 'MOOE', 'W5' => 'CO',
        ] as $cell => $value) {
            $sheet->setCellValue($cell, $value);
        }
        $sheet->getStyle("A4:{$last}5")->applyFromArray([
            'font' => ['bold' => true, 'size' => 10],
            'alignment' => [...$center, 'wrapText' => true],
        ]);
        $sheet->getRowDimension(4)->setRowHeight(30);
        $sheet->getRowDimension(5)->setRowHeight(40);

        // Data rows: column styles first, section / total rows after so they win.
        $lastRow = $sheet->getHighestRow();
        foreach (['B', 'D', 'Q'] as $col) {
            $sheet->getStyle("{$col}6:{$col}{$lastRow}")->getAlignment()->setWrapText(true);
        }
        foreach (['A', 'C', 'D', 'Q'] as $col) {
            $sheet->getStyle("{$col}6:{$col}{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        }
        $sheet->getStyle("E6:P{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getStyle("R6:{$last}{$lastRow}")->applyFromArray(['alignment' => $right, ...$numFmt]);
        $sheet->getStyle("A6:{$last}{$lastRow}")->getAlignment()->setVertical(Alignment::VERTICAL_CENTER);

        foreach ($this->sectionRows as $r => $text) {
            $sheet->mergeCells("A{$r}:{$last}{$r}");
            $sheet->setCellValue("A{$r}", $text);
            $sheet->getStyle("A{$r}")->applyFromArray([
                'font' => ['bold' => true, 'size' => 10],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_LEFT, 'vertical' => Alignment::VERTICAL_CENTER, 'wrapText' => false, 'indent' => 2],
            ]);
            $sheet->getRowDimension($r)->setRowHeight(20);
        }

        $labelStyle = ['font' => ['bold' => true, 'size' => 9], 'alignment' => ['horizontal' => Alignment::HORIZONTAL_RIGHT, 'vertical' => Alignment::VERTICAL_CENTER, 'wrapText' => false]];
        $valueStyle = ['font' => ['bold' => true, 'size' => 9], 'alignment' => $center, ...$numFmt];
        foreach ($this->totalRows as $r => $d) {
            $sheet->getRowDimension($r)->setRowHeight(16);
            $sheet->mergeCells("A{$r}:Q{$r}");
            $sheet->setCellValue("A{$r}", $d['label']);
            $sheet->getStyle("A{$r}:Q{$r}")->applyFromArray($labelStyle);

            if ($d['subtype'] === 'savings') {
                $sheet->mergeCells("R{$r}:{$last}{$r}");
                $sheet->setCellValue("R{$r}", $d['value']);
                $sheet->getStyle("R{$r}:{$last}{$r}")->applyFromArray($valueStyle);

                continue;
            }
            $sheet->mergeCells("R{$r}:T{$r}");
            $sheet->mergeCells("U{$r}:{$last}{$r}");
            $cell = $d['subtype'] === 'contract' ? 'U' : 'R';
            $sheet->setCellValue("{$cell}{$r}", $d['value']);
            $sheet->getStyle($cell === 'U' ? "U{$r}:{$last}{$r}" : "R{$r}:T{$r}")->applyFromArray($valueStyle);
        }

        $sheet->getStyle("A1:{$last}5")->applyFromArray(['borders' => ['allBorders' => $thin]]);
        $sheet->getStyle("A6:{$last}{$lastRow}")->applyFromArray(['borders' => ['allBorders' => $thin]]);

        // Summary table.
        $f = $lastRow + 2;
        $summaryStart = $f;
        $head = ['font' => ['bold' => true, 'size' => 10], 'alignment' => $center];
        foreach (["A{$f}:J{$f}" => 'SUMMARY', "K{$f}:Q{$f}" => 'ABC (PhP)', "R{$f}:{$last}{$f}" => '%'] as $range => $text) {
            $sheet->mergeCells($range);
            $sheet->setCellValue(explode(':', $range)[0], $text);
            $sheet->getStyle($range)->applyFromArray($head);
        }
        $sheet->getRowDimension($f)->setRowHeight(18);
        $f++;

        foreach ([['Completed', $t['completed_abc'], $t['pct_completed'], false], ['On-Going', $t['ongoing_abc'], $t['pct_ongoing'], false], ['Total', $t['total_abc'], null, true]] as [$label, $amount, $pct, $bold]) {
            $font = ['bold' => $bold, 'size' => 9];
            $sheet->mergeCells("A{$f}:J{$f}");
            $sheet->setCellValue("A{$f}", $label);
            $sheet->getStyle("A{$f}:J{$f}")->applyFromArray(['font' => $font, 'alignment' => $center]);
            $sheet->mergeCells("K{$f}:Q{$f}");
            $sheet->setCellValue("K{$f}", (float) $amount);
            $sheet->getStyle("K{$f}:Q{$f}")->applyFromArray(['font' => $font, 'alignment' => $right, ...$numFmt]);
            $sheet->mergeCells("R{$f}:{$last}{$f}");
            // v1 prints the total's share as 100.00% whatever the parts.
            $sheet->setCellValue("R{$f}", $pct === null ? '100.00%' : number_format((float) $pct, 2).'%');
            $sheet->getStyle("R{$f}:{$last}{$f}")->applyFromArray(['font' => $font, 'alignment' => $right]);
            $sheet->getRowDimension($f)->setRowHeight(16);
            $f++;
        }
        $f--;
        $sheet->getStyle("A{$summaryStart}:{$last}{$f}")->applyFromArray(['borders' => ['allBorders' => $thin]]);

        // Signature block.
        $f += 3;
        $left = ['font' => ['size' => 9], 'alignment' => ['horizontal' => Alignment::HORIZONTAL_LEFT, 'vertical' => Alignment::VERTICAL_CENTER]];
        $sheet->mergeCells("A{$f}:F{$f}");
        $sheet->setCellValue("A{$f}", 'Prepared by:');
        $sheet->getStyle("A{$f}")->applyFromArray($left);
        $sheet->mergeCells("R{$f}:{$last}{$f}");
        $sheet->setCellValue("R{$f}", 'APPROVED:');
        $sheet->getStyle("R{$f}")->applyFromArray($left);
        $sheet->getRowDimension($f)->setRowHeight(16);

        $f += 3;
        $sheet->mergeCells("A{$f}:F{$f}");
        $sheet->getStyle("A{$f}:F{$f}")->applyFromArray(['borders' => ['top' => $thin]]);
        $sheet->mergeCells("R{$f}:{$last}{$f}");
        $sheet->getStyle("R{$f}:{$last}{$f}")->applyFromArray(['borders' => ['top' => $thin]]);
        $sheet->getRowDimension($f)->setRowHeight(16);

        $sheet->freezePane('A6');
        foreach ([
            'A' => 16, 'B' => 36, 'C' => 20, 'D' => 22, 'E' => 14, 'F' => 14, 'G' => 12, 'H' => 14, 'I' => 14, 'J' => 14,
            'K' => 12, 'L' => 14, 'M' => 14, 'N' => 14, 'O' => 16, 'P' => 18, 'Q' => 18, 'R' => 14, 'S' => 14, 'T' => 12,
            'U' => 14, 'V' => 14, 'W' => 12,
        ] as $col => $width) {
            $sheet->getColumnDimension($col)->setWidth($width)->setAutoSize(false);
        }
    }
}
