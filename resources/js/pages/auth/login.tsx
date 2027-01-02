import { Head, router, useForm } from '@inertiajs/react';
import {
    IconArrowRight as ArrowRight,
    IconAlertCircle as CircleAlert,
    IconEye as Eye,
    IconEyeOff as EyeOff,
    IconInfoCircle as Info,
    IconLoader2 as Loader2,
    IconLock as LockKeyhole,
    IconMail as Mail,
    IconShieldCheck as ShieldCheck,
} from '@tabler/icons-react';
import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import HrisAuthLayout from '@/layouts/auth/hris-auth-layout';
import { cn } from '@/lib/utils';
import { store } from '@/routes/login';

type Props = {
    /** Informational, e.g. "Your session has expired. Please sign in again." */
    status?: string | null;
    /** Problem that ended a session, e.g. the account left HRIS. */
    error?: string | null;
};

const LAST_EMAIL_KEY = 'lastLoginEmail';

/** How long the "Welcome back" animation plays before leaving the page. */
const SUCCESS_DELAY_MS = 900;

function readLastEmail(): string {
    try {
        return localStorage.getItem(LAST_EMAIL_KEY) ?? '';
    } catch {
        return '';
    }
}

function rememberEmail(email: string): void {
    try {
        localStorage.setItem(LAST_EMAIL_KEY, email);
    } catch {
        // Storage is blocked (private window, browser policy); prefilling is only a nicety.
    }
}

/**
 * Login page copied from DDMS. Signs in with the HRIS account (see
 * App\Actions\Auth\AuthenticateUser); no sign-up or password reset.
 */
export default function Login({ status, error }: Props) {
    const [showPassword, setShowPassword] = useState(false);
    const [signedIn, setSignedIn] = useState(false);

    const form = useForm({
        email: '',
        password: '',
    });
    const { setData } = form;

    useEffect(() => {
        const last = readLastEmail();

        if (last) {
            setData('email', last);
        }
    }, [setData]);

    // A successful sign-in answers with Inertia::location (a full page load to
    // the dashboard, so the app starts fresh). Hold that navigation briefly so
    // the success animation can play, then follow it ourselves.
    useEffect(
        () =>
            router.on('location', (event) => {
                event.preventDefault();
                setSignedIn(true);

                const url = event.detail.url.href;
                window.setTimeout(
                    () => window.location.assign(url),
                    SUCCESS_DELAY_MS,
                );
            }),
        [],
    );

    const submit = (event: FormEvent) => {
        event.preventDefault();

        // Saved up front: a successful sign-in is a full page load to the
        // dashboard (Inertia::location), so onSuccess never runs.
        rememberEmail(form.data.email);

        form.submit(store(), {
            onFinish: () => form.reset('password'),
        });
    };

    const emailError = form.errors.email;
    const passwordError = form.errors.password;

    return (
        <HrisAuthLayout>
            <Head title="Login" />

            {signedIn && (
                <div
                    role="status"
                    aria-live="polite"
                    className="fixed inset-0 z-50 flex animate-in flex-col items-center justify-center gap-5 bg-pmis-deep/95 px-6 text-center text-white backdrop-blur-md duration-300 fade-in"
                >
                    <div className="relative flex size-16 items-center justify-center">
                        <span className="absolute inset-0 animate-ping rounded-full bg-pmis-akapulko/30" />
                        <img
                            src="/img/doh.png"
                            alt=""
                            className="relative size-16 animate-in drop-shadow-lg duration-500 zoom-in-50"
                        />
                    </div>

                    <div className="grid gap-1">
                        <p className="text-lg font-semibold tracking-tight">
                            Welcome back
                        </p>
                        <p className="flex items-center justify-center gap-2 text-sm text-[#e7efe7]">
                            <Loader2 className="size-3.5 animate-spin" />
                            Loading your dashboard…
                        </p>
                    </div>

                    <div className="h-1 w-48 overflow-hidden rounded-full bg-white/15">
                        <div className="login-progress h-full rounded-full bg-pmis-akapulko" />
                    </div>
                </div>
            )}

            <Card className="mx-auto w-full max-w-[384px] gap-0 overflow-hidden rounded-2xl py-0 shadow-2xl ring-1 ring-black/5 lg:mr-0 lg:ml-auto">
                <div aria-hidden="true" className="h-1.5 bg-[#50a684]" />

                <CardHeader className="flex-row items-center gap-3 px-5 pt-5">
                    <div
                        aria-hidden="true"
                        className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-pmis-head text-pmis-head-foreground dark:bg-[#dcead9] dark:text-pmis-deep"
                    >
                        <LockKeyhole className="size-5" />
                    </div>
                    <div className="grid gap-1">
                        <CardTitle className="text-xl font-bold text-pmis-head-foreground">
                            Login
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Sign in with your HRIS account.
                        </CardDescription>
                    </div>
                </CardHeader>

                <CardContent className="pmis-brand-fields pmis-brand-buttons px-5 pt-4 pb-5">
                    {/* Messages redirected here from elsewhere, e.g. an expired
                        session or an account that is no longer in HRIS. */}
                    {error && (
                        <Alert variant="destructive" className="mb-4">
                            <CircleAlert />
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}

                    {status && (
                        <Alert className="mb-4">
                            <Info />
                            <AlertDescription>{status}</AlertDescription>
                        </Alert>
                    )}

                    <form onSubmit={submit} className="grid gap-3" noValidate>
                        <div className="grid gap-1.5">
                            <Label htmlFor="email">Email address</Label>
                            <div className="relative">
                                <Mail
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                                />
                                <Input
                                    id="email"
                                    type="email"
                                    inputMode="email"
                                    autoComplete="off"
                                    placeholder="Enter your email"
                                    autoFocus
                                    required
                                    className={cn(
                                        'h-8 bg-card pl-8',
                                        emailError && 'border-red-500',
                                    )}
                                    value={form.data.email}
                                    onChange={(e) =>
                                        form.setData('email', e.target.value)
                                    }
                                    aria-invalid={!!emailError}
                                    aria-describedby={
                                        emailError ? 'email-error' : undefined
                                    }
                                />
                            </div>
                            {emailError && (
                                <p
                                    id="email-error"
                                    role="alert"
                                    className="text-xs text-destructive-foreground"
                                >
                                    {emailError}
                                </p>
                            )}
                        </div>

                        <div className="grid gap-1.5">
                            <Label htmlFor="password">Password</Label>
                            <div className="relative">
                                <LockKeyhole
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                                />
                                <Input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    placeholder="Enter your password"
                                    required
                                    className={cn(
                                        'h-8 bg-card pr-9 pl-8',
                                        passwordError && 'border-red-500',
                                    )}
                                    value={form.data.password}
                                    onChange={(e) =>
                                        form.setData('password', e.target.value)
                                    }
                                    aria-invalid={!!passwordError}
                                    aria-describedby={
                                        passwordError
                                            ? 'password-error'
                                            : undefined
                                    }
                                />
                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowPassword((show) => !show)
                                    }
                                    className="absolute inset-y-0 right-0 flex items-center rounded-r-md px-2.5 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                                    aria-label={
                                        showPassword
                                            ? 'Hide password'
                                            : 'Show password'
                                    }
                                    aria-pressed={showPassword}
                                >
                                    {showPassword ? (
                                        <EyeOff className="size-3.5" />
                                    ) : (
                                        <Eye className="size-3.5" />
                                    )}
                                </button>
                            </div>
                            {passwordError && (
                                <p
                                    id="password-error"
                                    role="alert"
                                    className="text-xs text-destructive-foreground"
                                >
                                    {passwordError}
                                </p>
                            )}
                        </div>

                        <Button
                            type="submit"
                            size="lg"
                            className="mt-1 h-8 w-full [--button-primary-hover:var(--pmis-deep)] [--button-primary:var(--pmis-mid)]"
                            disabled={form.processing || signedIn}
                            data-test="login-button"
                        >
                            {form.processing ? (
                                <>
                                    <Loader2 className="animate-spin" />
                                    Signing in…
                                </>
                            ) : (
                                <>
                                    Sign in
                                    <ArrowRight />
                                </>
                            )}
                        </Button>
                    </form>

                    <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                        <ShieldCheck className="size-3.5" />
                        For authorized DOH Western Visayas personnel only.
                    </p>
                </CardContent>
            </Card>
        </HrisAuthLayout>
    );
}
