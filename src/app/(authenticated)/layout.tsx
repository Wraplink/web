"use client";

import {useLocale} from "next-intl";
import {usePathname} from "next/navigation";
import {useEffect,useState} from "react";
import {applyTheme, savedTheme} from "@/lib/themes";

import {ConnectionPanel} from "@/components/connection/ConnectionPanel";
import AuthGuard from "@/components/auth/AuthGuard";
import UserSidebar from "@/components/layout/UserSidebar";

type Props = {
    children: React.ReactNode;
};

export default function AuthenticatedLayout({
                                                children,
                                            }: Props) {
    const locale = useLocale();
    const pathname=usePathname();
    const isGuestShop=/^\/(?:fa\/|en\/)?(?:market|basket)(?:\/|$)/.test(pathname);
    const isAdmin=/^\/(?:fa\/|en\/)?admin(?:\/|$)/.test(pathname);
    const shouldApplyTheme = !isAdmin || /\/admin\/network\/content-protection\/?$/.test(pathname);
    useEffect(() => {
        const saved = savedTheme();
        if (shouldApplyTheme && saved) applyTheme(saved);
        return () => { delete document.documentElement.dataset.wraplinkTheme; };
    }, [shouldApplyTheme]);

    const [mobileOpen, setMobileOpen] =
        useState(false);

    const isRtl = locale === "fa";

    if (isGuestShop) {
        return <div lang={locale} dir={isRtl ? "rtl" : "ltr"} className="wraplink-user-zone min-h-screen">
            <div className="mx-auto max-w-7xl px-6 pt-6">
                <a href={locale === "fa" ? "/fa" : "/"} className="text-cyan-400 hover:underline">{locale === "fa" ? "خانه" : "Home"}</a>
            </div>
            {children}
        </div>;
    }

    return (
        <AuthGuard>

            <div lang={locale} dir={isRtl?"rtl":"ltr"} className={isAdmin?"min-h-screen":"wraplink-user-zone min-h-screen"}>

                <UserSidebar
                    mobileOpen={mobileOpen}
                    setMobileOpen={setMobileOpen}
                />

                <div
                    className={
                        (isRtl ? "lg:pr-72" : "lg:pl-72") +
                        (isAdmin ? "" : " pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0")
                    }
                >
                    {/^\/(?:fa\/|en\/)?(?:dashboard|connection)\/?$/.test(pathname)
                        ? <ConnectionPanel locale={locale}>{children}</ConnectionPanel>
                        : children}
                </div>

            </div>

        </AuthGuard>
    );
}