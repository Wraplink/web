import FinancialPrices from "@/components/home/FinancialPrices";
import {getTranslations} from "next-intl/server";
import Hero from "@/components/home/Hero";
import {Link} from "@/i18n/navigation";
import {Gamepad2, Code2, Globe, ShieldCheck, Network, Activity, Server} from "lucide-react";

export default async function HomePage({params}: {params: Promise<{locale: string}>}) {
    const {locale} = await params;
    const fa = locale === "fa";
    const t = await getTranslations({locale,namespace:"HomePage"});
    const modes = [
        {name:"Gaming", title:t("redesign.gamingTitle"), description:t("redesign.gamingDescription"), icon:Gamepad2, color:"#42dfba"},
        {name:"Developer", title:t("redesign.developerTitle"), description:t("redesign.developerDescription"), icon:Code2, color:"#83baff"},
        {name:"Proxy", title:t("redesign.proxyTitle"), description:t("redesign.proxyDescription"), icon:Globe, color:"#c5a5ff"},
    ];
    const features = [
        {icon:ShieldCheck, title:t("redesign.dnsTitle"), detail:t("redesign.dnsDetail")},
        {icon:Network, title:t("redesign.routingTitle"), detail:t("redesign.routingDetail")},
        {icon:Activity, title:t("redesign.managementTitle"), detail:t("redesign.managementDetail")},
        {icon:Server, title:t("redesign.infrastructureTitle"), detail:t("redesign.infrastructureDetail")},
    ];
    return <div className="wl-home" lang={locale} dir={fa?"rtl":"ltr"}>
        <style>{`
        .wl-home{color-scheme:dark;background:#07131f;color:#f1f5f9;line-height:1.7}
        .wl-home *{box-sizing:border-box}
        .wl-home[dir="rtl"]{font-family:Vazirmatn,Tahoma,sans-serif}

        .wl-home .wl-wrap{max-width:1280px;margin:0 auto;padding:24px 20px}
        .wl-home h1,.wl-home h2,.wl-home h3{font-weight:700;margin:0 0 10px}
        .wl-home h2{font-size:24px;text-align:center}
        .wl-home p{margin:0 0 12px;color:#c1cedd}
        .wl-home .wl-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
        .wl-home .wl-mode{position:relative;overflow:hidden;border:1px solid #294052;border-top:2px solid var(--accent);border-radius:18px;padding:26px;background:#102234;display:flex;flex-direction:column;align-items:flex-start}
        .wl-home .wl-mode svg{color:var(--accent);margin-bottom:14px;width:52px;height:52px;padding:12px;border:1px solid var(--accent);border-radius:14px;background:#07131f}.wl-home .wl-mode h3{font-size:22px}.wl-home .wl-mode .wl-link{border-color:var(--accent);color:var(--accent);width:100%;margin-top:8px}.wl-home .wl-mode .wl-mode-name{color:var(--accent);font-size:13px;font-weight:700;flex:0;letter-spacing:.04em}.wl-home .wl-capabilities{position:relative;max-width:1440px;margin:-20px auto 16px;padding:0 24px;z-index:1}.wl-home .wl-capabilities .wl-benefits{border:1px solid #29465b;background:#102234;box-shadow:0 12px 32px rgba(0,0,0,.2)}.wl-home .wl-benefits>div{display:flex;align-items:center;text-align:start;padding:8px 12px;min-width:0}.wl-home .wl-benefits>div+div{border-inline-start:1px solid #29465b}.wl-home .wl-benefits>div svg{flex-shrink:0;margin:0 10px}.wl-home .wl-benefits h3{font-size:16px;margin-bottom:4px}@media(max-width:900px){.wl-home .wl-capabilities{margin:0 auto 12px;padding:0 14px}.wl-home .wl-benefits>div{display:block;text-align:center;padding:8px}.wl-home .wl-benefits>div+div{border:0}.wl-home .wl-benefits>div svg{margin:0 auto 8px}}
        .wl-home .wl-mode p{flex:1}
        .wl-home .wl-link{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 20px;border:1px solid #42dfba;border-radius:10px;color:#eafffa;text-decoration:none;font-weight:700}
        .wl-home .wl-primary{background:#42dfba;color:#06251e}
        .wl-home a:focus{outline:2px solid #fff;outline-offset:3px}
        .wl-home .wl-benefits{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;background:#102234;border-radius:16px;padding:20px;text-align:center}
        .wl-home .wl-benefits svg{margin:0 auto 8px;color:#42dfba}
        .wl-home .wl-benefits p{font-size:14px;margin:0}
        .wl-home .wl-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:20px;background:linear-gradient(135deg,#102234,#103238);border:1px solid #29465b;border-radius:16px;text-align:center;list-style:none;margin:0}
        .wl-home .wl-steps span{display:block;color:#42dfba;font-size:24px;font-weight:700}
        .wl-home .wl-center{text-align:center;padding-top:36px;padding-bottom:48px}.wl-home .wl-center h2{margin-bottom:20px}
        @media(max-width:640px){.wl-home .wl-grid{grid-template-columns:1fr}.wl-home .wl-benefits{grid-template-columns:repeat(2,minmax(0,1fr))}.wl-home .wl-wrap{padding:18px 14px}.wl-home .wl-mode{padding:16px;display:grid;grid-template-columns:48px minmax(0,1fr);column-gap:12px;align-items:center}.wl-home .wl-mode svg{grid-column:1;grid-row:1 / 3;width:44px;height:44px;margin:0;padding:10px}.wl-home .wl-mode h3{grid-column:2;font-size:18px;margin:0}.wl-home .wl-mode .wl-mode-name{grid-column:2;margin:0;text-align:start}.wl-home .wl-mode p:not(.wl-mode-name),.wl-home .wl-mode .wl-link{grid-column:1 / -1}.wl-home .wl-mode p:not(.wl-mode-name){margin:10px 0 0}.wl-home .wl-steps{padding:12px;gap:8px;font-size:14px}}
        `}</style>
        <Hero locale={locale}/>
        <section className="wl-capabilities" aria-label={t("redesign.featuresLabel")}><div className="wl-benefits">{features.map(({icon:Icon,title,detail})=><div key={title}><Icon size={26} aria-hidden="true"/><div><h3>{title}</h3><p>{detail}</p></div></div>)}</div></section>
        <section className="wl-wrap" aria-labelledby="wl-modes">
            <h2 id="wl-modes">{t("redesign.modesTitle")}</h2>
            <div className="wl-grid">{modes.map(({name,title,description,icon:Icon,color})=><article key={name} className="wl-mode" style={{"--accent":color} as React.CSSProperties}><Icon size={30} aria-hidden="true"/><h3>{title}</h3><p className="wl-mode-name" lang="en" dir="ltr">{name}</p><p>{description}</p><Link className="wl-link" href="/pricing">{t("redesign.viewPlans")}</Link></article>)}</div>
        </section>
        <section className="wl-wrap"><h2>{t("redesign.stepsTitle")}</h2><ol className="wl-steps">{([t("redesign.stepAccount"),t("redesign.stepService"),t("redesign.stepConnect")]).map((step,i)=><li key={step}><span>{i+1}</span>{step}</li>)}</ol></section>
        <FinancialPrices locale={locale}/>
        <section className="wl-wrap wl-center"><h2>{t("redesign.readyTitle")}</h2><Link className="wl-link wl-primary" href="/auth/register">{t("redesign.createAccount")}</Link></section>
    </div>;
}
