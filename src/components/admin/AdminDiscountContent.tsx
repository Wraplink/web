"use client";
import {useLatestLoad} from "@/hooks/useLatestLoad";
import {useAdminCapabilities} from "./adminCapabilities";
import {useCallback,useEffect,useState} from "react";
import {useLocale} from "next-intl";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {Mail,AlertTriangle} from "lucide-react";
import {createAdminDiscount,disableAdminDiscount,listAdminDiscounts,sendAdminDiscountEmail,searchDiscountCustomers,type DiscountCustomer,type AdminDiscount} from "@/lib/api/adminDiscounts";

export default function AdminDiscountContent(){
 const caps=useAdminCapabilities();
 const fa=useLocale()==="fa";
 const t=(en:string, persian:string)=>fa?persian:en;
 const [items,setItems]=useState<AdminDiscount[]>([]);
 const [code,setCode]=useState("");
 const [kind,setKind]=useState<"percent"|"fixed">("percent");
 const [value,setValue]=useState("");
 const [currency,setCurrency]=useState("USD");
 const [expiry,setExpiry]=useState("");
 const [limit,setLimit]=useState("");
 const [scope,setScope]=useState<"public"|"private">("public");
 const [assignedUserId,setAssignedUserId]=useState("");
 const [customerQuery,setCustomerQuery]=useState("");
 const [customers,setCustomers]=useState<DiscountCustomer[]>([]);
 const [searchError,setSearchError]=useState(false);
 const [selectedCustomer,setSelectedCustomer]=useState<DiscountCustomer|null>(null);
 useEffect(()=>{
  let cancelled=false;
  if(scope!=="private"||selectedCustomer||customerQuery.trim().length<2)return;
  const timer=setTimeout(()=>{void searchDiscountCustomers(customerQuery.trim()).then(items=>{if(!cancelled)setCustomers(items)}).catch(()=>{if(!cancelled)setSearchError(true)})},300);
  return ()=>{cancelled=true;clearTimeout(timer)};
 },[scope,customerQuery,selectedCustomer]);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const [confirmation,setConfirmation]=useState<{action:"email"|"disable";item:AdminDiscount}|null>(null);
 const [denied,setDenied]=useState(false);
 const refresh = useLatestLoad(
   useCallback(
     async (isCurrent) => {
       try {
         const discounts = await listAdminDiscounts();
         if (!isCurrent()) return;
         setItems(discounts);
         setDenied(false);
       } catch (e) {
         if (!isCurrent()) return;
         if ((e as {response?: {status?: number}}).response?.status === 403) setDenied(true);
         else setError(fa ? "بارگذاری تخفیف‌ها ناموفق بود" : "Unable to load discounts");
       }
     },
     [fa],
   ),
 );
 async function submit(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError("");
  try{
   if(scope==="private"&&!assignedUserId)throw new Error(t("Select a customer","یک مشتری انتخاب کنید"));
   const amount=Number(value);
   if(!Number.isSafeInteger(amount)||amount<=0||(kind==="percent"&&amount>10000))throw new Error(t("Invalid discount value","مقدار تخفیف نامعتبر است"));
   await createAdminDiscount({code:code.trim().toUpperCase(),discountType:kind,discountValue:amount,currency:kind==="fixed"?currency.toUpperCase():null,active:true,startsAt:null,expiresAt:expiry?new Date(expiry).toISOString():null,maxRedemptions:limit?Number(limit):scope==="private"?1:null,assignedUserId:scope==="private"?assignedUserId.trim():null});
   setCode("");setValue("");setAssignedUserId("");setSelectedCustomer(null);setCustomerQuery("");setCustomers([]);setSearchError(false);await refresh();
  }catch(e){setError(e instanceof Error?e.message:t("Failed to create discount","ایجاد تخفیف ناموفق بود"))}
  finally{setBusy(false)}
 }
 async function sendEmail(id:string){
  setBusy(true);setError("");setNotice("");
  try{await sendAdminDiscountEmail(id);setNotice(t("Discount email submitted to the mail server.","ایمیل تخفیف به سرور ایمیل تحویل داده شد."));await refresh()}catch(e){const response=(e as {response?:{status?:number;data?:{error?:string}}}).response;
   const reason=response?.data?.error;
   setError(response?.status===429?t("Please wait 60 seconds before resending.","برای ارسال مجدد ۶۰ ثانیه صبر کنید."):
    response?.status===409&&reason==="recipient has not granted marketing consent"?t("This customer has not granted marketing consent.","این مشتری رضایت خود را برای دریافت ایمیل‌های تبلیغاتی اعلام نکرده است."):
    response?.status===409&&reason==="discount email notifications are disabled"?t("Discount email notifications are disabled in the notification settings.","ارسال ایمیل تخفیف در تنظیمات اعلان‌ها غیرفعال است."):
    response?.status===409?t("The discount or recipient is no longer eligible.","تخفیف یا گیرنده دیگر شرایط ارسال ایمیل را ندارد."):
    t("Unable to send discount email","ارسال ایمیل تخفیف ناموفق بود"));await refresh()}finally{setBusy(false)}
 }
 async function disable(id:string){
  setBusy(true);setError("");
  try{await disableAdminDiscount(id);await refresh()}catch{setError(t("Failed to disable discount","غیرفعال‌سازی تخفیف ناموفق بود"))}finally{setBusy(false)}
 }
 return <main dir={fa?"rtl":"ltr"} className="mx-auto max-w-5xl px-6 py-12">
  <h1 className="mb-4 text-3xl font-bold">{t("Discount management","مدیریت تخفیف‌ها")}</h1>
  {denied?<p role="alert">{t("You do not have permission to manage discounts.","شما مجوز مدیریت تخفیف‌ها را ندارید.")}</p>:<>
   {notice&&<p role="status" className="mb-4 text-green-500">{notice}</p>}
   {error&&<p role="alert" className="mb-4 text-red-400">{error}</p>}
   {caps.includes("discounts_create")&&<form onSubmit={submit} className="mb-8 grid gap-4 rounded-xl border border-white/20 p-5 sm:grid-cols-2">
    <label>{t("Audience","مخاطبان")}<select value={scope} onChange={e=>{setScope(e.target.value as "public"|"private");setCustomers([]);setSearchError(false)}} className="mt-2 w-full rounded border bg-gray-900 p-2"><option value="public">{t("All customers","همه مشتریان")}</option><option value="private">{t("Specific customer","مشتری خاص")}</option></select></label>
    {scope==="private"&&<div className="space-y-2"><label>{t("Customer email or name","ایمیل یا نام مشتری")}<input value={customerQuery} onChange={e=>{setCustomerQuery(e.target.value);setCustomers([]);setSearchError(false);setAssignedUserId("");setSelectedCustomer(null)}} placeholder={t("Search customers","جستجوی مشتریان")} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    {selectedCustomer?<p role="status">{selectedCustomer.name} · {selectedCustomer.email} {selectedCustomer.emailVerified?"":t("(Unverified email)","(ایمیل تأیید نشده)")}</p>:<div className="space-y-1">{searchError&&<p role="alert">{t("Customer search failed","جستجوی مشتری ناموفق بود")}</p>}{customers.map(customer=><button type="button" key={customer.id} onClick={()=>{setSelectedCustomer(customer);setAssignedUserId(customer.id);setCustomerQuery(customer.email);setCustomers([])}} className="block w-full rounded border p-2 text-start">{customer.name} · {customer.email}</button>)}</div>}</div>}
    <label>{t("Code (optional — generated automatically if blank)","کد تخفیف (اختیاری؛ در صورت خالی بودن خودکار تولید می‌شود)")}<input placeholder={t("Automatic code","کد خودکار")} minLength={3} maxLength={64} value={code} onChange={e=>setCode(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    <label>{t("Type","نوع")}<select value={kind} onChange={e=>setKind(e.target.value as "percent"|"fixed")} className="mt-2 w-full rounded border bg-gray-900 p-2"><option value="percent">{t("Percentage (basis points)","درصدی (صدم درصد)")}</option><option value="fixed">{t("Fixed amount (minor units)","مبلغ ثابت (کوچک‌ترین واحد پول)")}</option></select></label>
    <label>{t("Value","مقدار")}<input required type="number" min={1} step={1} value={value} onChange={e=>setValue(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    {kind==="fixed"&&<label>{t("Currency","ارز")}<input required maxLength={3} value={currency} onChange={e=>setCurrency(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>}
    <label>{t("Expiration (optional)","تاریخ انقضا (اختیاری)")}<input type="datetime-local" value={expiry} onChange={e=>setExpiry(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    <label>{t("Maximum uses","حداکثر دفعات استفاده")}<input type="number" min={1} step={1} value={limit} placeholder={scope==="private"?"1":t("Unlimited","نامحدود")} onChange={e=>setLimit(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    <button disabled={busy} className="rounded bg-cyan-600 p-3 disabled:opacity-50">{t("Create discount","ایجاد تخفیف")}</button>
   </form>}
   <div className="space-y-3">{items.map(item=><article key={item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/20 p-4">
    <div><strong>{item.code}</strong><p className="text-sm text-gray-400">{item.discountType==="percent"?String(item.discountValue/100)+"%":String(item.discountValue)+" "+item.currency+" minor units"} · {item.assignedUserId?t("Private · ","اختصاصی · ")+(item.assignedUserEmail??item.assignedUserId):t("Public","عمومی")} · {item.redemptions} {t("uses","بار استفاده")} · {item.active?t("Active","فعال"):t("Disabled","غیرفعال")}</p>{item.assignedUserId&&<p className="text-sm text-gray-400">{t("Email:","ایمیل:")} {item.emailStatus==="sent"?t("Submitted to mail server","تحویل به سرور ایمیل"):item.emailStatus==="failed"?t("Failed","ناموفق"):item.emailStatus==="pending"?t("Pending","در انتظار"):t("Not sent","ارسال نشده")} · {item.emailAttempts} {t("attempts","تلاش")} {item.lastEmailAt&&" · "+new Date(item.lastEmailAt).toLocaleString()}</p>}</div>
    {caps.includes("discounts_email")&&item.active&&item.assignedUserId&&<button disabled={busy} onClick={()=>setConfirmation({action:"email",item})} className="rounded border px-3 py-2">{item.emailAttempts?t("Resend email","ارسال مجدد ایمیل"):t("Send email","ارسال ایمیل")}</button>}
    {caps.includes("discounts_disable")&&item.active&&<button disabled={busy} onClick={()=>setConfirmation({action:"disable",item})} className="rounded border border-red-500 px-3 py-2 text-red-300">{t("Disable","غیرفعال‌سازی")}</button>}
   </article>)}</div>
  </>}
  <Dialog open={confirmation!==null} onOpenChange={open=>{if(!open&&!busy)setConfirmation(null)}}>
   <DialogContent dir={fa?"rtl":"ltr"} showCloseButton={false} className="sm:max-w-md">
    {confirmation&&<>
     <div className={confirmation.action==="email"?"text-cyan-500":"text-destructive"}>{confirmation.action==="email"?<Mail size={28}/>:<AlertTriangle size={28}/>}</div>
     <DialogTitle>{confirmation.action==="email"?t("Send discount email","ارسال ایمیل تخفیف"):t("Disable discount","غیرفعال‌سازی تخفیف")}</DialogTitle>
     <DialogDescription>{confirmation.action==="email"?t("Send this discount to the assigned customer's verified email, subject to marketing consent and notification settings?","تخفیف با رعایت رضایت تبلیغاتی و تنظیمات اعلان‌ها به ایمیل تأییدشده مشتری ارسال شود؟"):t("This code will no longer be available for new redemptions.","این کد دیگر برای استفاده جدید در دسترس نخواهد بود.")}</DialogDescription>
     <div className="rounded-lg border p-3 space-y-1"><strong dir="ltr">{confirmation.item.code}</strong>{confirmation.action==="email"&&<p dir="ltr" className="break-all text-muted-foreground">{confirmation.item.assignedUserEmail}</p>}</div>
     <DialogFooter>
      <Button type="button" variant="outline" disabled={busy} onClick={()=>setConfirmation(null)}>{t("Cancel","انصراف")}</Button>
      <Button type="button" variant={confirmation.action==="disable"?"destructive":"default"} disabled={busy} onClick={async()=>{if(busy)return; if(confirmation.action==="email")await sendEmail(confirmation.item.id);else await disable(confirmation.item.id);setConfirmation(null)}}>{busy?t("Please wait…","لطفاً صبر کنید…"):confirmation.action==="email"?t("Send email","ارسال ایمیل"):t("Disable","غیرفعال‌سازی")}</Button>
     </DialogFooter>
    </>}
   </DialogContent>
  </Dialog>
 </main>;
}
