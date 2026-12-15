<?php

namespace App\Exports;

use App\Models\Export;
use App\Models\Procurement;
use App\Queries\BacPrsReceivedIndexQuery;
use App\Support\Reports\BacPrsReceived;
use App\Support\Reports\PrsReceivedContext;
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
 * v1 App\Exports\BacPrsReceivedExport and BacPrsReceivedBExport (27
 * columns, same headings, styles and widths), queued and written in chunks.
 * A Per Item PR is written as one row per item.
 *
 * @implements WithMapping<Procurement>
 */
class BacPrsReceivedExport implements FromQuery, WithColumnWidths, WithEvents, WithHeadings, WithMapping, WithStyles
{
    use Exportable;

    private const string PESO = '_("₱"* #,##0.00_);_("₱"* (#,##0.00);_("₱"* "-"??_);_(@_)';

    private ?PrsReceivedContext $context = null;

    /**
     * @param  array{category: 'A'|'B', search?: string, from?: string|null, to?: string|null, mode?: int|null, cluster?: int|null, stage?: int|null, fund_source?: int|null, fund_source_group?: int|null, remark?: int|null}  $filters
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
        return BacPrsReceivedIndexQuery::make($this->filters, export: true);
    }

    /**
     * Called by Laravel Excel with each chunk before it is mapped.
     *
     * @param  Collection<int, Procurement>|array<int, Procurement>  $rows
     * @return Collection<int, Procurement>|array<int, Procurement>
     */
    public function prepareRows(Collection|array $rows): Collection|array
    {
        $this->context = BacPrsReceived::context($rows);

        return $rows;
    }

    /**
     * @return list<string>
     */
    public function headings(): array
    {
        return BacPrsReceived::headings($this->filters['category']);
    }

    /**
     * @param  Procurement  $procurement
     * @return list<list<mixed>>
     */
    public function map($procurement): array
    {
        return BacPrsReceived::exportRows(
            $procurement,
            $this->context ?? BacPrsReceived::context([$procurement]),
            $this->filters['category'],
        );
    }

    /**
     * @return array<int|string, mixed>
     */
    public function styles(Worksheet $sheet): array
    {
        $highest = $sheet->getHighestRow();
        $center = ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER];

        $sheet->getStyle('A1:AA1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 12],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '059669']],
            'alignment' => [...$center, 'wrapText' => true],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => '000000']]],
        ]);
        $sheet->getStyle("A2:AA{$highest}")->applyFromArray(['alignment' => $center]);

        // ABC Amount (O) and Awarded Amount (U): right-aligned pesos.
        foreach (['O', 'U'] as $column) {
            $sheet->getStyle("{$column}2:{$column}{$highest}")->applyFromArray([
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_RIGHT, 'vertical' => Alignment::VERTICAL_CENTER],
            ]);
            $sheet->getStyle("{$column}2:{$column}{$highest}")->getNumberFormat()->setFormatCode(self::PESO);
        }

        // Wrapped: project, dates needed, division, stage, mode, remarks, supplier.
        foreach (['C', 'K', 'L', 'F', 'R', 'S', 'T', 'V'] as $column) {
            $sheet->getStyle("{$column}2:{$column}{$highest}")->applyFromArray(['alignment' => [...$center, 'wrapText' => true]]);
        }

        return [];
    }

    /**
     * @return array<string, int>
     */
    public function columnWidths(): array
    {
        return [
            'A' => 20, 'B' => 20, 'C' => 50, 'D' => 18, 'E' => 20, 'F' => 25, 'G' => 25, 'H' => 25, 'I' => 30,
            'J' => 30, 'K' => 22, 'L' => 22, 'M' => 25, 'N' => 25, 'O' => 18, 'P' => 18, 'Q' => 10, 'R' => 30,
            'S' => 25, 'T' => 25, 'U' => 18, 'V' => 30, 'W' => 22, 'X' => 18, 'Y' => 20, 'Z' => 18, 'AA' => 22,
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
