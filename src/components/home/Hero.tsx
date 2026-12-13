import Image from "next/image";
import {getTranslations} from "next-intl/server";
import {Link} from "@/i18n/navigation";

export default async function Hero({locale}: {locale:string}) {
    const t = await getTranslations({locale,namespace:"HomePage"});
    const fa = locale === "fa";
    return <section className="wl-hero" aria-labelledby="wl-hero-title">
        <style>{`
        .wl-hero{display:flex;align-items:center;max-width:1440px;margin:0 auto;background:#07131f}
        .wl-hero-copy{flex:1;padding:32px;min-width:0}
        .wl-hero-copy h1{font-size:36px;line-height:1.4}
        .wl-hero-art{width:55%;min-width:0}
        .wl-hero-art img{display:block;width:100%;height:auto}
        .wl-hero-actions{display:flex;flex-wrap:wrap;margin:0 -5px}
        .wl-hero-actions a{margin:5px}
        @media(max-width:640px){.wl-hero{flex-direction:column-reverse}.wl-hero-art{width:100%}.wl-hero-copy{width:100%;padding:20px;text-align:center}.wl-hero-copy h1{font-size:27px}.wl-hero-actions{display:block;margin:0}.wl-hero-actions a{display:flex;margin:8px 0}}
        `}</style>
        <div className="wl-hero-copy">
            <h1 id="wl-hero-title">{fa?"اینترنت، به سبک شما":"Internet, your way"}</h1>
            <p>{fa?"اتصال هوشمند برای بازی آنلاین، توسعه نرم‌افزار و برنامه‌های سازگار با پروکسی.":"Intelligent connectivity for online gaming, software development and proxy-compatible applications."}</p>
            <div className="wl-hero-actions"><Link href="/auth/register" className="wl-link wl-primary">{t("getStarted")}</Link><Link href="/pricing" className="wl-link">{t("viewPlans")}</Link></div>
        </div>
        <div className="wl-hero-art"><Image src="/wraplink-home-hero-approved.webp" alt={fa?"تصویر بازی و شبکه WrapLink":"WrapLink gaming and network artwork"} width={1672} height={941} priority sizes="(max-width: 640px) 100vw, 55vw"/></div>
    </section>;
}
