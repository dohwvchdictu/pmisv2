import Chart from 'chart.js/auto';
import { useEffect, useRef } from 'react';

export type DoughnutDatum = { name: string; count: number };

/**
 * PMIS v1's dashboard doughnut (Chart.js, same options): 65% cutout, legend
 * on the right ("Name: count", bottom on small screens), default tooltips,
 * surface-coloured segment borders.
 */
export function DoughnutChart({
    data,
    colors,
}: {
    data: DoughnutDatum[];
    colors: string[];
}) {
    const canvas = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const context = canvas.current?.getContext('2d');

        if (!context || data.length === 0) {
            return;
        }

        const isDark = document.documentElement.classList.contains('dark');

        const chart = new Chart(context, {
            type: 'doughnut',
            data: {
                labels: data.map((d) => d.name),
                datasets: [
                    {
                        data: data.map((d) => d.count),
                        backgroundColor: colors,
                        borderColor: isDark ? '#1F2937' : '#fff',
                        borderWidth: 3,
                        hoverOffset: 15,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '65%',
                plugins: {
                    legend: {
                        position: window.innerWidth < 640 ? 'bottom' : 'right',
                        labels: {
                            color: isDark ? '#F3F4F6' : '#374151',
                            usePointStyle: true,
                            pointStyle: 'circle',
                            padding: 14,
                            font: { size: 11, weight: 600 },
                            generateLabels: (c) =>
                                (c.data.labels ?? []).map((label, i) => ({
                                    text: `${String(label)}: ${data[i]?.count ?? ''}`,
                                    fillStyle: colors[i % colors.length],
                                    hidden: false,
                                    index: i,
                                })),
                        },
                    },
                    // v1 quirk: its percentage tooltip was nested under `legend`,
                    // where Chart.js ignores it, so v1 shows the default tooltip.
                },
            },
        });

        return () => chart.destroy();
    }, [data, colors]);

    return <canvas ref={canvas} />;
}
