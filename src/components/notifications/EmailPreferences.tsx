"use client";
import {useLatestLoad} from "@/hooks/useLatestLoad";
import {useCallback,useState} from "react";
import {useLocale} from "next-intl";
import {Mail} from "lucide-react";
import {apiClient} from "@/lib/api/client";
import {emailEventLabel} from "@/components/admin/emailEventLabels";
type Event={code:string;category:string;enabled:boolean;effectiveEnabled:boolean;required:boolean;supported:boolean};
const base="/api/v1/me/email-notifications/preferences";
const categories:Record<string,string>={bandwidth:"مصرف حجم",subscription:"اشتراک",payment:"پرداخت",security:"امنیت",network:"شبکه",promotion:"پیشنهادها",support:"پشتیبانی",rewards:"پاداش",announcement:"اطلاعیه"};
export default function EmailPreferences(){
 const fa=useLocale()==="fa";
 const [events,setEvents]=useState<Event[]|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const refresh = useLatestLoad(
   useCallback(
     async (isCurrent) => {
       try {
         const {data} = await apiClient.get<{events: Event[]}>(base);
         if (!isCurrent()) return;
         setEvents(data.events);
         setError("");
       } catch {
         if (!isCurrent()) return;
         setError(fa ? "تنظیمات ایمیل در دسترس نیست." : "Email preferences are unavailable.");
       }
     },
     [fa],
   ),
 );
 async function change(event:Event,enabled:boolean){
 if(busy||event.required||!event.supported)return;
 setBusy(true);setError("");
 try{await apiClient.patch(base+"/"+encodeURIComponent(event.code),{enabled});await refresh();}
 catch{setError(fa?"ذخیره تنظیمات ناموفق بود.":"Could not save preference.");}
 finally{setBusy(false);}
 }
 const supported=(events??[]).filter(e=>e.supported);
 return <section className="space-y-3" dir={fa?"rtl":"ltr"}>
 <h3 className="flex items-center gap-2 font-bold"><Mail size={18}/>{fa?"اعلان‌های ایمیلی":"Email notifications"}</h3>
 <p className="text-xs text-gray-400">{fa?"ایمیل‌های دلخواه خود را انتخاب کنید. ایمیل‌های ضروری احراز هویت قابل غیرفعال‌سازی نیستند.":"Choose optional emails. Required authentication emails cannot be disabled."}</p>
 {error&&<div role="alert" className="text-sm text-red-300">{error} <button type="button" className="underline" disabled={busy} onClick={()=>void refresh()}>{fa?"تلاش مجدد":"Retry"}</button></div>}
 {!events&&!error&&<p role="status">{fa?"در حال بارگذاری…":"Loading…"}</p>}
 {[...new Set(supported.map(e=>e.category))].map(category=><details key={category} className="rounded-xl border border-white/10 p-3" open={category==="bandwidth"||category==="subscription"?true:undefined}>
 <summary className="cursor-pointer font-medium">{fa?categories[category]??category:category.charAt(0).toUpperCase()+category.slice(1)}</summary>
 {supported.filter(e=>e.category===category).map(e=><label key={e.code} className="flex items-center justify-between gap-2 border-t border-white/10 py-3 text-sm">
 <span>{emailEventLabel(e.code,fa)}{e.required?<small className="block text-gray-400">{fa?"ضروری":"Required"}</small>:e.enabled&&!e.effectiveEnabled?<small className="block text-gray-400">{fa?"ارسال فعلاً غیرفعال است":"Delivery currently disabled"}</small>:null}</span>
 <input type="checkbox" className="size-4 shrink-0 accent-cyan-500" checked={e.enabled} disabled={busy||e.required} onChange={ev=>void change(e,ev.target.checked)}/>
 </label>)}
 </details>)}
 </section>
}
