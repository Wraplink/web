"use client";
import {useEffect,useState} from "react";
import {apiClient} from "@/lib/api/client";

type Settings={inactivityDays:number;purchaseDays:number;cooldownDays:number};
const endpoint="/api/v1/admin/email-notifications/marketing-settings";
export default function AdminMarketingSettings({fa}:{fa:boolean}){
 const [settings,setSettings]=useState<Settings|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 const [saved,setSaved]=useState(false);
 useEffect(()=>{
 let active=true;
 apiClient.get<Settings>(endpoint).then(r=>{if(active)setSettings(r.data)}).catch(()=>{if(active)setError(true)});
 return ()=>{active=false};
 },[]);
 const fields:{key:keyof Settings;en:string;fa:string;min:number}[]=[
 {key:"inactivityDays",en:"Days since last login",fa:"روزهای گذشته از آخرین ورود",min:7},
 {key:"purchaseDays",en:"Days without a paid purchase",fa:"روزهای بدون خرید اشتراک پولی",min:1},
 {key:"cooldownDays",en:"Days between automated reminders",fa:"فاصله روزانه بین یادآوری‌های خودکار",min:7}
 ];
 return <section className="space-y-4 rounded-xl border border-border p-5">
 <h2 className="text-lg font-bold">{fa?"بازاریابی خودکار":"Marketing automation"}</h2>
 <p className="text-sm text-muted-foreground">{fa?"فقط برای کاربران دارای رضایت بازاریابی و تنظیمات فعال ارسال می‌شود. رویدادها را در بخش رویدادها فعال کنید.":"Only opted-in customers with marketing consent are eligible. Enable each reminder in the Events section."}</p>
 {error&&<p role="alert" className="text-red-400">{fa?"دریافت یا ذخیره تنظیمات ناموفق بود.":"Unable to load or save marketing settings."}</p>}
 {saved&&<p role="status" className="text-green-500">{fa?"تنظیمات ذخیره شد.":"Settings saved."}</p>}
 {settings&&<form className="space-y-4" onSubmit={async e=>{
 e.preventDefault();setBusy(true);setError(false);setSaved(false);
 try{const r=await apiClient.put<Settings>(endpoint,settings);setSettings(r.data);setSaved(true)}catch{setError(true)}finally{setBusy(false)}
 }}>
 <div className="grid gap-4 sm:grid-cols-3">{fields.map(f=><label key={f.key} className="space-y-2 text-sm">
 <span className="block">{fa?f.fa:f.en}</span>
 <input type="number" required min={f.min} max={365} step={1} disabled={busy} value={Number.isNaN(settings[f.key])?"":settings[f.key]} onChange={e=>{setSaved(false);setSettings({...settings,[f.key]:e.target.valueAsNumber})}} className="w-full rounded-lg border border-border bg-popover p-2 text-popover-foreground"/>
 </label>)}</div>
 <button type="submit" disabled={busy} className="rounded-lg border border-border bg-secondary px-4 py-2 text-secondary-foreground disabled:opacity-50">{fa?"ذخیره تنظیمات":"Save settings"}</button>
 </form>}
 </section>
}
