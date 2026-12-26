"use client";
import {useEffect,useState} from "react";
import {useLocale} from "next-intl";
import {apiClient} from "@/lib/api/client";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {useAdminCapabilities} from "./adminCapabilities";

type RecordFields=Record<string,string>;
const definitions={
 currencies:["Currencies","ارزها","code name_en name_fa symbol iso_code decimals increment_minor display_format enabled is_default is_base sort_order","currencies_manage"],
 methods:["Method currencies","ارزهای روش پرداخت","method currency gateway_code gateway_decimals unit_divisor min_units max_units enabled","currencies_manage"],
 prices:["Fixed plan prices","قیمت ثابت پلن","plan currency price_minor enabled","currencies_manage"],
 rates:["Manual exchange rates","نرخ دستی ارز","base currency rate effective hours","rates_manage"],
 multicurrency:["Multi-currency checkout","پرداخت چندارزی","enabled","currencies_manage"],
 tax:["Tax rules","قوانین مالیات","name jurisdiction bps inclusive tax_fee enabled starts ends","tax_manage"],
 profiles:["Customer tax profiles","مشخصات مالیاتی مشتری","user_id jurisdiction exempt","tax_manage"],
 tax_enabled:["Tax collection","دریافت مالیات","enabled","tax_manage"],
 fees:["Transaction fee rules","قوانین کارمزد","currency method fixed_minor bps minimum_minor maximum_minor basis payer enabled starts ends","fees_manage"],
 fees_enabled:["Transaction fees","کارمزد تراکنش‌ها","enabled","fees_manage"],
 refunds:["Record a completed refund","ثبت بازپرداخت انجام‌شده","order_number reference currency amount_minor","receipts_decide"],
 settlements:["Record a verified settlement","ثبت تسویه تأییدشده","order_number reference settlement_currency settlement_minor provider_fee_minor conversion_fee_minor","receipts_decide"],
 report:["Financial reports","گزارش مالی","from to currency method status","financial_reports_view"],
} as const;
type Resource=keyof typeof definitions;
const pages={currencies:["currencies","methods","prices","rates","multicurrency"],tax:["tax","profiles","tax_enabled"],"transaction-fees":["fees","fees_enabled"],"financial-reports":["report","refunds","settlements"]} as const;
const persian:RecordFields={order_number:"شماره سفارش",reference:"کد پیگیری",amount_minor:"مبلغ",settlement_minor:"خالص تسویه",provider_fee_minor:"هزینه ارائه‌دهنده",conversion_fee_minor:"هزینه تبدیل",fee_currency:"ارز کارمزد",recorded_at:"زمان ثبت",code:"کد",name_en:"نام انگلیسی",name_fa:"نام فارسی",symbol:"نماد",iso_code:"کد ISO",decimals:"تعداد اعشار",increment_minor:"گام گرد کردن",display_format:"نمایش",enabled:"فعال",is_default:"پیش‌فرض",is_base:"مبنا",sort_order:"ترتیب",method:"روش",currency:"ارز",gateway_code:"کد پرداخت",gateway_decimals:"اعشار پرداخت",unit_divisor:"مقسوم‌علیه واحد",min_units:"حداقل",max_units:"حداکثر",plan:"کد پلن",price_minor:"قیمت",base:"ارز مبنا",rate:"نرخ",effective:"تاریخ اجرا",hours:"اعتبار به ساعت",name:"نام",jurisdiction:"حوزه مالیاتی",bps:"نرخ به واحد پایه",inclusive:"شامل مالیات",tax_fee:"مالیات کارمزد",starts:"شروع",ends:"پایان",user_id:"شناسه کاربر",exempt:"معاف",fixed_minor:"مبلغ ثابت",minimum_minor:"کف",maximum_minor:"سقف",basis:"مبنای محاسبه",payer:"پرداخت‌کننده",from:"از",to:"تا",status:"وضعیت",sales:"فروش",tax:"مالیات",customer_fees:"کارمزد مشتری",merchant_fees:"کارمزد فروشنده",provider_fees:"کارمزد ارائه‌دهنده",conversion_fees:"کارمزد تبدیل",refunds:"بازپرداخت",settled:"تسویه",base_code:"ارز مبنا",gross_base:"مجموع مبنا",records:"تعداد",settlement_currency:"ارز تسویه",converted:"تبدیل‌شده",version:"نسخه",source:"منبع",observed_at:"زمان ثبت"};
const translated:RecordFields={symbol:"نماد",code:"کد",name:"نام",toman:"تومان",order:"سفارش",net:"خالص",gross:"ناخالص",customer:"مشتری",merchant:"فروشنده",true:"بله",false:"خیر",card:"کارت",card_to_card:"کارت به کارت",manual:"دستی",succeeded:"موفق",failed:"ناموفق",pending:"در انتظار",refunded:"بازپرداخت‌شده",cancelled:"لغوشده"};
const options:Record<string,string[]>={display_format:["symbol","code","name","toman"],basis:["order","net","gross"],payer:["customer","merchant"],unit_divisor:["1","10"]};
for(const key of ["enabled","is_default","is_base","inclusive","tax_fee","exempt"]) options[key]=["false","true"];
const defaults:RecordFields={increment_minor:"1",sort_order:"0",min_units:"1",max_units:"9223372036854775807",fixed_minor:"0",minimum_minor:"0",bps:"0",hours:"24"};
const endpoint="/api/v1/admin/finance/";
function Panel({resource}:{resource:Resource}){
 const fa=useLocale()==="fa",caps=useAdminCapabilities();
 const [en,ir,keys,permission]=definitions[resource];
 const fields=keys.split(" ");
 const canWrite=caps.includes(permission);
 const ledger=resource==="refunds"||resource==="settlements";
 const [rows,setRows]=useState<RecordFields[]>([]);
 const [form,setForm]=useState<RecordFields>({});
 const [busy,setBusy]=useState(false);
 const [msg,setMsg]=useState("");
 const report=resource==="report";
 const fail=fa?"اطلاعات یا مجوزها را بررسی کنید.":"Check the values, payment configuration and permissions.";
 const label=(k:string)=>fa&&persian[k]?persian[k]:k.replace(/_/g," ");
 useEffect(()=>{
  let current=true;
  apiClient.get(endpoint+resource).then(({data})=>{
   if(current)setRows(resource==="report"?[...data.amounts,...data.consolidated]:data);
  }).catch(()=>{if(current)setMsg(fail)});
  return ()=>{current=false};
 },[resource,fail]);
 const value=(key:string)=>form[key]??options[key]?.[0]??defaults[key]??"";
 return <section className="space-y-4 rounded-2xl border bg-card p-5 text-card-foreground">
 <h2 className="text-xl font-bold">{fa?ir:en}</h2>
 {canWrite&&<form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={async e=>{
  e.preventDefault();if(busy)return;
  if(ledger&&!window.confirm(fa?"ثبت نهایی تراکنش بانکی انجام‌شده؟ این عملیات وجهی منتقل نمی‌کند.":"Record this completed bank transfer permanently? This does not move funds."))return;
  const payload:RecordFields={};for(const k of fields)payload[k]=value(k);
  setBusy(true);setMsg("");
  try{
   if(!report)await apiClient.put(endpoint+resource,payload);
   const {data}=await apiClient.get(endpoint+resource,{params:report?payload:undefined});
   setRows(report?[...data.amounts,...data.consolidated]:data);
   if(ledger)setForm({});
   setMsg(report?(fa?"به‌روز شد":"Updated"):(fa?"ذخیره شد":"Saved"));
  }catch{setMsg(fail)}finally{setBusy(false)}
 }}>
 {fields.map(k=><label key={k} className="grid gap-1 text-sm">{label(k)}
 {options[k]?<select className="h-9 rounded-md border bg-background px-2" value={value(k)} onChange={e=>setForm({...form,[k]:e.target.value})}>{options[k].map(o=><option key={o} value={o}>{fa&&Object.prototype.hasOwnProperty.call(translated,o)?translated[o]:o}</option>)}</select>:
 <Input dir="auto" type={["from","to"].includes(k)?"date":"text"} maxLength={160} placeholder={["starts","ends","effective"].includes(k)?"YYYY-MM-DDTHH:mm:ssZ":undefined} value={value(k)} onChange={e=>setForm({...form,[k]:e.target.value})}/>}</label>)}
 <Button type="submit" className="self-end" disabled={busy}>{report?(fa?"فیلتر":"Filter"):(fa?"ذخیره":"Save")}</Button></form>}
 <p role="status">{msg}</p>
 <div className="max-h-96 space-y-2 overflow-auto">{rows.map((row,i)=><article className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm break-all" key={i}>
 {Object.entries(row).map(([k,v])=><div key={k}><div className="text-xs text-muted-foreground">{label(k)}</div><bdi>{fa&&Object.prototype.hasOwnProperty.call(translated,String(v))?translated[String(v)]:String(v??"—")}</bdi></div>)}
 {canWrite&&!report&&!ledger&&<Button variant="outline" type="button" onClick={()=>{const copy:RecordFields={};for(const k of fields)copy[k]=String(row[k]??"");setForm(copy)}}>{fa?"بارگذاری در فرم":"Load into form"}</Button>}
 </article>)}</div></section>
}
export default function FinanceConfig({page}:{page:keyof typeof pages}){
 const fa=useLocale()==="fa";
 return <main className="mx-auto max-w-6xl space-y-5 px-5 py-10" dir={fa?"rtl":"ltr"}>
 <h1 className="text-3xl font-bold">{definitions[pages[page][0]][fa?1:0]}</h1>
 <p className="text-sm text-muted-foreground">{fa?"مبالغ به کوچک‌ترین واحد ارز هستند. ۱۰۰ واحد پایه برابر ۱٪ است. زمان را با منطقه زمانی وارد کنید. نرخ ارز تعداد واحد مقصد برای یک واحد مبناست.":"Enter amounts in minor units and rates in basis points (100 = 1%). Include a time zone on effective dates. Exchange rates are target units per base unit."}</p>
 {pages[page].map(resource=><Panel key={resource} resource={resource}/>)}
 </main>
}
