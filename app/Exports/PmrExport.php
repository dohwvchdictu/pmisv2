<?php

namespace App\Exports;

use App\Models\Export;
use App\Models\Procurement;
use App\Queries\PmrIndexQuery;
use App\Support\Reports\Pmr;
use App\Support\Reports\PmrContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\Exportable;
use Maatwebsite\Excel\Concerns\FromQuery;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Events\BeforeExport;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;
use Throwable;

/**
 * v1 App\Exports\PmrCatAExport and PmrCatBExport (71 columns, same headings,
 * styles and widths; CAT A has a green header row, CAT B a blue one), queued
 * and written in chunks. Each chunk loads its own lookups (bid schedules,
 * SVP, PMU PO, Supply) before its rows are mapped.
 *
 * @implements WithMapping<Procurement>
 */
class PmrExport implements FromQuery, WithColumnWidths, WithEvents, WithHeadings, WithMapping, WithStyles
{
    use Exportable;

    private const string PESO = '_("₱"* #,##0.00_);_("₱"* (#,##0.00);_("₱"* "-"??_);_(@_)';

    private const array HEADER_COLOR = ['A' => '059669', 'B' => '2563EB'];

    private ?PmrContext $context = null;

    /**
     * @param  array{category: 'A'|'B', search?: string, year?: int, cluster?: int|null, fund_source?: int|null, mode?: int|null}  $filters
     */
    public function __construct(
        public readonly int $exportId,
        public readonly array $filters,
    ) {}

    /**
     * @return Builder<Procurement>
     */
    public function query(): Builder
    {
        return PmrIndexQuery::make($this->filters);
    }

    /**
     * Called by Laravel Excel with each chunk before it is mapped.
     *
     * @param  Collection<int, Procurement>|array<int, Procurement>  $rows
     * @return Collection<int, Procurement>|array<int, Procurement>
     */
    public function prepareRows(Collection|array $rows): Collection|array
    {
        $this->context = Pmr::context($rows, $this->filters['category']);

        return $rows;
    }

    /**
     * @return list<string>
     */
    public function headings(): array
    {
        return Pmr::headings();
    }

    /**
     * One PR, or (CAT B Per Item) one row per item.
     *
     * @param  Procurement  $procurement
     * @return list<list<mixed>>
     */
    public function map($procurement): array
    {
        $category = $this->filters['category'];
        $context = $this->context ?? Pmr::context([$procurement], $category);

        return array_map(
            fn (array $row): array => array_values(array_map(
                fn (mixed $value): mixed => match (true) {
                    $value === null => '',
                    is_bool($value) => $value ? 'Yes' : 'No',
                    default => $value,
                },
                $row,
            )),
            Pmr::rows($procurement, $context, $category, page: false),
        );
    }

    /**
     * @return array<int|string, mixed>
     */
    public function styles(Worksheet $sheet): array
    {
        $last = 'BS'; // 71 columns
        $highest = $sheet->getHighestRow();

        $sheet->getStyle("A1:{$last}1")->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 11],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => self::HEADER_COLOR[$this->filters['category']]]],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_CENTER,
                'vertical' => Alignment::VERTICAL_CENTER,
                'wrapText' => true,
            ],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => '000000']]],
        ]);

        $sheet->getStyle("A2:{$last}{$highest}")->applyFromArray([
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_CENTER,
                'vertical' => Alignment::VERTICAL_CENTER,
                'wrapText' => true,
            ],
        ]);

        // ABC (W), Awarded Amount (AV), Contract Amount (BF).
        foreach (['W', 'AV', 'BF'] as $column) {
            $sheet->getStyle("{$column}2:{$column}{$highest}")->getNumberFormat()->setFormatCode(self::PESO);
        }

        $sheet->getRowDimension(1)->setRowHeight(40);

        return [];
    }

    /**
     * @return array<string, int>
     */
    public function columnWidths(): array
    {
        return [
            'A' => 18, 'B' => 18, 'C' => 12, 'D' => 45, 'E' => 14, 'F' => 12, 'G' => 16, 'H' => 16,
            'I' => 30, 'J' => 28, 'K' => 25, 'L' => 25, 'M' => 22, 'N' => 30, 'O' => 16, 'P' => 14,
            'Q' => 18, 'R' => 14, 'S' => 30, 'T' => 10, 'U' => 25, 'V' => 16, 'W' => 18, 'X' => 30,
            'Y' => 14, 'Z' => 18, 'AA' => 18, 'AB' => 16, 'AC' => 16, 'AD' => 18, 'AE' => 16, 'AF' => 20,
            'AG' => 16, 'AH' => 20, 'AI' => 18, 'AJ' => 16, 'AK' => 30, 'AL' => 14, 'AM' => 16, 'AN' => 18,
            'AO' => 14, 'AP' => 16, 'AQ' => 22, 'AR' => 22, 'AS' => 24, 'AT' => 20, 'AU' => 24, 'AV' => 18,
            'AW' => 22, 'AX' => 24, 'AY' => 35, 'AZ' => 30, 'BA' => 25, 'BB' => 35, 'BC' => 25, 'BD' => 20,
            'BE' => 24, 'BF' => 18, 'BG' => 22, 'BH' => 20, 'BI' => 18, 'BJ' => 18, 'BK' => 22, 'BL' => 35,
            'BM' => 30, 'BN' => 30, 'BO' => 30, 'BP' => 30, 'BQ' => 30, 'BR' => 22, 'BS' => 30,
        ];
    }

    /**
     * @return array<class-string, callable>
     */
    public function registerEvents(): array
    {
        return [
            BeforeExport::class => function (): void {
                Export::query()->whereKey($this->exportId)->update([
                    'status' => Export::PROCESSING,
                    'started_at' => now(),
                ]);
            },
        ];
    }

    public function failed(Throwable $exception): void
    {
        Export::query()->whereKey($this->exportId)->update([
            'status' => Export::FAILED,
            'error' => mb_substr($exception->getMessage(), 0, 1000),
            'finished_at' => now(),
        ]);

        report($exception);
    }
}
