"use client";
import {useLatestLoad} from "@/hooks/useLatestLoad";
import {useAdminCapabilities} from "./adminCapabilities";
import {useCallback,useEffect,useRef,useState} from "react";
import {apiClient} from "@/lib/api/client";
import {emailEventLabel} from "./emailEventLabels";

const base="/api/v1/admin/email-notifications/publications";
const codes=["SERVICE_ANNOUNCEMENT","SERVICE_FEATURE_AVAILABLE","TERMS_UPDATED","PRIVACY_POLICY_UPDATED","NETWORK_MAINTENANCE_SCHEDULED","NETWORK_MAINTENANCE_COMPLETED","PROMOTION_AVAILABLE","SPECIAL_OFFER"];
type Customer={id:string;name:string;email:string;status:string;emailVerified:boolean};
type Publication={id:string;code:string;status:string;audience:string;recipientCount:number;sent:number;failed:number;suppressed:number;pending:number;processing:number};
type Preview=Publication&{content:{subjectFa:string;bodyFa:string;subjectEn:string;bodyEn:string}};
const initial={code:codes[0],audience:"selected",ids:"",subjectFa:"",bodyFa:"",subjectEn:"",bodyEn:""};
export default function AdminEmailPublications({fa}:{fa:boolean}){
 const canSearch=useAdminCapabilities().includes("users");
 const [draft,setDraft]=useState(initial);
 const [query,setQuery]=useState("");
 const [customers,setCustomers]=useState<Customer[]>([]);
 const [selected,setSelected]=useState<Customer[]>([]);
 const [searching,setSearching]=useState(false);
 const [searchError,setSearchError]=useState("");
 async function search(){
 if(!canSearch||searching||busy||query.trim().length<2)return;
 setSearching(true);setSearchError("");setCustomers([]);
 try{const r=await apiClient.get<{users:Customer[]}>("/api/v1/admin/access/users?limit=50&search="+encodeURIComponent(query.trim()));setCustomers(r.data.users);if(!r.data.users.length)setSearchError(fa?"کاربری یافت نشد.":"No customers found.")}
 catch{setSearchError(fa?"جستجو ناموفق بود. دسترسی مدیریت کاربران را بررسی کنید.":"Search failed. Check user-directory permissions.")}
 finally{setSearching(false)}
 }
 const [items,setItems]=useState<Publication[]>([]);
 const [preview,setPreview]=useState<Preview|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);
 const t=(en:string,ps:string)=>fa?ps:en;
 const refresh = useLatestLoad(
   useCallback(
     async (isCurrent, quiet) => {
       try {
         const r = await apiClient.get<{publications: Publication[]}>(base);
         if (!isCurrent()) return;
         setItems(r.data.publications);
       } catch {
         if (!isCurrent()) return;
         if (!quiet) setError(fa ? "دریافت اطلاعیه‌ها ناموفق بود." : "Unable to load announcements.");
       }
     },
     [fa, setItems],
   ),
 );
 const hasQueued=items.some(p=>p.status==="queued");
 useEffect(()=>{
 if(!hasQueued||busy)return;
 let active=true;
 let timer:ReturnType<typeof setTimeout>;
 async function poll(){
 if(!active)return;
 if(document.visibilityState==="visible")await refresh(true);
 if(active)timer=setTimeout(poll,5000);
 }
 timer=setTimeout(poll,5000);
 return()=>{active=false;clearTimeout(timer)};
 },[hasQueued,busy,refresh]);
 const ids=[...new Set([...selected.map(c=>c.id),...draft.ids.split(/[\s,]+/).filter(Boolean)].map(x=>x.toLowerCase()))];
 const validIds=ids.length>0&&ids.length<=1000&&new Set(ids.map(x=>x.toLowerCase())).size===ids.length&&ids.every(x=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x));
 const promotional=["PROMOTION_AVAILABLE","SPECIAL_OFFER"].includes(draft.code);
 const valid=(draft.audience==="all"||validIds)&&[draft.subjectFa,draft.bodyFa,draft.subjectEn,draft.bodyEn].every(x=>x.trim());
 async function action(fn:()=>Promise<void>){
 if(busy)return;setBusy(true);setError("");setNotice("");
 try{await fn();await refresh()}catch{setError(t("Operation failed. Refresh history before retrying.","عملیات ناموفق بود. پیش از تلاش مجدد تاریخچه را بازخوانی کنید."))}finally{setBusy(false)}
 }
 async function open(id:string){
 const r=await apiClient.get<Preview>(base+"/"+id);setPreview(r.data);dialog.current?.showModal();
 }
 const field="w-full rounded-lg border border-white/20 bg-transparent p-2";
 const button="rounded-lg border border-white/20 px-3 py-2 disabled:opacity-50";
 return <section className="space-y-4 rounded-xl border border-white/15 p-5">
 <h2 className="text-lg font-bold">{t("Announcements and campaigns","اطلاعیه‌ها و کمپین‌ها")}</h2>
 <p className="text-sm text-gray-400">{t("Creating a draft does not send emails. Delivery respects notification preferences.","ایجاد پیش‌نویس ایمیلی ارسال نمی‌کند. ارسال تابع تنظیمات اعلان است.")}</p>
 <label className="block">{t("Event","رویداد")}<select className="w-full rounded-lg border border-border bg-popover p-2 text-popover-foreground [&>option]:bg-popover [&>option]:text-popover-foreground" disabled={busy} value={draft.code} onChange={e=>setDraft({...draft,code:e.target.value})}>{codes.map(c=><option key={c} value={c}>{emailEventLabel(c,fa)}</option>)}</select></label>
 {promotional&&<p className="text-sm text-gray-400">{t("Only customers with recorded marketing consent and an enabled event preference are eligible. Selected ineligible customers must be removed before creating a draft.","فقط کاربران دارای رضایت بازاریابی و تنظیم فعال این رویداد مجاز هستند. کاربران منتخب غیرمجاز را پیش از ایجاد پیش‌نویس حذف کنید.")}</p>}
 <label className="block">{t("Audience","گیرندگان")}<select className="w-full rounded-lg border border-border bg-popover p-2 text-popover-foreground [&>option]:bg-popover [&>option]:text-popover-foreground" disabled={busy} value={draft.audience} onChange={e=>setDraft({...draft,audience:e.target.value})}><option value="selected">{t("Selected customers","کاربران منتخب")}</option><option value="all">{promotional?t("All eligible opted-in customers","همه کاربران واجد شرایط و دارای رضایت"):t("All active verified customers","همه کاربران فعال و تأییدشده")}</option></select></label>
 {draft.audience==="selected"&&<div className="space-y-2">
 <label className="block">{t("Search customers by name or email","جستجوی کاربران با نام یا ایمیل")}<input className={field} maxLength={100} disabled={busy||searching} value={query} onChange={e=>{setQuery(e.target.value);setCustomers([]);setSearchError("")}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void search()}}}/></label>
 <button type="button" className={button} disabled={!canSearch||busy||searching||query.trim().length<2} onClick={()=>void search()}>{searching?t("Searching…","در حال جستجو…"):t("Search","جستجو")}</button>
 {searchError&&<p role="status" className="text-sm text-gray-400">{searchError}</p>}
 {customers.length>0&&<div className="max-h-60 overflow-auto space-y-2">{customers.map(c=>{
 const checked=selected.some(x=>x.id===c.id);
 const eligible=c.status==="active"&&c.emailVerified;
 return <label key={c.id} className="flex items-center gap-3 rounded border border-white/15 p-2"><input type="checkbox" checked={checked} disabled={busy||!eligible||(!checked&&ids.length>=1000)} onChange={()=>setSelected(old=>checked?old.filter(x=>x.id!==c.id):[...old,c])}/><span className="min-w-0"><span className="block">{c.name||c.email}</span><span className="block break-all text-sm" dir="ltr">{c.email}</span><span className="text-xs text-gray-400">{eligible?t("Active and verified","فعال و تأییدشده"):t("Not eligible","غیرمجاز برای ارسال")}</span></span></label>
 })}</div>}
 <p className="text-sm">{t("Selected recipients","گیرندگان منتخب")}: {ids.length} / 1000</p>
 <div className="flex flex-wrap gap-2">{selected.map(c=><button type="button" key={c.id} className={button} disabled={busy} onClick={()=>setSelected(old=>old.filter(x=>x.id!==c.id))} aria-label={t("Remove ","حذف ")+c.email}>{c.email} ×</button>)}</div>
 <label className="block">{t("Customer UUIDs (comma or whitespace separated)","شناسه کاربران (جداشده با فاصله یا ویرگول)")}<textarea dir="ltr" className={field} rows={3} disabled={busy} value={draft.ids} onChange={e=>setDraft({...draft,ids:e.target.value})}/></label></div>}
 <div className="grid gap-3 md:grid-cols-2">{([true,false] as const).map(ps=>{
 const subject=ps?"subjectFa":"subjectEn",body=ps?"bodyFa":"bodyEn";
 return <div key={subject} dir={ps?"rtl":"ltr"} className="space-y-2"><h3>{ps?"فارسی":"English"}</h3><label className="block">{ps?"موضوع":"Subject"}<input className={field} maxLength={150} disabled={busy} value={draft[subject]} onChange={e=>setDraft({...draft,[subject]:e.target.value})}/></label><label className="block">{ps?"متن":"Message"}<textarea className={field} rows={4} maxLength={4000} disabled={busy} value={draft[body]} onChange={e=>setDraft({...draft,[body]:e.target.value})}/></label></div>
 })}</div>
 <button className={button} disabled={busy||!valid} onClick={()=>void action(async()=>{
 const {code,audience,subjectFa,bodyFa,subjectEn,bodyEn}=draft;
 const r=await apiClient.post<{id:string}>(base,{code,audience,userIds:audience==="all"?[]:ids,subjectFa,bodyFa,subjectEn,bodyEn});setDraft(initial);setSelected([]);setCustomers([]);setQuery("");setSearchError("");await open(r.data.id);
 })}>{t("Create draft and preview","ایجاد پیش‌نویس و پیش‌نمایش")}</button>
 {error&&<p role="alert" className="text-red-400">{error}</p>}{notice&&<p role="status" className="text-green-400">{notice}</p>}
 <div className="flex items-center justify-between"><div><h3 className="font-bold">{t("Publication history","تاریخچه اطلاعیه‌ها")}</h3>{hasQueued&&<p className="text-xs text-gray-400">{t("Delivery status refreshes every 5 seconds","وضعیت ارسال هر ۵ ثانیه به‌روز می‌شود")}</p>}</div><button className={button} disabled={busy} onClick={()=>void refresh()}>{t("Refresh","بازخوانی")}</button></div>
 {items.map(p=><article key={p.id} className="space-y-2 rounded-lg border border-white/15 p-3"><div className="flex flex-wrap justify-between gap-2"><strong>{emailEventLabel(p.code,fa)}</strong><span>{({draft:t("Draft","پیش‌نویس"),queued:t("Queued","در صف"),completed:t("Completed","تکمیل‌شده"),cancelled:t("Cancelled","لغوشده")} as Record<string,string>)[p.status]??p.status}</span></div><p>{t("Recipients","گیرندگان")}: {p.recipientCount}</p>{(p.status==="queued"||p.status==="completed")&&p.recipientCount>0&&<div className="space-y-1"><progress className="w-full" aria-label={t("Delivery progress","پیشرفت ارسال")} max={p.recipientCount} value={Math.min(p.recipientCount,p.sent+p.failed+p.suppressed)}/><p className="text-xs text-gray-400">{Math.round(100*Math.min(p.recipientCount,p.sent+p.failed+p.suppressed)/p.recipientCount)}% {t("processed","پردازش‌شده")}</p></div>}<div className="flex flex-wrap gap-3 text-sm">{[[t("Sent","ارسال‌شده"),p.sent],[t("Failed","ناموفق"),p.failed],[t("Suppressed","متوقف‌شده"),p.suppressed],[t("Pending","در انتظار"),p.pending],[t("Processing","در حال ارسال"),p.processing]].map(([label,count])=><span key={label}>{label}: {count}</span>)}</div><button className={button} disabled={busy} onClick={()=>void action(()=>open(p.id))}>{t("View","مشاهده")}</button></article>)}
 <dialog ref={dialog} onCancel={e=>{if(busy)e.preventDefault()}} className="m-auto max-h-[85vh] w-[min(92vw,42rem)] overflow-auto rounded-xl border border-gray-600 bg-gray-900 p-5 text-white backdrop:bg-black/60">
 {preview&&<div className="space-y-3"><h3 className="font-bold">{emailEventLabel(preview.code,fa)}</h3><p>{t("Recipient snapshot","تعداد گیرندگان")}: {preview.recipientCount}</p><p className="text-sm">{t("Actual deliveries may be fewer due to preferences.","تعداد ارسال واقعی ممکن است به دلیل تنظیمات کمتر باشد.")}</p>{([true,false] as const).map(ps=><div key={String(ps)} dir={ps?"rtl":"ltr"} className="rounded border border-white/20 p-3"><strong>{ps?preview.content.subjectFa:preview.content.subjectEn}</strong><p className="whitespace-pre-wrap break-words">{ps?preview.content.bodyFa:preview.content.bodyEn}</p></div>)}{error&&<p role="alert" className="text-red-400">{error}</p>}<div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={()=>dialog.current?.close()}>{t("Close","بستن")}</button>{preview.status==="draft"&&<><button className={button} disabled={busy} onClick={()=>void action(async()=>{await apiClient.post(base+"/"+preview.id+"/cancel");dialog.current?.close();setNotice(t("Draft cancelled.","پیش‌نویس لغو شد."))})}>{t("Cancel draft","لغو پیش‌نویس")}</button><button className={button} disabled={busy} onClick={()=>void action(async()=>{await apiClient.post(base+"/"+preview.id+"/confirm",{confirm:true,recipientCount:preview.recipientCount});dialog.current?.close();setNotice(t("Announcement queued.","اطلاعیه در صف ارسال قرار گرفت."))})}>{t("Confirm and queue","تأیید و ثبت در صف")}</button></>}</div></div>}
 </dialog>
 </section>;
}
