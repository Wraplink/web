import Image from "next/image";
import {getTranslations} from "next-intl/server";
import {Link} from "@/i18n/navigation";
import {Gamepad2, Code2, Globe, Network, ShieldCheck, ArrowRight, ArrowLeft} from "lucide-react";

export default async function Hero({locale}: {locale:string}) {
    const t = await getTranslations({locale,namespace:"HomePage"});
    const Arrow = locale === "fa" ? ArrowLeft : ArrowRight;
    const highlights = [
        {icon:Gamepad2,label:t("redesign.gamingTitle"),color:"#42dfba"},
        {icon:Code2,label:t("redesign.developerTitle"),color:"#83baff"},
        {icon:Globe,label:t("redesign.proxyTitle"),color:"#c5a5ff"},
        {icon:Network,label:t("redesign.routingTitle"),color:"#42dfba"},
        {icon:ShieldCheck,label:t("redesign.dnsTitle"),color:"#83baff"},
    ];
    return <section className="wl-hero" aria-labelledby="wl-hero-title">
        <style>{`
        .wl-hero{position:relative;isolation:isolate;overflow:hidden;min-height:540px;display:flex;align-items:center;background:radial-gradient(ellipse at 75% 100%,#14213e 0%,#07131f 55%);color:#f1f5f9}
        .wl-hero-art{position:absolute;top:0;bottom:0;left:0;right:auto;width:66%;z-index:-1;overflow:hidden}
        .wl-hero-art img{display:block;width:100%;height:100%;object-fit:cover;object-position:center}
        .wl-hero-art:after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(to left,#07131f 0%,rgba(7,19,31,.92) 14%,rgba(7,19,31,.35) 32%,rgba(7,19,31,0) 56%),linear-gradient(to top,#07131f 0%,rgba(7,19,31,0) 22%)}
        .wl-hero[dir="ltr"] .wl-hero-art,.wl-home[dir="ltr"] .wl-hero-art{left:auto;right:0}
        .wl-home[dir="ltr"] .wl-hero-art:after{background:linear-gradient(to right,#07131f 0%,rgba(7,19,31,.92) 14%,rgba(7,19,31,.35) 32%,rgba(7,19,31,0) 56%),linear-gradient(to top,#07131f 0%,rgba(7,19,31,0) 22%)}
        .wl-hero-copy{width:48%;max-width:740px;padding:64px 5% 80px;min-width:0}
        .wl-hero-kicker{display:inline-flex;align-items:center;border:1px solid #24566a;background:#102234;border-radius:8px;padding:6px 12px;color:#42dfba;font-size:13px;font-weight:700;margin-bottom:20px;letter-spacing:.04em}
        .wl-hero .wl-hero-copy h1{font-size:40px;font-size:clamp(34px,3.6vw,58px);line-height:1.45;margin-bottom:18px;letter-spacing:-.02em}
        .wl-hero .wl-hero-copy>p{font-size:17px;line-height:1.9;max-width:540px}
        .wl-hero-highlights{display:flex;flex-wrap:wrap;margin:24px -6px;list-style:none;padding:0}
        .wl-hero-highlights li{flex:1 1 74px;min-width:0;text-align:center;margin:6px;font-size:12px}
        .wl-hero-highlights svg{display:block;margin:0 auto 8px;padding:10px;width:48px;height:48px;border:1px solid currentColor;border-radius:14px;background:#102234}
        .wl-hero-actions{display:flex;flex-wrap:wrap;margin:0 -6px}
        .wl-hero .wl-hero-actions a{margin:6px;min-height:52px;flex:1 1 145px}
        .wl-hero-actions svg{margin:0 8px}
        @media(max-width:900px){.wl-hero{display:flex;flex-direction:column-reverse;min-height:0}.wl-hero-art,.wl-home[dir="ltr"] .wl-hero-art{position:relative;top:auto;right:auto;bottom:auto;left:auto;width:100%;z-index:0}.wl-hero-art img{height:auto;object-fit:contain}.wl-hero-art:after,.wl-home[dir="ltr"] .wl-hero-art:after{background:linear-gradient(to top,#07131f,rgba(7,19,31,0) 30%)}.wl-hero-copy{position:relative;width:100%;max-width:680px;padding:16px 20px 32px;text-align:center}.wl-hero .wl-hero-copy h1{font-size:32px}.wl-hero .wl-hero-copy>p{margin-left:auto;margin-right:auto;font-size:15px}.wl-hero-highlights{justify-content:center;margin:16px -4px}.wl-hero-highlights li{flex:0 1 85px;margin:4px}}
        @media(max-width:480px){.wl-hero .wl-hero-copy h1{font-size:28px}.wl-hero-actions{display:block;margin:0}.wl-hero .wl-hero-actions a{display:flex;margin:8px 0}.wl-hero-highlights li{flex:1 1 75px}}
        `}</style>
        <div className="wl-hero-copy">
            <span className="wl-hero-kicker">WRAPLINK · SMART CONNECTIVITY</span>
            <h1 id="wl-hero-title">{t("redesign.heroTitle")}</h1>
            <p>{t("redesign.heroDescription")}</p>
            <ul className="wl-hero-highlights">{highlights.map(({icon:Icon,label,color})=><li key={label}><Icon aria-hidden="true" style={{color}}/>{label}</li>)}</ul>
            <div className="wl-hero-actions"><Link href="/auth/register" className="wl-link wl-primary">{t("getStarted")}<Arrow size={20} aria-hidden="true"/></Link><Link href="/pricing" className="wl-link">{t("viewPlans")}</Link></div>
        </div>
        <div className="wl-hero-art"><Image src="/wraplink-home-hero-approved.webp" alt={t("redesign.heroAlt")} width={1672} height={941} priority sizes="(max-width: 900px) 100vw, 66vw"/></div>
    </section>;
}
