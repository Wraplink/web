"use client";
import {useEffect,useState} from "react";
import {formatMinor} from "@/lib/money";
import {QRCodeSVG} from "qrcode.react";
import {apiClient} from "@/lib/api/client";

export type Invoice = {
 id:string; state:string; subscriptionId:string; price:string; fee:string; discount:string; tax:string; inclusive:boolean;
 currency:string; total:string; due:string; paid:string; address:string; expires:string; rate:string;
 confirmations:number; required:number; transactions:string[]; history:{event:string;time:string}[];
};
export const cryptoPath="/api/v1/me/checkout/crypto";
export const states: Record<string,string> = {
 Pending:"در انتظار پرداخت",Detected:"تراکنش شناسایی شد",Confirming:"در حال تأیید",Confirmed:"تأیید شد",
 Completed:"تکمیل شد",Underpaid:"پرداخت کمتر از مبلغ",Overpaid:"پرداخت بیشتر از مبلغ",
 Expired:"منقضی شد",Failed:"ناموفق","Manual Review":"بررسی دستی",Refunded:"بازپرداخت شد"
};
export function InvoiceDetails({invoice:i,fa}:{invoice:Invoice;fa:boolean}){
 const tr=(en:string,fr:string)=>fa?fr:en;
 return <div className="space-y-2 break-words text-sm">
 <strong role="status">{fa?states[i.state]:i.state}</strong>
 <p dir="ltr" className="break-all">{i.id}</p>
 {i.currency&&<><dl>{[[tr("Price","قیمت"),i.price],[tr("Discount","تخفیف"),i.discount],[i.inclusive?tr("Tax included","مالیات شامل‌شده"):tr("Tax","مالیات"),i.tax],[tr("Fee","کارمزد"),i.fee],[tr("Total","مجموع"),i.total]].map(([k,v])=><div key={k} className="flex flex-wrap justify-between gap-2"><dt>{k}</dt><dd dir="ltr">{formatMinor(v,i.currency,fa?"fa":"en")}</dd></div>)}</dl>
 {i.rate&&<p dir="ltr">1 USDT = {i.rate} {i.currency}</p>}
 <p>{tr("Received","دریافت شده")} <bdi>{i.paid} USDT</bdi></p>
 <p>{tr("Confirmations","تأییدها")} <bdi>{i.confirmations} / {i.required}</bdi></p></>}
 {i.transactions?.map(hash=><a className="block break-all underline" key={hash} href={"https://tronscan.org/#/transaction/"+encodeURIComponent(hash)} target="_blank" rel="noreferrer">{hash}</a>)}
 </div>
}
export function CryptoInvoice({initial,fa,onPaid}:{initial:Invoice;fa:boolean;onPaid:()=>void}){
 const [i,setInvoice]=useState(initial),[now,setNow]=useState(()=>Date.now()),[offline,setOffline]=useState(false);
 const tr=(en:string,fr:string)=>fa?fr:en;
 useEffect(()=>{
 let active=true, busy=false, generation=0;
 const tick=window.setInterval(()=>setNow(Date.now()),1000);
 async function poll(){
 if(busy||document.hidden)return;
 const request=generation;
 busy=true;
 try{const {data}=await apiClient.get<Invoice>(cryptoPath+"/"+encodeURIComponent(initial.id));
 if(data.id!==initial.id)throw new Error("Invoice mismatch");
 if(active&&request===generation){setInvoice(data);setOffline(false);if(data.state==="Completed")onPaid()}}
 catch{if(active)setOffline(true)}finally{busy=false}
 }
 function visibility(){
 generation++;
 setOffline(true);
 if(!document.hidden)void poll();
 }
 document.addEventListener("visibilitychange",visibility);
 const timer=window.setInterval(poll,5000);
 return ()=>{active=false;document.removeEventListener("visibilitychange",visibility);clearInterval(timer);clearInterval(tick)};
 },[initial.id,onPaid]);
 const seconds=Math.max(0,Math.ceil((Date.parse(i.expires)-now)/1000));
 return <section className="mx-auto my-8 max-w-lg space-y-4 rounded-2xl border border-current/20 p-5" dir={fa?"rtl":"ltr"}>
 <h2 className="text-xl font-bold">{tr("Pay with USDT","پرداخت با تتر")} · TRON (TRC20)</h2>
 <InvoiceDetails invoice={i} fa={fa}/>
 {offline&&<p role="alert">{tr("Status unavailable. Do not send funds until reconnected.","وضعیت در دسترس نیست. تا اتصال دوباره پرداخت نکنید.")}</p>}
 {!offline&&i.state==="Pending"&&i.address&&seconds>0?<><p className="rounded-lg border border-amber-500 p-3">{tr("Send only USDT on TRON (TRC20). Using another network may permanently lose your funds. Send once.","فقط تتر در شبکه ترون (TRC20) ارسال کنید. استفاده از شبکه دیگر ممکن است باعث از دست رفتن دارایی شود. فقط یک بار پرداخت کنید.")}</p>
 <p dir="ltr" className="text-center text-xl font-bold">{i.due} USDT · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</p>
 <QRCodeSVG role="img" className="mx-auto max-w-full" value={i.address} size={192} marginSize={4} title={tr("TRON receiving address","آدرس دریافت ترون")}/>
 <code dir="ltr" className="block select-all break-all text-center">{i.address}</code></>:<p>{tr("Do not send additional funds. Check the status or contact support with the invoice ID.","وجه بیشتری ارسال نکنید. وضعیت را بررسی کنید یا شناسه را به پشتیبانی بدهید.")}</p>}
 </section>
}
