"use client";
import {apiClient,getAccessToken} from "@/lib/api/client";
import {useEffect,useState} from "react";
import {currencyKey,cardQuote,type Quote} from "@/lib/finance";
import type {MarketPlan} from "@/lib/api/plans";
import {formatMinor} from "@/lib/money";

export function CurrencyPicker({plans,locale}:{plans:MarketPlan[];locale:string}){
 const [failed,setFailed]=useState(false);
 const [saving,setSaving]=useState(false);
 const selected=plans.find(p=>p.finance);
 if(!selected?.choices?.length)return null;
 return <label className="mx-auto mb-4 flex max-w-6xl items-center justify-end gap-3 text-sm">
 {locale==="fa"?"ارز پرداخت":"Payment currency"}
 <select dir="ltr" className="rounded-lg border bg-background px-3 py-2" value={selected.currency}
 disabled={saving} onChange={async event=>{
  const currency=event.target.value;
  setSaving(true);
  try{
   if(getAccessToken())await apiClient.put("/api/v1/me/finance/preference",{currency});
   localStorage.setItem(currencyKey,currency);sessionStorage.removeItem("wraplink_basket_discount");window.location.reload();
  }catch{setFailed(true);setSaving(false)}
 }}>
 {selected.choices.map(code=><option key={code}>{code}</option>)}</select>{failed&&<span role="alert">{locale==="fa"?"ارز ذخیره نشد":"Could not save currency"}</span>}</label>
}

export function useCardQuote(codes:string[],currency:string,discount:string,enabled:boolean){
 const key=enabled&&codes.length>0&&codes.length<=100?JSON.stringify([codes,currency,discount]):"";
 const [state,setState]=useState<{key:string;quote?:Quote;failed?:boolean}>({key:""});
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  if(!key)return;
  let active=true;let timer:number|undefined;
  const [lines,code,promo]=JSON.parse(key) as [string[],string,string];
  cardQuote(lines,code,promo).then(quote=>{
   if(!active)return;
   setState({key,quote});
   timer=window.setTimeout(()=>setState({key,failed:true}),Math.max(0,Date.parse(quote.expires)-Date.now()));
  }).catch(()=>{if(active)setState({key,failed:true})});
  return ()=>{active=false;window.clearTimeout(timer)};
 },[key,revision]);
 return {quote:key&&state.key===key?state.quote:undefined,failed:state.key===key&&state.failed,retry:()=>setRevision(n=>n+1)};
}

export function Breakdown({quote,locale,precision,locked}:{locked?:boolean;quote:Quote;locale:string;precision?:number}){
 const fa=locale==="fa";
 const row=(text:string,amount:string)=><div className="my-2 flex justify-between gap-2"><span>{text}</span><bdi>{formatMinor(amount,quote.currency,locale,precision)}</bdi></div>;
 return <div className="my-3 border-y py-2 text-sm" aria-live="polite">
 {row(fa?"مبلغ سفارش":"Order amount",quote.amount)}
 {quote.tax!=="0"&&row(quote.inclusive?(fa?"مالیات شامل‌شده":"Tax included"):(fa?"مالیات":"Tax"),quote.tax)}
 {quote.fee!=="0"&&row(fa?"کارمزد تراکنش":"Transaction fee",quote.fee)}
 {!locked&&<p>{fa?"اعتبار تا ":"Valid until "}{new Date(quote.expires).toLocaleTimeString(fa?"fa-IR":"en-US")}</p>}
 </div>
}

type Subtotal={currency:string;subtotal:string;lines:Record<string,string>};
export function useSubtotal(codes:string[],currency:string,enabled:boolean){
 const key=enabled&&codes.length&&codes.length<=100?JSON.stringify({codes,currency}):"";
 const [result,setResult]=useState<{key:string;data?:Subtotal}>({key:""});
 useEffect(()=>{
  if(!key)return;
  let active=true;
  apiClient.post<Subtotal>("/api/v1/finance/subtotal",JSON.parse(key)).then(({data})=>{
   if(active&&data.currency===currency)setResult({key,data});
  }).catch(()=>{if(active)setResult({key})});
  return ()=>{active=false};
 },[key,currency]);
 return result.key===key?result.data:undefined;
}
