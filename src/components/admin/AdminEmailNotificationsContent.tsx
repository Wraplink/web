"use client";
import {useLatestLoad} from "@/hooks/useLatestLoad";
import {useAdminCapabilities} from "@/components/admin/adminCapabilities";
import {useSearchParams} from "next/navigation";
import {useCallback,useState} from "react";
import {useLocale} from "next-intl";
import AdminMarketingSettings from "./AdminMarketingSettings";
import AdminEmailPublications from "./AdminEmailPublications";
import AdminEmailMessageComposer from "./AdminEmailMessageComposer";
import {emailEventLabel} from "./emailEventLabels";
import {apiClient} from "@/lib/api/client";

type Event={code:string;category:string;enabled:boolean;required:boolean;defaultEnabled:boolean;supported:boolean};
type Delivery={id:number;userId:string;code:string;status:string;attempts:number;createdAt:string};
type Audit={id:number;code:string;enabled:boolean;actorId:string;createdAt:string};
const base="/api/v1/admin/email-notifications";
const categories:Record<string,string>={bandwidth:"مصرف حجم",subscription:"اشتراک",payment:"پرداخت",security:"امنیت",network:"شبکه",promotion:"تخفیف و پیشنهاد",support:"پشتیبانی",rewards:"پاداش",announcement:"اطلاعیه"};
const statuses:Record<string,string>={pending:"در انتظار",processing:"در حال ارسال",sent:"ارسال‌شده",failed:"ناموفق",suppressed:"متوقف‌شده"};
export default function AdminEmailNotificationsContent(){
 const caps=useAdminCapabilities();

 const locale=useLocale(),fa=locale==="fa";
 const deliveryFilter=useSearchParams().get("status"); const [events,setEvents]=useState<Event[]>([]);
 const [enabled,setEnabled]=useState<boolean|null>(null);
 const [stats,setStats]=useState<Record<string,number>>({});
 const [deliveries,setDeliveries]=useState<Delivery[]>([]);
 const [audit,setAudit]=useState<Audit[]>([]);
 const [category,setCategory]=useState("");
 const [search,setSearch]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const refresh = useLatestLoad(
   useCallback(
     async (isCurrent) => {
       try {
         const [e, g, s, d, a] = await Promise.all([
           apiClient.get<{events: Event[]}>(base + "/events"),
           apiClient.get<{enabled: boolean}>(base + "/settings"),
           apiClient.get<Record<string, number>>(base + "/statistics"),
           apiClient.get<{deliveries: Delivery[]}>(
             base + "/deliveries" + (deliveryFilter === "failed" ? "?status=failed" : ""),
           ),
           apiClient.get<{audit: Audit[]}>(base + "/audit"),
         ]);
         if (!isCurrent()) return;
         setEvents(e.data.events);
         setEnabled(g.data.enabled);
         setStats(s.data);
         setDeliveries(d.data.deliveries);
         setAudit(a.data.audit);
         setError("");
       } catch {
         if (!isCurrent()) return;
         setError(
           fa
             ? "دریافت تنظیمات ناموفق بود. دسترسی و فعال بودن سرویس را بررسی کنید."
             : "Unable to load settings. Check permissions and service availability.",
         );
       }
     },
     [fa, deliveryFilter],
   ),
 );
 async function mutate(action:()=>Promise<unknown>,test=false){
 setBusy(true);setError("");setNotice("");
 try{await action();setNotice(test?(fa?"پیام توسط سرور ایمیل پذیرفته شد.":"Test message accepted by the mail relay."):(fa?"تنظیمات ذخیره شد.":"Settings saved."));await refresh();}
 catch{setError(fa?"عملیات ناموفق بود.":"Operation failed.");}finally{setBusy(false);}
 }
 const button="rounded-lg border border-white/20 px-4 py-2 disabled:opacity-50";
 return <main dir={fa?"rtl":"ltr"} className="mx-auto max-w-6xl space-y-6 px-6 py-10">
 <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{fa?"اعلان‌های ایمیلی":"Email notifications"}</h1><button className={button} disabled={!caps.includes("email_test")||busy} onClick={()=>void refresh()}>{fa?"بازخوانی":"Refresh"}</button></header>
 {error&&<p role="alert" className="text-red-400">{error}</p>}{notice&&<p role="status" className="text-green-400">{notice}</p>}
 {enabled===null?<p>{fa?"تنظیمات در دسترس نیست یا در حال بارگذاری است.":"Settings loading or unavailable."}</p>:<>
 <section className="rounded-xl border border-white/15 p-5 space-y-3"><label className="flex items-center justify-between gap-4"><span>{fa?"فعال‌سازی اعلان‌های ایمیلی":"Enable optional email notifications"}</span><input type="checkbox" checked={enabled} disabled={!caps.includes("email_settings")||busy} onChange={e=>{const value=e.target.checked;void mutate(()=>apiClient.put(base+"/settings",{enabled:value}))}}/></label><p className="text-sm text-gray-400">{fa?"ایمیل‌های ضروری احراز هویت مستثنی هستند.":"Required authentication emails are excluded."}</p><button className={button} disabled={!caps.includes("email_test")||busy} onClick={()=>void mutate(()=>apiClient.post(base+"/test"),true)}>{fa?"ارسال ایمیل آزمایشی به حساب من":"Send test email to my account"}</button></section>
 {caps.includes("email_settings")&&events.some(e=>e.code==="USER_INACTIVE"&&e.supported)&&<AdminMarketingSettings fa={fa}/>}
 {caps.includes("email_message")&&events.some(e=>e.code==="ADMIN_MESSAGE_RECEIVED"&&e.supported)&&<AdminEmailMessageComposer fa={fa} onPublished={refresh}/>}
 {caps.includes("email_publish")&&events.some(e=>e.code==="SERVICE_ANNOUNCEMENT"&&e.supported)&&<AdminEmailPublications fa={fa}/>}
 <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">{Object.entries(stats).map(([key,value])=><div key={key} className="rounded-xl border border-white/15 p-4"><p className="text-sm text-gray-400">{fa?statuses[key]??key:key}</p><p className="text-2xl font-bold">{value.toLocaleString(locale)}</p></div>)}</section>
 <section className="rounded-xl border border-white/15 p-5"><h2 className="mb-4 text-lg font-bold">{fa?"رویدادها":"Events"}</h2><select aria-label={fa?"دسته‌بندی":"Category"} className="mb-4 rounded border border-border bg-popover text-popover-foreground [&>option]:bg-popover [&>option]:text-popover-foreground p-2" value={category} onChange={e=>setCategory(e.target.value)}><option value="">{fa?"همه دسته‌ها":"All categories"}</option>{[...new Set(events.map(e=>e.category))].map(c=><option key={c} value={c}>{fa?categories[c]??c:c}</option>)}</select>
 <input className="mb-4 ms-2 rounded border bg-transparent p-2" aria-label={fa?"جستجوی رویداد":"Search events"} placeholder={fa?"جستجو":"Search"} value={search} onChange={e=>setSearch(e.target.value)}/>
 {events.filter(e=>(!category||e.category===category)&&(!search|| (emailEventLabel(e.code,fa)+" "+e.code).toLowerCase().includes(search.toLowerCase()))).map(e=><label key={e.code} className="flex items-center justify-between gap-3 border-b border-white/10 py-3"><span><span className="block text-sm" >{emailEventLabel(e.code,fa)}</span>{!e.supported&&<small className="block text-gray-400">{fa?"هنوز پیاده‌سازی نشده":"Not yet implemented"}</small>}{e.required&&<small className="text-gray-400">{fa?"ضروری":"Required"}</small>}</span><input type="checkbox" checked={e.enabled} disabled={!caps.includes("email_settings")||busy||e.required||!e.supported} onChange={ev=>{const value=ev.target.checked;void mutate(()=>apiClient.patch(base+"/events/"+encodeURIComponent(e.code),{enabled:value}))}}/></label>)}</section>
 <section id="deliveries" className="overflow-x-auto rounded-xl border border-white/15 p-5"><h2 className="mb-3 text-lg font-bold">{fa?"تاریخچه ارسال":"Delivery history"}</h2><table className="w-full text-start text-sm"><thead><tr>{(fa?["رویداد","وضعیت","تلاش","زمان"]:["Event","Status","Attempts","Time"]).map(t=><th key={t} className="p-2 text-start">{t}</th>)}</tr></thead><tbody>{deliveries.map(d=><tr key={d.id} className="border-t border-white/10"><td className="p-2">{emailEventLabel(d.code,fa)}</td><td>{fa?statuses[d.status]??d.status:d.status}</td><td>{d.attempts}</td><td>{new Date(d.createdAt).toLocaleString(locale)}</td></tr>)}</tbody></table></section>
 <section id="deliveries" className="overflow-x-auto rounded-xl border border-white/15 p-5"><h2 className="mb-3 text-lg font-bold">{fa?"تاریخچه تغییرات":"Settings audit"}</h2>{audit.map(a=><div key={a.id} className="flex flex-wrap justify-between gap-2 border-b border-white/10 py-2 text-sm"><span>{emailEventLabel(a.code,fa)}</span><span>{a.enabled?(fa?"فعال":"Enabled"):(fa?"غیرفعال":"Disabled")}</span><span>{a.actorId}</span><span>{new Date(a.createdAt).toLocaleString(locale)}</span></div>)}</section>
 </>}
 </main>
}
