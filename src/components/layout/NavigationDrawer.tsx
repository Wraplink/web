"use client";

import {Menu, X} from "lucide-react";
import {useLocale, useTranslations} from "next-intl";
import {useEffect, useRef, type ReactNode} from "react";

const desktop = "(min-width: 64rem)";

export default function NavigationDrawer({account = false, children}: {
    account?: boolean;
    children: ReactNode;
}) {
    const t = useTranslations("UserSidebar");
    const rtl = useLocale() === "fa";
    const ref = useRef<HTMLDetailsElement>(null);
    const id = account ? "account-menu" : "public-menu";

    // The browser owns mobile disclosure. Only the account drawer is
    // permanently open on desktop, including after rotating or resizing.
    useEffect(() => {
        const drawer = ref.current;
        if (!drawer || !account) return;
        const media = window.matchMedia(desktop);
        const sync = () => { drawer.open = media.matches; };
        sync();
        if (typeof media.addEventListener === "function") {
            media.addEventListener("change", sync);
            return () => media.removeEventListener("change", sync);
        }
        media.addListener(sync);
        return () => media.removeListener(sync);
    }, [account]);

    function close() {
        if (ref.current && !(account && window.matchMedia(desktop).matches)) {
            ref.current.open = false;
        }
    }

    return (
        <details ref={ref} dir={rtl ? "rtl" : "ltr"}
            className={account ? "account-drawer" : "public-drawer"}
            onKeyDown={event => {
                if (event.key === "Escape" && event.currentTarget.open) {
                    close();
                    event.currentTarget.querySelector("summary")?.focus();
                }
            }}
            onClick={event => {
                if (event.target instanceof Element && event.target.closest("a")) close();
            }}
        >
            <summary aria-controls={id} className={account
                ? `fixed top-4 z-40 grid size-11 cursor-pointer place-items-center rounded-xl border border-white/10 bg-black/70 text-white backdrop-blur-xl lg:hidden ${rtl ? "right-4" : "left-4"}`
                : "relative z-[60] grid size-11 cursor-pointer place-items-center text-white"}>
                <span className="drawer-open"><Menu size={account ? 22 : 28}/><span className="sr-only">{t("openMenu")}</span></span>
                <span className="drawer-close"><X size={24}/><span className="sr-only">{t("closeMenu")}</span></span>
            </summary>
            <button type="button" aria-label={t("closeMenu")} onClick={close}
                className={`fixed inset-0 z-40 bg-black/60 ${account ? "lg:hidden" : ""}`}/>
            <aside id={id} className={account
                ? `fixed inset-y-0 z-50 flex w-72 max-w-full flex-col overflow-y-auto border-white/10 bg-[#05080d]/95 backdrop-blur-2xl ${rtl ? "right-0 border-l" : "left-0 border-r"}`
                : "fixed inset-y-0 end-0 z-50 w-80 max-w-full overflow-y-auto overscroll-contain border-s border-white/10 bg-[#111827] px-6 pb-6"}>
                {account && <button type="button" onClick={close} aria-label={t("closeMenu")}
                    className="absolute end-3 top-4 grid size-11 place-items-center text-gray-400 hover:text-white lg:hidden">
                    <X size={22}/>
                </button>}
                {children}
            </aside>
        </details>
    );
}
