/** v1 enters and shows dates in Manila time, whatever the browser's zone. */
function manilaParts(): Record<string, string> {
    return Object.fromEntries(
        new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Manila',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        })
            .formatToParts(new Date())
            .map((p) => [p.type, p.value]),
    );
}

/** "YYYY-MM-DDTHH:mm" now in Manila, for a datetime-local input. */
export function manilaNow(): string {
    const p = manilaParts();

    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** "YYYY-MM-DD" today in Manila, for a date input. */
export function manilaToday(): string {
    const p = manilaParts();

    return `${p.year}-${p.month}-${p.day}`;
}
