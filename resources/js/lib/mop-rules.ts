/**
 * v1's Mode of Procurement rules, mirrored from App\Support\Mop\MopRules so
 * the page can enable the Post tab and the add-row button as v1 did.
 */

export type MopRow = {
    id: number | null;
    uid: string;
    mode_of_procurement_id: number | null;
    mode_order: number;
} & Record<ScheduleField, string | null>;

export const SCHEDULE_FIELDS = [
    'bidding_number',
    'ib_number',
    'philgeps_posting_ref_no',
    'ads_post_ib',
    'pre_proc_conference',
    'list_invited_observers',
    'obsrvr_prebid_conf',
    'obsrvr_eligibility',
    'obsrvr_sub_open_of_bid',
    'obsrvr_bid',
    'obsrvr_post_qual',
    'pre_bid_conf',
    'eligibility_check',
    'sub_open_bids',
    'bid_evaluation_date',
    'post_qualification_date',
    'bidding_result',
    'resolution_number_mop',
    'rfq_no',
    'canvass_date',
    'date_returned_of_canvass',
    'abstract_of_canvass_date',
] as const;

export type ScheduleField = (typeof SCHEDULE_FIELDS)[number];

export const ABC_THRESHOLD = 200000;

export const isBidding = (mode: number | null | undefined) =>
    mode !== null && mode !== undefined && mode >= 2 && mode <= 6;

export const isSvp = (mode: number | null | undefined) =>
    mode !== null && mode !== undefined && mode >= 7 && mode <= 24;

/** Direct Contracting (mode 7) has no PhilGEPS Ref #, Ads/Post IB or Resolution # (MOP). */
export const DIRECT_CONTRACTING = 7;

export const isDirectContracting = (mode: number | null | undefined) =>
    mode === DIRECT_CONTRACTING;

export const NO_POSTING_FIELDS: ScheduleField[] = [
    'philgeps_posting_ref_no',
    'ads_post_ib',
    'resolution_number_mop',
];

export const hasValue = (value: string | number | null | undefined) =>
    value !== null && value !== undefined && String(value).trim() !== '';

const allFilled = (row: MopRow, fields: ScheduleField[]) =>
    fields.every((f) => hasValue(row[f]));

/** v1 itemHasSchedule(). */
export function hasSchedule(row: MopRow): boolean {
    return SCHEDULE_FIELDS.some(
        (f) =>
            ![
                'list_invited_observers',
                'obsrvr_prebid_conf',
                'obsrvr_eligibility',
                'obsrvr_sub_open_of_bid',
                'obsrvr_bid',
                'obsrvr_post_qual',
            ].includes(f) && hasValue(row[f]),
    );
}

const BID_POST_REQUIRED: ScheduleField[] = [
    'bidding_number',
    'ib_number',
    'philgeps_posting_ref_no',
    'ads_post_ib',
    'list_invited_observers',
    'obsrvr_eligibility',
    'obsrvr_sub_open_of_bid',
    'obsrvr_bid',
    'obsrvr_post_qual',
    'eligibility_check',
    'sub_open_bids',
    'bid_evaluation_date',
    'post_qualification_date',
    'bidding_result',
    'resolution_number_mop',
];

const SVP_POST_REQUIRED: ScheduleField[] = [
    'resolution_number_mop',
    'rfq_no',
    'canvass_date',
    'date_returned_of_canvass',
    'abstract_of_canvass_date',
];

/**
 * The fields a row must have filled for Post Procurement to open (v1
 * isPostAvailable). Not needed to save: only to unlock the Post step.
 */
export function postRequiredFields(
    mode: number | null | undefined,
    abc: number | null,
): ScheduleField[] {
    if (isBidding(mode)) {
        return BID_POST_REQUIRED;
    }
    if (isDirectContracting(mode)) {
        return SVP_POST_REQUIRED.filter((f) => !NO_POSTING_FIELDS.includes(f));
    }
    if (isSvp(mode)) {
        return (abc ?? 0) < ABC_THRESHOLD
            ? SVP_POST_REQUIRED
            : [...SVP_POST_REQUIRED, 'philgeps_posting_ref_no', 'ads_post_ib'];
    }

    return [];
}

/** v1 isPostAvailable. */
export function postAvailable(rows: MopRow[], abc: number | null): boolean {
    return rows.some((row) => {
        const mode = row.mode_of_procurement_id;

        return (
            (isBidding(mode) || isSvp(mode)) &&
            allFilled(row, postRequiredFields(mode, abc)) &&
            (!isBidding(mode) || row.bidding_result === 'SUCCESSFUL')
        );
    });
}

/** v1 canAddRebidForItem(). */
export function canAddRebid(row: MopRow, isPostAvailable: boolean): boolean {
    const mode = row.mode_of_procurement_id;
    if (isSvp(mode)) {
        return false;
    }
    const scheduled =
        allFilled(row, ['ib_number', 'bidding_number', 'sub_open_bids']) ||
        hasValue(row.pre_proc_conference);

    return (
        mode === 1 ||
        (scheduled && row.bidding_result === 'UNSUCCESSFUL' && !isPostAvailable)
    );
}

/**
 * v1 validateAbcThreshold() before opening the Post tab: with ABC ≥ 200,000
 * the current row needs PhilGEPS and Ads/Post IB. Returns the error or null.
 */
export function abcThresholdError(
    rows: MopRow[],
    abc: number | null,
    prNumber: string,
): string | null {
    const current = rows.at(-1);
    if (!current || !current.mode_of_procurement_id) {
        return null;
    }
    if (current.uid.startsWith('temp_') && !hasSchedule(current)) {
        return null;
    }
    const mode = current.mode_of_procurement_id;
    if (
        (isBidding(mode) || (isSvp(mode) && !isDirectContracting(mode))) &&
        (abc ?? 0) >= ABC_THRESHOLD
    ) {
        if (!hasValue(current.philgeps_posting_ref_no)) {
            return `PR ${prNumber}: PhilGEPS Posting Ref # is required when ABC is ₱200,000.00 or more.`;
        }
        if (!hasValue(current.ads_post_ib)) {
            return `PR ${prNumber}: Ads/Post IB date is required when ABC is ₱200,000.00 or more.`;
        }
    }

    return null;
}

/**
 * Update per Item: the item's current row opens its award details (a
 * SUCCESSFUL bidding, or a complete SVP; v1 getPostAvailableItemsProperty()).
 */
export function itemPostEligible(row: MopRow): boolean {
    const mode = row.mode_of_procurement_id;

    return (
        (isBidding(mode) && row.bidding_result === 'SUCCESSFUL') ||
        (isSvp(mode) &&
            allFilled(row, [
                ...(isDirectContracting(mode)
                    ? []
                    : (['resolution_number_mop'] as ScheduleField[])),
                'rfq_no',
                'canvass_date',
                'date_returned_of_canvass',
                'abstract_of_canvass_date',
            ]))
    );
}

/** Update per Item's row "has schedule" (v1 template; locks the mode select). */
export function itemHasSchedule(row: MopRow): boolean {
    return (
        [
            'bidding_number',
            'ib_number',
            'pre_proc_conference',
            'ads_post_ib',
            'pre_bid_conf',
            'eligibility_check',
            'sub_open_bids',
            'bidding_result',
            'rfq_no',
            'canvass_date',
            'date_returned_of_canvass',
            'abstract_of_canvass_date',
            'resolution_number_mop',
        ] as ScheduleField[]
    ).some((f) => hasValue(row[f]));
}

/**
 * v1 canAddNewModeForItem() (per item): after a Pending row, or after a
 * scheduled UNSUCCESSFUL bidding when the item has no award details. With
 * `ignorePost`, v1's Bulk Edit "Add Mode" check.
 */
export function canAddItemMode(
    row: MopRow,
    hasPostData: boolean,
    ignorePost = false,
): boolean {
    const mode = row.mode_of_procurement_id;
    if (isSvp(mode)) {
        return false;
    }
    const scheduled =
        allFilled(row, ['ib_number', 'bidding_number', 'sub_open_bids']) ||
        hasValue(row.pre_proc_conference);

    return (
        mode === 1 ||
        (scheduled &&
            row.bidding_result === 'UNSUCCESSFUL' &&
            (ignorePost || !hasPostData))
    );
}

let counter = 0;

/** A new, unsaved mode row (v1 addItem()). */
export function newRow(order: number): MopRow {
    counter += 1;

    return {
        id: null,
        uid: `temp_${Date.now()}_${counter}`,
        mode_of_procurement_id: null,
        mode_order: order,
        ...(Object.fromEntries(SCHEDULE_FIELDS.map((f) => [f, null])) as Record<
            ScheduleField,
            null
        >),
    };
}
