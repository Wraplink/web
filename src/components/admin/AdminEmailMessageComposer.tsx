"use client";
import {useAdminCapabilities} from "./adminCapabilities";
import {useRef,useState} from "react";
import {apiClient} from "@/lib/api/client";

type Customer={id:string;email:string;name:string;status:string;emailVerified:boolean};
const empty={userId:"",subjectFa:"",bodyFa:"",subjectEn:"",bodyEn:""};
export default function AdminEmailMessageComposer({fa,onPublished}:{fa:boolean;onPublished:()=>Promise<void>}){
 const canSearch=useAdminCapabilities().includes("users");
 const [draft,setDraft]=useState(empty);
 const [query,setQuery]=useState("");
 const [customers,setCustomers]=useState<Customer[]>([]);
 const [searching,setSearching]=useState(false);
 const [searchNotice,setSearchNotice]=useState("");
 const [selected,setSelected]=useState<Customer|null>(null);
 async function searchCustomers(){
 if(!canSearch||searching||busy||query.trim().length<2)return;
 setSearching(true);setSearchNotice("");setCustomers([]);
 try{
 const result=await apiClient.get<{users:Customer[]}>("/api/v1/admin/access/users?limit=50&search="+encodeURIComponent(query.trim()));
 setCustomers(result.data.users);
 if(!result.data.users.length)setSearchNotice(fa?"کاربری یافت نشد.":"No customers found.");
 }catch{setSearchNotice(fa?"جستجو ناموفق بود. دسترسی مدیریت کاربران را بررسی کنید.":"Search failed. Check user-directory permissions.");}
 finally{setSearching(false);}
 }
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [previewFa,setPreviewFa]=useState(fa);
 const dialog=useRef<HTMLDialogElement>(null);
 const publication=useRef<string|null>(null);
 const valid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(draft.userId.trim())&&Object.values(draft).every(v=>v.trim().length>0);
 function change(key:keyof typeof empty,value:string){
 publication.current=null;setDraft(prev=>({...prev,[key]:value}));setNotice("");setError("");
 }
 async function publish(){
 if(busy||!valid)return;
 setBusy(true);setError("");setNotice("");
 try{
 publication.current??=crypto.randomUUID();
 const result=await apiClient.post<{queued:boolean}>("/api/v1/admin/email-notifications/messages",{...draft,userId:draft.userId.trim(),publicationId:publication.current});
 dialog.current?.close();
 setNotice(result.data.queued?(fa?"پیام در صف ارسال قرار گرفت.":"Message queued for delivery."):(fa?"این پیام قبلاً ثبت شده است.":"This publication was already queued."));
 setDraft(empty);setSelected(null);setCustomers([]);setQuery("");publication.current=null;await onPublished();
 }catch{setError(fa?"ثبت پیام ناموفق بود. می‌توانید دوباره تلاش کنید.":"Publication failed. You can retry.");}
 finally{setBusy(false);}
 }
 const field="w-full rounded-lg border border-white/20 bg-transparent p-3";
 const button="rounded-lg border border-white/20 px-4 py-2 disabled:opacity-50";
 return <section className="space-y-4 rounded-xl border border-white/15 p-5">
 <h2 className="text-lg font-bold">{fa?"ارسال پیام به کاربر":"Send a customer message"}</h2>
 <p className="text-sm text-gray-400">{fa?"ارسال ایمیل تابع تنظیمات اعلان کاربر و مدیر است.":"Delivery respects administrator and customer email preferences."}</p>
 <div className="space-y-2">
 <label className="block space-y-1"><span>{fa?"جستجوی کاربر با نام یا ایمیل":"Find customer by name or email"}</span><input className={field} maxLength={100} disabled={busy||searching} value={query} onChange={e=>{setQuery(e.target.value);setCustomers([]);setSearchNotice("")}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void searchCustomers()}}}/></label>
 <button className={button} disabled={!canSearch||busy||searching||query.trim().length<2} onClick={()=>void searchCustomers()}>{searching?(fa?"در حال جستجو…":"Searching…"):(fa?"جستجو":"Search")}</button>
 {searchNotice&&<p role="status" className="text-sm text-gray-400">{searchNotice}</p>}
 {customers.length>0&&<div className="max-h-64 space-y-2 overflow-auto rounded-lg border border-white/15 p-2">{customers.map(c=>{
 const eligible=c.status==="active"&&c.emailVerified;
 return <button key={c.id} type="button" disabled={busy||!eligible} aria-pressed={draft.userId===c.id} className="block w-full rounded-lg border border-white/15 p-3 text-start disabled:opacity-50" onClick={()=>{setSelected(c);change("userId",c.id);setCustomers([])}}>
 <span className="block font-medium">{c.name||c.email}</span><span className="block break-all text-sm" dir="ltr">{c.email}</span><span className="text-xs text-gray-400">{eligible?(fa?"فعال و تأییدشده":"Active and verified"):(fa?"غیرمجاز برای ارسال":"Not eligible for delivery")}</span>
 </button>})}</div>}
 {selected&&<p role="status" className="rounded-lg border border-green-500/40 p-3 text-sm">{fa?"گیرنده انتخاب‌شده:":"Selected recipient:"} <span dir="ltr">{selected.name} — {selected.email}</span></p>}
 <label className="block space-y-1"><span>{fa?"یا شناسه کاربر (UUID)":"Or customer ID (UUID)"}</span><input dir="ltr" className={field} disabled={busy} value={draft.userId} onChange={e=>{setSelected(null);change("userId",e.target.value)}}/></label>
 </div>
 <div className="grid gap-4 md:grid-cols-2">
 {([true,false] as const).map(persian=>{
 const subject=persian?"subjectFa":"subjectEn",body=persian?"bodyFa":"bodyEn";
 return <div key={subject} dir={persian?"rtl":"ltr"} className="space-y-3">
 <h3 className="font-semibold">{persian?"فارسی":"English"}</h3>
 <label className="block space-y-1"><span>{persian?"موضوع":"Subject"}</span><input className={field} maxLength={150} disabled={busy} value={draft[subject]} onChange={e=>change(subject,e.target.value)}/></label>
 <label className="block space-y-1"><span>{persian?"متن پیام":"Message"}</span><textarea className={field} rows={5} maxLength={4000} disabled={busy} value={draft[body]} onChange={e=>change(body,e.target.value)}/><small>{draft[body].length}/4000</small></label>
 </div>})}
 </div>
 <button className={button} disabled={!valid||busy} onClick={()=>{setError("");dialog.current?.showModal()}}>{fa?"پیش‌نمایش و تأیید":"Preview and confirm"}</button>
 {notice&&<p role="status" className="text-green-400">{notice}</p>}
 <dialog ref={dialog} onCancel={e=>{if(busy)e.preventDefault()}} className="m-auto w-[min(92vw,36rem)] rounded-xl border border-gray-600 bg-gray-900 p-6 text-white backdrop:bg-black/60">
 <div className="space-y-4">
 <h3 className="text-lg font-bold">{fa?"تأیید ارسال پیام":"Confirm publication"}</h3>
 <p className="break-all text-sm" dir="ltr">{selected?selected.name+" — "+selected.email:draft.userId}</p>
 <div className="flex gap-2"><button className={button} aria-pressed={previewFa} onClick={()=>setPreviewFa(true)}>فارسی</button><button className={button} aria-pressed={!previewFa} onClick={()=>setPreviewFa(false)}>English</button></div>
 <div dir={previewFa?"rtl":"ltr"} className="space-y-3 rounded-lg border border-white/20 p-4"><h4 className="break-words font-bold">{previewFa?draft.subjectFa:draft.subjectEn}</h4><p className="max-h-60 overflow-auto whitespace-pre-wrap break-words">{previewFa?draft.bodyFa:draft.bodyEn}</p></div>
 {error&&<p role="alert" className="text-red-400">{error}</p>}
 <div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={()=>dialog.current?.close()}>{fa?"انصراف":"Cancel"}</button><button className={button} disabled={busy||!valid} onClick={()=>void publish()}>{busy?(fa?"در حال ثبت…":"Queueing…"):(fa?"تأیید و ثبت در صف":"Confirm and queue")}</button></div>
 </div></dialog>
 </section>;
}
