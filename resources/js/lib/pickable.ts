/**
 * The options a picker offers: Active records, plus the one the field already
 * holds (it may have been deactivated since). Look labels up in the full list.
 */
export function pickable<T extends { active?: boolean }>(
    options: T[],
    idOf: (option: T) => string | number,
    current: string | number | null | undefined,
): T[] {
    return options.filter(
        (option) =>
            option.active !== false ||
            String(idOf(option)) === String(current ?? ''),
    );
}
