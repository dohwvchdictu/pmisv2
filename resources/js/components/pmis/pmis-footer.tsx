/**
 * PMIS v1 footer (components/partials/footer.blade.php), fixed to the bottom.
 */
export function PmisFooter() {
    return (
        <footer className="fixed bottom-0 left-0 z-30 w-full bg-gray-100 text-center dark:bg-neutral-800">
            <div className="mx-auto flex w-full justify-center bg-gradient-to-r from-emerald-100 to-white py-2 sm:px-6 lg:px-8">
                <div className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-x-4 px-4">
                    <h1 className="text-s font-bold text-neutral-500">
                        DOH WV CHD
                    </h1>

                    <p className="text-[10px] font-semibold text-neutral-400">
                        © 2025 Information Communication Technology Unit.
                    </p>
                </div>
            </div>
        </footer>
    );
}
