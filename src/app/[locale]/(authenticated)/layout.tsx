"use client";

import {useLocale} from "next-intl";
import {usePathname} from "next/navigation";
import {useEffect,useState} from "react";
import {applyTheme, savedTheme} from "@/lib/themes";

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
    const isAdmin=/^\/(?:fa\/|en\/)?admin(?:\/|$)/.test(pathname);
    useEffect(() => {
        const saved = savedTheme();
        if (!isAdmin && saved) applyTheme(saved);
        return () => { delete document.documentElement.dataset.wraplinkTheme; };
    }, [isAdmin]);

    const [mobileOpen, setMobileOpen] =
        useState(false);

    const isRtl = locale === "fa";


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
                    {children}
                </div>

            </div>

        </AuthGuard>
    );
}