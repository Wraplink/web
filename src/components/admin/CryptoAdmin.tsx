"use client";
import {useEffect,useState} from "react";
import {Link} from "@/i18n/navigation";
import {apiClient} from "@/lib/api/client";
import {InvoiceDetails,states,type Invoice} from "@/components/checkout/CryptoInvoice";
import {useAdminCapabilities} from "./adminCapabilities";

const base="/api/v1/admin/payment-reviews/crypto";
const input="rounded-lg border border-current/30 bg-transparent px-3 py-2";
const button="rounded-lg bg-cyan-800 px-4 py-2 text-white disabled:opacity-50";
type Policy={Enabled:boolean;Currency:string;Min:string;Max:string;Minutes:number;Confirmations:number;PollSeconds:number;RateSource:string;Method:string};
const fields=[
 ["Min","Minimum (minor units)","حداقل (واحد خرد)"],["Max","Maximum (minor units)","حداکثر (واحد خرد)"],
 ["Minutes","Expiry in minutes","انقضا به دقیقه"],
 ["Confirmations","Required confirmations","تأییدهای لازم"],["PollSeconds","Reconcile every (seconds)","فاصله بررسی به ثانیه"]
] as const;
export function CryptoConfig({locale}:{locale:string}){
 const fa=locale==="fa",tr=(en:string,fr:string)=>fa?fr:en;
 const caps=useAdminCapabilities();
 const edit=caps.includes("methods_update");
 const [policy,set]=useState<Policy>(),[configured,setConfigured]=useState(false),[busy,wait]=useState(false),[message,notify]=useState("");
 useEffect(()=>{apiClient.get(base+"/config").then(({data})=>{set(data.policy);setConfigured(data.configured)}).catch(()=>notify(fa?"خطا در دریافت تنظیمات":"Configuration unavailable"))},[fa]);
 async function submit(test:boolean){
 wait(true);notify("");
 try{if(test)await apiClient.post(base+"/test",policy);else await apiClient.put(base+"/config",policy);
 notify(test?tr("TRON and BTCPay connected","اتصال ترون و درگاه برقرار است"):tr("Settings saved","تنظیمات ذخیره شد"))}
 catch{notify(tr("Check settings, gateway credentials and TRON connectivity.","تنظیمات، اطلاعات درگاه و اتصال ترون را بررسی کنید."))}
 finally{wait(false)}
 }
 return <section className="mx-auto max-w-3xl space-y-5 p-5" dir={fa?"rtl":"ltr"}>
 <h1 className="text-2xl font-bold">{tr("Crypto Payments","پرداخت رمزارزی")}</h1>
 <div className="grid gap-3 sm:grid-cols-2">
 <label className="grid gap-1">{tr("Provider","درگاه")}<select className={input} disabled><option>BTCPay Server</option></select></label>
 <label className="grid gap-1">{tr("Asset and network","ارز و شبکه")}<select className={input} disabled><option>USDT · TRON (TRC20)</option></select></label>
 {caps.includes("currencies_view")&&<Link className="underline" href="/admin/currencies">{tr("Currencies, limits and exchange rates","ارزها، محدودیت‌ها و نرخ تبدیل")}</Link>}
 {caps.includes("fees_manage")&&<Link className="underline" href="/admin/transaction-fees">{tr("Transaction fees","کارمزد تراکنش‌ها")}</Link>}
 </div>
 <p>{tr("The server manages credentials, wallet and rate rules. Only exact, verified payments settle automatically.","اطلاعات ورود، کیف پول و نرخ در سرور تنظیم می‌شود. فقط پرداخت دقیق و تأییدشده خودکار تسویه می‌شود.")}</p>
 {policy&&<fieldset disabled={!edit||busy} className="grid gap-5 sm:grid-cols-2">
 <label><input type="checkbox" checked={policy.Enabled} disabled={!configured&&!policy.Enabled} onChange={e=>set({...policy,Enabled:e.target.checked})}/> {tr("Enable checkout","فعال‌سازی پرداخت")}</label>
 <p>{configured?tr("Server configured","سرور تنظیم شده"):tr("Server disabled or credentials missing","سرور غیرفعال یا اطلاعات ناقص است")}</p>
 <label className="grid gap-1">{tr("Invoice currency","ارز صورتحساب")}<select className={input} value={policy.Currency} onChange={e=>set({...policy,Currency:e.target.value})}>{["USD","EUR","IRR"].map(c=><option key={c}>{c}</option>)}</select></label>
 <label className="grid gap-1">{tr("Exchange rate source","منبع نرخ ارز")}<input className={input} readOnly value={policy.RateSource}/></label>
 {fields.map(([key,en,fr])=><label key={key} className="grid gap-1">{tr(en,fr)}<input dir="ltr" className={input} inputMode="numeric" value={policy[key]} onChange={e=>{const v=e.target.value;if(/^\d*$/.test(v))set({...policy,[key]:key==="Min"||key==="Max"?v:Number(v)})}}/></label>)}
 <button className={button} onClick={()=>submit(true)}>{tr("Test connection","آزمایش اتصال")}</button>
 <button className={button} onClick={()=>submit(false)}>{tr("Save settings","ذخیره تنظیمات")}</button>
 </fieldset>}<p role="status">{message}</p></section>
}
export function CryptoTransactions({locale}:{locale:string}){
 const fa=locale==="fa",tr=(en:string,fr:string)=>fa?fr:en;
 const decide=useAdminCapabilities().includes("receipts_decide");
 const [rows,set]=useState<Invoice[]>([]),[q,search]=useState(""),[state,filter]=useState(""),[busy,wait]=useState(false),[error,fail]=useState(false);
 async function load(id?:string){
 wait(true);fail(false);
 try{if(id)await apiClient.post(base+"/"+id+"/reconcile");
 set((await apiClient.get<Invoice[]>(base,{params:{q,state}})).data)}
 catch{fail(true)}finally{wait(false)}
 }
 useEffect(()=>{apiClient.get<Invoice[]>(base).then(r=>set(r.data)).catch(()=>fail(true))},[]);
 return <section dir={fa?"rtl":"ltr"} className="mx-auto max-w-4xl space-y-4 p-5">
 <h1 className="text-2xl font-bold">{tr("Crypto Transactions","تراکنش‌های رمزارز")}</h1>
 <form className="flex flex-wrap gap-3" onSubmit={e=>{e.preventDefault();void load()}}>
 <input className={input+" min-w-0 flex-1"} placeholder={tr("Exact ID, address or transaction hash","شناسه، آدرس یا هش دقیق")} value={q} onChange={e=>search(e.target.value)}/>
 <select className={input} aria-label={tr("State","وضعیت")} value={state} onChange={e=>filter(e.target.value)}><option value="">{tr("All states","همه وضعیت‌ها")}</option>{Object.keys(states).map(s=><option key={s} value={s}>{fa?states[s]:s}</option>)}</select>
 <button disabled={busy} className={button}>{tr("Search","جستجو")}</button></form>
 {error&&<p role="alert">{tr("Operation failed. Refresh to check the current status.","عملیات ناموفق بود. وضعیت را دوباره بررسی کنید.")}</p>}
 {rows.map(i=><details key={i.id} className="space-y-4 break-all rounded-xl border border-current/20 p-4">
 <summary className="cursor-pointer">{fa?states[i.state]:i.state} · {i.due} USDT · {i.id}</summary>
 <InvoiceDetails invoice={i} fa={fa}/><p>{i.subscriptionId} · {i.address}</p>
 <ol>{i.history.map((h,n)=><li key={n}>{new Date(h.time).toLocaleString(fa?"fa-IR":"en-US")} · {fa?states[h.event]??h.event:h.event}</li>)}</ol>
 {decide&&<button className={button} disabled={busy} onClick={()=>{if(window.confirm(tr("Recheck this payment with the gateway? Verified settlement may activate the plan.","پرداخت دوباره بررسی شود؟ تأیید ممکن است پلن را فعال کند.")))void load(i.id)}}>{tr("Reconcile","بررسی دوباره")}</button>}
 </details>)}</section>
}
