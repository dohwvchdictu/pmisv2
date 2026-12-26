import type { ReactNode } from 'react';

type Props = {
    children: ReactNode;
};

/**
 * Login layout copied from DDMS: full-screen DOH facade under a green
 * overlay, with the DOH and Bagong Pilipinas seals and the system's name
 * beside the form. Sizes are fluid (clamp), and app.css grows the root font
 * size on wide monitors while this layout is mounted. It stacks below `lg`
 * and scrolls instead of clipping on short or zoomed-in screens.
 */
export default function HrisAuthLayout({ children }: Props) {
    return (
        <div
            data-auth-layout
            className="relative isolate min-h-dvh overflow-x-hidden bg-pmis-deep"
        >
            <img
                src="/img/dohfacade.jpg"
                alt=""
                aria-hidden="true"
                className="fixed inset-0 -z-20 size-full object-cover object-center"
            />
            <div
                aria-hidden="true"
                className="fixed inset-0 -z-10 bg-pmis-deep/88 dark:bg-[rgb(6_16_12/0.86)]"
            />

            <main className="mx-auto flex min-h-dvh w-full max-w-6xl items-center px-4 py-8 sm:px-8 sm:py-12 lg:px-12">
                <div className="grid w-full items-center gap-8 sm:gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
                    <section className="text-center text-white lg:text-left">
                        <div className="flex items-center justify-center gap-3 lg:justify-start">
                            <img
                                src="/img/doh.png"
                                alt="Department of Health"
                                className="size-[clamp(3rem,4vw,4.5rem)] drop-shadow-lg"
                            />
                            <img
                                src="/img/bagongpilipinas.png"
                                alt="Bagong Pilipinas"
                                // The PNG has wide transparent margins; scale it up to
                                // look the same size as the DOH seal.
                                className="size-[clamp(3rem,4vw,4.5rem)] scale-[1.2] drop-shadow-lg"
                            />
                        </div>

                        <p className="mt-5 text-xs font-medium tracking-wide text-[#e7efe7] uppercase">
                            <span className="block">Department of Health</span>
                            <span className="block">
                                Western Visayas Center for Health Development
                            </span>
                        </p>

                        <h1 className="mt-3 text-[clamp(1.5rem,0.9rem+1.5vw,2.25rem)] leading-tight font-bold tracking-tight text-balance">
                            Procurement Monitoring Information System
                        </h1>

                        <p className="mt-2 text-sm text-[#cfe0d5]">
                            Version 2.0
                        </p>
                    </section>

                    <section className="w-full">{children}</section>
                </div>
            </main>
        </div>
    );
}
