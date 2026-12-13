import Hero from "@/components/home/Hero";
import {Link} from "@/i18n/navigation";
import {Gamepad2, Code2, Globe, ShieldCheck, Network, Activity, Server} from "lucide-react";

export default async function HomePage({params}: {params: Promise<{locale: string}>}) {
    const {locale} = await params;
    const fa = locale === "fa";
    const modes = [
        {name:"Gaming", title:fa?"بازی آنلاین":"Online gaming", description:fa?"اتصال هوشمند برای بازی‌ها و کنسول‌های سازگار":"Intelligent routing for supported games and consoles", icon:Gamepad2, color:"#42dfba"},
        {name:"Developer", title:fa?"توسعه‌دهندگان":"Developers", description:fa?"دسترسی به سرویس‌های منتخب توسعه نرم‌افزار":"Access supported software development services", icon:Code2, color:"#83baff"},
        {name:"Proxy", title:fa?"پروکسی":"Proxy", description:fa?"اتصال منعطف با HTTP و SOCKS5 برای برنامه‌های سازگار":"Flexible HTTP and SOCKS5 connectivity for compatible apps", icon:Globe, color:"#c5a5ff"},
    ];
    const features = [
        {icon:ShieldCheck, title:fa?"DNS امن":"Secure DNS", detail:fa?"پشتیبانی از DoT":"DNS over TLS"},
        {icon:Network, title:fa?"مسیریابی هوشمند":"Smart routing", detail:fa?"سیاست‌های اتصال":"Connection policies"},
        {icon:Activity, title:fa?"مدیریت اتصال":"Connection management", detail:fa?"مشاهده جلسات و مصرف":"Sessions and usage"},
        {icon:Server, title:fa?"زیرساخت توزیع‌شده":"Distributed infrastructure", detail:fa?"چند منطقه":"Multiple regions"},
    ];
    return <main className="wl-home" dir={fa?"rtl":"ltr"}>
        <style>{`
        .wl-home{background:#07131f;color:#f1f5f9;line-height:1.7}
        .wl-home *{box-sizing:border-box}
        .wl-home .wl-wrap{max-width:1280px;margin:0 auto;padding:24px 20px}
        .wl-home h1,.wl-home h2,.wl-home h3{font-weight:700;margin:0 0 10px}
        .wl-home h2{font-size:24px;text-align:center}
        .wl-home p{margin:0 0 12px;color:#c1cedd}
        .wl-home .wl-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
        .wl-home .wl-mode{border:1px solid var(--accent);border-radius:16px;padding:20px;background:#102234;display:flex;flex-direction:column;align-items:flex-start}
        .wl-home .wl-mode svg{color:var(--accent);margin-bottom:10px}
        .wl-home .wl-mode p{flex:1}
        .wl-home .wl-link{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 20px;border:1px solid #42dfba;border-radius:10px;color:#eafffa;text-decoration:none;font-weight:700}
        .wl-home .wl-primary{background:#42dfba;color:#06251e}
        .wl-home a:focus{outline:2px solid #fff;outline-offset:3px}
        .wl-home .wl-benefits{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;background:#102234;border-radius:16px;padding:20px;text-align:center}
        .wl-home .wl-benefits svg{margin:0 auto 8px;color:#42dfba}
        .wl-home .wl-benefits p{font-size:14px;margin:0}
        .wl-home .wl-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:20px;background:#103238;border-radius:16px;text-align:center;list-style:none;margin:0}
        .wl-home .wl-steps span{display:block;color:#42dfba;font-size:24px;font-weight:700}
        .wl-home .wl-center{text-align:center}
        @media(max-width:640px){.wl-home .wl-grid{grid-template-columns:1fr}.wl-home .wl-benefits{grid-template-columns:repeat(2,minmax(0,1fr))}.wl-home .wl-wrap{padding:18px 14px}.wl-home .wl-mode{padding:16px}.wl-home .wl-steps{padding:12px;gap:8px;font-size:14px}}
        `}</style>
        <Hero locale={locale}/>
        <section className="wl-wrap" aria-labelledby="wl-modes">
            <h2 id="wl-modes">{fa?"سرویس مناسب خود را انتخاب کنید":"Choose your connection mode"}</h2>
            <div className="wl-grid">{modes.map(({name,title,description,icon:Icon,color})=><article key={name} className="wl-mode" style={{"--accent":color} as React.CSSProperties}><Icon size={30} aria-hidden="true"/><h3>{title}</h3><p lang="en" dir="ltr">{name}</p><p>{description}</p><Link className="wl-link" href="/pricing">{fa?"مشاهده تعرفه‌ها":"View plans"}</Link></article>)}</div>
        </section>
        <section className="wl-wrap" aria-label={fa?"امکانات":"Features"}><div className="wl-benefits">{features.map(({icon:Icon,title,detail})=><div key={title}><Icon size={26} aria-hidden="true"/><h3>{title}</h3><p>{detail}</p></div>)}</div></section>
        <section className="wl-wrap"><h2>{fa?"فقط سه قدم تا اتصال":"Three steps to connect"}</h2><ol className="wl-steps">{(fa?["ساخت حساب","انتخاب سرویس","شروع اتصال"]:["Create account","Choose service","Connect"]).map((step,i)=><li key={step}><span>{i+1}</span>{step}</li>)}</ol></section>
        <section className="wl-wrap wl-center"><h2>{fa?"آماده اتصال هستید؟":"Ready to connect?"}</h2><Link className="wl-link wl-primary" href="/auth/register">{fa?"ساخت حساب":"Create account"}</Link></section>
    </main>;
}
