"use client";

import {useEffect} from "react";
import {NextIntlClientProvider} from "next-intl";
import {usePathname} from "next/navigation";

import en from "@/messages/en.json";
import fa from "@/messages/fa.json";

import Navbar from "./Navbar";
import Footer from "./Footer";
import TrustCertificates from "@/components/trust/TrustCertificates";
import ThemeBackground from "./ThemeBackground";

type Props = {
    children: React.ReactNode;
};

const authenticatedRoutes = [
    "/user/market",
    "/user/basket",
    "/dashboard",
    "/connection",
    "/wallet",
    "/orders",
    "/support",
    "/bandwidth",
    "/notifications",
    "/profile",
    "/admin",
];

export default function AppShell({
                                     children,
                                 }: Props) {
    const pathname = usePathname();

    const locale =
        pathname === "/en" || pathname.startsWith("/en/")
            ? "en"
            : "fa";

    const messages =
        locale === "fa"
            ? fa
            : en;

    const normalizedPath =
        pathname.replace(/^\/(en|fa)(?=\/|$)/, "") || "/";


    const isAuthenticatedRoute = authenticatedRoutes.some(
        (route) =>
            normalizedPath === route ||
            (route !== "/" && normalizedPath.startsWith(`${route}/`))
    );

    useEffect(() => {
        document.documentElement.lang =
            locale;

        document.documentElement.dir =
            locale === "fa"
                ? "rtl"
                : "ltr";
    }, [locale]);

    return (
        <NextIntlClientProvider
            locale={locale}
            messages={messages}
            timeZone="UTC"
        >
            <ThemeBackground/>

            {!isAuthenticatedRoute && (
                <Navbar/>
            )}

            <main
                className={
                    isAuthenticatedRoute
                        ? "min-h-screen"
                        : "min-h-screen"
                }
            >
                {children}
            </main>

            {!isAuthenticatedRoute && (
                <Footer/>
            )}
            {normalizedPath === "/" && <TrustCertificates/>}

        </NextIntlClientProvider>
    );
}