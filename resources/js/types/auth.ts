export type User = {
    id: number;
    name: string;
    email: string;
    avatar?: string | null;
    /** Full first name from HRIS. */
    firstName?: string;
    email_verified_at: string | null;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
};

export type Auth = {
    user: User;
    /** Spatie permission names, e.g. "view_any_user". UI hints only. */
    permissions: string[];
};
