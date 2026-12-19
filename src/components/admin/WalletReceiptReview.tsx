"use client";
import {useLatestLoad} from "@/hooks/useLatestLoad";
import {useAdminCapabilities} from "./adminCapabilities";
import {useCallback,useState} from "react";
import {apiClient} from "@/lib/api/client";
type Receipt={id:string;depositId:string;filename:string;contentType:string;amountMinor:number;currency:string;createdAt:string;email:string;fullName:string};
export default function WalletReceiptReview({locale}:{locale:string}){
 const caps=useAdminCapabilities();
 const [items,setItems]=useState<Receipt[]>([]);const [busy,setBusy]=useState("");const [error,setError]=useState("");
 const load = useLatestLoad(
   useCallback(async (isCurrent) => {
     try {
       const {data} = await apiClient.get<{receipts: Receipt[]}>(
         "/api/v1/admin/payment-reviews/wallet-receipts",
       );
       if (!isCurrent()) return;
       setItems(data.receipts);
     } catch {
       if (!isCurrent()) return;
       setError("Could not load wallet receipts");
     }
   }, []),
 );
 const preview=async(id:string)=>{setBusy(id);try{const {data}=await apiClient.get<Blob>(`/api/v1/admin/payment-reviews/wallet-receipts/${id}/attachment`,{responseType:"blob"});const url=URL.createObjectURL(data);window.open(url,"_blank","noopener,noreferrer");setTimeout(()=>URL.revokeObjectURL(url),60000)}catch{setError("Unable to open payment proof")}finally{setBusy("")}};
 const decide=async(id:string,decision:"approved"|"rejected")=>{if(!window.confirm(decision==="approved"?"Verify funds arrived in the bank account before approval. Continue?":"Reject this wallet top-up?"))return;setBusy(id);try{await apiClient.post(`/api/v1/admin/payment-reviews/wallet-receipts/${id}/decision`,{decision});await load()}catch(e){const response=(e as {response?:{status?:number;data?:{error?:string}}})?.response;setError(response?.data?.error ? `Review failed (${response.status??"unknown"}): ${response.data.error}` : "Review failed. Check the backend logs and refresh the review list.")}finally{setBusy("")}};
 return <section className="mt-10 rounded-2xl border border-cyan-400/20 p-6"><div className="flex items-center justify-between"><h2 className="text-xl font-bold">{locale==="fa"?"رسیدهای شارژ کیف پول":"Wallet top-up receipts"}</h2><button type="button" onClick={()=>void load()} className="text-cyan-300">Refresh</button></div><p className="mt-2 text-sm text-gray-400">Approve only after independently verifying the bank transfer. Approval credits the wallet.</p>{error&&<p role="alert" className="mt-3 text-red-300">{error}</p>}<div className="mt-5 space-y-3">{items.length===0?<p className="text-gray-400">No pending wallet receipts.</p>:items.map(item=><article key={item.id} className="rounded-xl border border-white/15 p-4"><p className="font-semibold">{item.fullName} · {item.email}</p><p className="mt-1">{new Intl.NumberFormat(locale==="fa"?"fa-IR":"en-US").format(item.amountMinor)} {item.currency}</p><p className="mt-1 text-xs text-gray-400">{item.depositId} · {new Date(item.createdAt).toLocaleString()}</p><div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={!!busy} onClick={()=>void preview(item.id)} className="rounded-lg border border-white/30 px-3 py-2">View receipt</button><button type="button" disabled={!caps.includes("wallet_decide")||!!busy} onClick={()=>void decide(item.id,"approved")} className="rounded-lg bg-green-500 px-3 py-2 font-semibold text-black">Approve</button><button type="button" disabled={!caps.includes("wallet_decide")||!!busy} onClick={()=>void decide(item.id,"rejected")} className="rounded-lg border border-red-400 px-3 py-2 text-red-300">Reject</button></div></article>)}</div></section>
}
