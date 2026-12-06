"use client";
import {useEffect,useState} from "react";
import {createAdminDiscount,disableAdminDiscount,listAdminDiscounts,sendAdminDiscountEmail,searchDiscountCustomers,type DiscountCustomer,type AdminDiscount} from "@/lib/api/adminDiscounts";

export default function AdminDiscountContent(){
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
  setCustomers([]);setSearchError(false);
  if(scope!=="private"||selectedCustomer||customerQuery.trim().length<2)return;
  const timer=setTimeout(()=>{void searchDiscountCustomers(customerQuery.trim()).then(items=>{if(!cancelled)setCustomers(items)}).catch(()=>{if(!cancelled)setSearchError(true)})},300);
  return ()=>{cancelled=true;clearTimeout(timer)};
 },[scope,customerQuery,selectedCustomer]);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const [denied,setDenied]=useState(false);
 async function refresh(){
  try{setItems(await listAdminDiscounts());setDenied(false)}
  catch(e){if((e as {response?:{status?:number}}).response?.status===403)setDenied(true);else setError("Unable to load discounts")}
 }
 useEffect(()=>{void refresh()},[]);
 async function submit(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError("");
  try{
   if(scope==="private"&&!assignedUserId)throw new Error("Select a customer");
   const amount=Number(value);
   if(!Number.isSafeInteger(amount)||amount<=0||(kind==="percent"&&amount>10000))throw new Error("Invalid discount value");
   await createAdminDiscount({code:code.trim().toUpperCase(),discountType:kind,discountValue:amount,currency:kind==="fixed"?currency.toUpperCase():null,active:true,startsAt:null,expiresAt:expiry?new Date(expiry).toISOString():null,maxRedemptions:limit?Number(limit):scope==="private"?1:null,assignedUserId:scope==="private"?assignedUserId.trim():null});
   setCode("");setValue("");setAssignedUserId("");setSelectedCustomer(null);setCustomerQuery("");await refresh();
  }catch(e){setError(e instanceof Error?e.message:"Failed to create discount")}
  finally{setBusy(false)}
 }
 async function sendEmail(id:string){
  if(!window.confirm("Send this discount to the assigned customer's verified email?"))return;
  setBusy(true);setError("");setNotice("");
  try{await sendAdminDiscountEmail(id);setNotice("Discount email submitted to the mail server.");await refresh()}catch(e){setError((e as {response?:{status?:number}}).response?.status===429?"Please wait 60 seconds before resending.":"Unable to send discount email");await refresh()}finally{setBusy(false)}
 }
 async function disable(id:string){
  if(!window.confirm("Disable this discount code?"))return;
  setBusy(true);setError("");
  try{await disableAdminDiscount(id);await refresh()}catch{setError("Failed to disable discount")}finally{setBusy(false)}
 }
 return <main className="mx-auto max-w-5xl px-6 py-12">
  <h1 className="mb-4 text-3xl font-bold">Discount management</h1>
  {denied?<p role="alert">You do not have permission to manage discounts.</p>:<>
   {notice&&<p role="status" className="mb-4 text-green-500">{notice}</p>}
   {error&&<p role="alert" className="mb-4 text-red-400">{error}</p>}
   <form onSubmit={submit} className="mb-8 grid gap-4 rounded-xl border border-white/20 p-5 sm:grid-cols-2">
    <label>Audience<select value={scope} onChange={e=>setScope(e.target.value as "public"|"private")} className="mt-2 w-full rounded border bg-gray-900 p-2"><option value="public">All customers</option><option value="private">Specific customer</option></select></label>
    {scope==="private"&&<div className="space-y-2"><label>Customer email or name<input value={customerQuery} onChange={e=>{setCustomerQuery(e.target.value);setAssignedUserId("");setSelectedCustomer(null)}} placeholder="Search customers" className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    {selectedCustomer?<p role="status">{selectedCustomer.name} · {selectedCustomer.email} {selectedCustomer.emailVerified?"":"(Unverified email)"}</p>:<div className="space-y-1">{searchError&&<p role="alert">Customer search failed</p>}{customers.map(customer=><button type="button" key={customer.id} onClick={()=>{setSelectedCustomer(customer);setAssignedUserId(customer.id);setCustomerQuery(customer.email);setCustomers([])}} className="block w-full rounded border p-2 text-start">{customer.name} · {customer.email}</button>)}</div>}</div>}
    <label>Code (optional — generated automatically if blank)<input placeholder="Automatic code" minLength={3} maxLength={64} value={code} onChange={e=>setCode(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    <label>Type<select value={kind} onChange={e=>setKind(e.target.value as "percent"|"fixed")} className="mt-2 w-full rounded border bg-gray-900 p-2"><option value="percent">Percentage (basis points)</option><option value="fixed">Fixed amount (minor units)</option></select></label>
    <label>Value<input required type="number" min={1} step={1} value={value} onChange={e=>setValue(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    {kind==="fixed"&&<label>Currency<input required maxLength={3} value={currency} onChange={e=>setCurrency(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>}
    <label>Expiration (optional)<input type="datetime-local" value={expiry} onChange={e=>setExpiry(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    <label>Maximum uses<input type="number" min={1} step={1} value={limit} placeholder={scope==="private"?"1":"Unlimited"} onChange={e=>setLimit(e.target.value)} className="mt-2 w-full rounded border bg-transparent p-2"/></label>
    <button disabled={busy} className="rounded bg-cyan-600 p-3 disabled:opacity-50">Create discount</button>
   </form>
   <div className="space-y-3">{items.map(item=><article key={item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/20 p-4">
    <div><strong>{item.code}</strong><p className="text-sm text-gray-400">{item.discountType==="percent"?String(item.discountValue/100)+"%":String(item.discountValue)+" "+item.currency+" minor units"} · {item.assignedUserId?"Private · "+(item.assignedUserEmail??item.assignedUserId):"Public"} · {item.redemptions} uses · {item.active?"Active":"Disabled"}</p>{item.assignedUserId&&<p className="text-sm text-gray-400">Email: {item.emailStatus==="sent"?"Submitted to mail server":item.emailStatus==="failed"?"Failed":item.emailStatus==="pending"?"Pending":"Not sent"} · {item.emailAttempts} attempts {item.lastEmailAt&&" · "+new Date(item.lastEmailAt).toLocaleString()}</p>}</div>
    {item.active&&item.assignedUserId&&<button disabled={busy} onClick={()=>void sendEmail(item.id)} className="rounded border px-3 py-2">{item.emailAttempts?"Resend email":"Send email"}</button>}
    {item.active&&<button disabled={busy} onClick={()=>void disable(item.id)} className="rounded border border-red-500 px-3 py-2 text-red-300">Disable</button>}
   </article>)}</div>
  </>}
 </main>;
}
