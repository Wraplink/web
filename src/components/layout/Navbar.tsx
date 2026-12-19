"use client";

import Image from "next/image";
import {useLocale, useTranslations} from "next-intl";

import {Link} from "@/i18n/navigation";

import LanguageSwitcher from "./LanguageSwitcher";
import MobileMenu from "./MobileMenu";
import NotificationBell from "@/components/notifications/NotificationBell";

const navigation = [
    {
        key: "home",
        href: "/",
    },
    {
        key: "about",
        href: "/about",
    },
    {
        key: "market",
        href: "/market",
    },
    {
        key: "pricing",
        href: "/pricing",
    },
    {
        key: "contact",
        href: "/contact",
    },
    {
        key: "legal",
        href: "/legal",
    },
] as const;

export default function Navbar() {
    const locale = useLocale();
    const t = useTranslations("Navigation");

    return (
        <header dir={locale === "fa" ? "rtl" : "ltr"} className="wl-public-header sticky top-0 z-50 border-b border-white/10">
            <style>{` .wl-public-header{position:sticky;top:0;z-index:50;background:#091522;color:#fff;border-bottom:1px solid #263749} .wl-public-header .wl-nav-inner{display:flex;align-items:center;justify-content:space-between;max-width:1280px;min-height:64px;margin:auto;padding:0 16px} .wl-public-header .wl-nav-logo{display:flex;align-items:center;color:#fff;text-decoration:none;font-weight:700} .wl-public-header .wl-nav-logo img{margin-inline-end:8px} .wl-public-header .wl-nav-links,.wl-public-header .wl-nav-actions{display:none} .wl-public-header a:focus{outline:2px solid #42dfba;outline-offset:3px} @media(min-width:1100px){.wl-public-header .wl-nav-links,.wl-public-header .wl-nav-actions{display:flex;align-items:center;gap:14px}.wl-public-header .public-drawer{display:none}} @media(max-width:1099px){.wl-public-header .public-drawer{display:block}} .wl-public-header .public-drawer summary{display:grid;place-items:center;width:44px;height:44px;color:#fff;cursor:pointer} .wl-public-header .public-drawer aside{background:#111827;color:#fff} `}</style>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-black/30 backdrop-blur-xl"/>
            <div className="wl-nav-inner">

                {/* Logo */}
                <Link
                    href="/"
                    className="wl-nav-logo"
                >
                    <Image unoptimized loading="eager" src="/wraplink-symbol.svg" alt="" width={40} height={40} className="h-10 w-auto" />

                    <span className="text-xl font-bold text-white">
                        WrapLink
                    </span>
                </Link>

                {/* Desktop Navigation */}
                <nav className="wl-nav-links">
                    {navigation.map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            className="text-gray-300 transition hover:text-cyan-400"
                        >
                            {t(item.key)}
                        </Link>
                    ))}
                </nav>

                {/* Desktop Actions */}
                <div className="wl-nav-actions">

                    <LanguageSwitcher />
                    <NotificationBell/>

                    <Link
                        href="/auth/login"
                        className="rounded-xl border border-cyan-400 px-4 py-2 text-cyan-400 transition hover:bg-cyan-400 hover:text-black"
                    >
                        {t("login")}
                    </Link>

                    <Link
                        href="/auth/register"
                        className="rounded-xl bg-cyan-400 px-4 py-2 font-semibold text-black shadow-[0_0_20px_#00E5FF] transition hover:scale-105"
                    >
                        {t("register")}
                    </Link>
                </div>

                <MobileMenu/>
            </div>
        </header>
    );
}
