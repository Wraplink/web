"use client";

import Image from "next/image";
import NavigationDrawer from "./NavigationDrawer";
import {useTranslations} from "next-intl";

import {Link} from "@/i18n/navigation";

import LanguageSwitcher from "./LanguageSwitcher";

const navigation = [
    {key: "home", href: "/"},
    {key: "about", href: "/about"},
    {key: "market", href: "/market"},
    {key: "pricing", href: "/pricing"},
    {key: "contact", href: "/contact"},
] as const;

export default function MobileMenu() {
    const t = useTranslations("Navigation");

    return (
        <NavigationDrawer>
            <div className="sticky top-0 flex h-16 items-center bg-[#111827]">
                <h2 className="flex items-center gap-2 text-xl font-bold text-white">
                    <Image unoptimized loading="eager" src="/wraplink-symbol.svg" alt="" width={32} height={32} className="h-8 w-auto" />
                    WrapLink
                </h2>
            </div>

            <div className="mt-8 flex flex-col gap-6">

                {navigation.map((item) => (
                    <Link
                        key={item.key}
                        href={item.href}
                        className="text-gray-300 transition hover:text-cyan-400"
                    >
                        {t(item.key)}
                    </Link>
                ))}

                <div className="border-t border-white/10 pt-6">
                    <LanguageSwitcher />
                </div>

                <Link
                    href="/auth/login"
                    className="rounded-lg border border-cyan-400 py-3 text-center text-cyan-400"
                >
                    {t("login")}
                </Link>

                <Link
                    href="/auth/register"
                    className="rounded-lg bg-cyan-400 py-3 text-center font-bold text-black"
                >
                    {t("register")}
                </Link>

            </div>
        </NavigationDrawer>
    );
}
