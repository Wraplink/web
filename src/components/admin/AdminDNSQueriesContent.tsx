"use client";
import BandwidthHolds from "./BandwidthHolds";
import {Traffic} from "./AdminNetworkContent";
import {useAdminCapabilities} from "./adminCapabilities";

import {useEffect, useState} from "react";
import {useLocale} from "next-intl";
import {Link} from "@/i18n/navigation";
import {apiClient} from "@/lib/api/client";

type Query = {eventId:string;controllerId:string;observedAt:string;domain:string;sourceIp?:string;qtype:string;rcode:string;resolutionMode:string;durationMs:number;managed?:boolean;managedMode?:string;managedDomain?:string};
type Response = {queries:Query[];total:number;page:number;pageSize:number};
const PAGE_SIZE = 25;

export default function AdminDNSQueriesContent() {
    const permissions = useAdminCapabilities();
    const canManage = permissions.includes("dns_clear");
    const canManageDomains = permissions.includes("domains_view");
    const locale = useLocale();
    const fa = locale === "fa";
    const [search, setSearch] = useState("");
    const [submitted, setSubmitted] = useState("");
    const [sourceIp, setSourceIp] = useState("");
    const [submittedSourceIp, setSubmittedSourceIp] = useState("");
    const [controller, setController] = useState("");
    const [rcode, setRcode] = useState("");
    const [qtype, setQtype] = useState("");
    const [mode, setMode] = useState("");
    const [managed, setManaged] = useState("");
    const [page, setPage] = useState(1);
    const [refresh, setRefresh] = useState(0);
    const [data, setData] = useState<Response>({queries:[],total:0,page:1,pageSize:PAGE_SIZE});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [clearing, setClearing] = useState(false);
    const [confirmClear, setConfirmClear] = useState(false);
    const [notice, setNotice] = useState("");

    useEffect(() => {
        const abort = new AbortController();
        let timer:number;
        async function load(background=false) {
            if (background && document.hidden) {timer=window.setTimeout(()=>void load(true),15000);return}
            if(!background) setLoading(true);
            try {
                const params = new URLSearchParams({page:String(page),pageSize:String(PAGE_SIZE)});
                if (submitted) params.set("search",submitted);
                if (submittedSourceIp) params.set("sourceIp",submittedSourceIp);
                if (controller) params.set("controller",controller);
                if (rcode) params.set("rcode",rcode);
                if (qtype) params.set("qtype",qtype);
                if (mode) params.set("mode",mode);
                if (managed) params.set("managed",managed);
                const response = await apiClient.get<Response>(`/api/v1/admin/network/dns-queries?${params.toString()}`,{signal:abort.signal});
                if (!abort.signal.aborted) {setData(response.data);setError("")}
            } catch (err) {
                if (abort.signal.aborted) return;
                const message = (err as {response?:{data?:{error?:string}}})?.response?.data?.error;
                setError(message === "invalid source IP filter"
                    ? (fa?"یک نشانی معتبر IPv4 یا IPv6 وارد کنید.":"Enter a valid IPv4 or IPv6 address.")
                    : (fa?"بارگذاری درخواست‌های DNS ناموفق بود.":"Unable to load DNS queries."));
            } finally {
                if (!abort.signal.aborted) {setLoading(false);timer=window.setTimeout(()=>void load(true),15000)}
            }
        }
        void load();
        return () => {abort.abort();window.clearTimeout(timer)};
    },[page,submitted,submittedSourceIp,controller,rcode,qtype,mode,managed,refresh,fa]);

    async function clearReports() {
        setClearing(true);
        setError("");
        setNotice("");
        try {
            const result = await apiClient.delete<{deleted:number}>("/api/v1/admin/network/dns-queries?confirm=clear-all");
            setNotice(fa ? `تعداد ${result.data.deleted} گزارش DNS حذف شد.` : `Deleted ${result.data.deleted} DNS query reports.`);
            setPage(1);
            setRefresh(n=>n+1);
            setConfirmClear(false);
        } catch {
            setError(fa ? "حذف گزارش‌های DNS ناموفق بود." : "Unable to clear DNS reports.");
        } finally {
            setClearing(false);
        }
    }

    return <main className="mx-auto max-w-7xl px-6 py-10" dir={fa?"rtl":"ltr"}>
        <div className="flex flex-wrap items-center justify-between gap-4">
            <div><h1 className="text-3xl font-bold">{fa?"پایش درخواست‌های DNS":"DNS Query Monitoring"}</h1>
                <p className="mt-2 text-sm text-gray-400">{fa?"درخواست‌های ثبت‌شده توسط کنترلرهای DNS":"Queries reported by registered DNS controllers"}</p></div>
            <div className="flex flex-wrap gap-3">{permissions.includes("network_monitor")&&<Link href="/admin/network" className="rounded-lg border border-white/20 px-4 py-2">{fa?"شبکه":"Network"}</Link>}
                <button type="button" onClick={()=>setRefresh(n=>n+1)} className="rounded-lg bg-cyan-600 px-4 py-2 text-white">{fa?"به‌روزرسانی":"Refresh"}</button>
                {canManage && <button type="button" disabled={clearing} onClick={()=>setConfirmClear(true)} className="rounded-lg border border-red-500/60 px-4 py-2 text-red-300 disabled:opacity-50">{fa?"حذف گزارش‌ها":"Clear reports"}</button>}</div>
        </div>
        <form className="mt-8 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();setPage(1);setSubmitted(search.trim());setSubmittedSourceIp(sourceIp.trim())}}>
            <label className="min-w-48 flex-1 text-sm">{fa?"جست‌وجوی دامنه":"Domain search"}<input className="mt-2 w-full rounded-lg border border-white/20 bg-transparent p-3" value={search} onChange={e=>setSearch(e.target.value)} maxLength={253} /></label>
            <label className="min-w-40 text-sm">{fa?"آدرس IP مبدأ":"Source IP"}<input className="mt-2 w-full rounded-lg border border-white/20 bg-transparent p-3" dir="ltr" autoComplete="off" spellCheck={false} value={sourceIp} onChange={e=>setSourceIp(e.target.value)} maxLength={45}/></label>
            <label className="min-w-40 text-sm">{fa?"کنترلر":"Controller"}<input className="mt-2 w-full rounded-lg border border-white/20 bg-transparent p-3" value={controller} onChange={e=>{setController(e.target.value);setPage(1)}} maxLength={128}/></label>
            <label className="text-sm">{fa?"نتیجه":"Response"}<select className="mt-2 block rounded-lg border border-white/20 bg-slate-950 p-3" value={rcode} onChange={e=>{setRcode(e.target.value);setPage(1)}}><option value="">{fa?"همه":"All"}</option><option>NOERROR</option><option>NXDOMAIN</option><option>REFUSED</option><option>SERVFAIL</option></select></label>
            <label className="text-sm">{fa?"نوع درخواست":"Query type"}<select className="mt-2 block rounded-lg border border-white/20 bg-slate-950 p-3" value={qtype} onChange={e=>{setQtype(e.target.value);setPage(1)}}><option value="">{fa?"همه":"All"}</option><option>A</option><option>AAAA</option><option>CNAME</option><option>MX</option><option>TXT</option><option>NS</option><option>SOA</option><option>PTR</option><option>SRV</option><option>CAA</option></select></label>
            <label className="text-sm">{fa?"حالت پاسخ":"Resolution mode"}<select className="mt-2 block rounded-lg border border-white/20 bg-slate-950 p-3" value={mode} onChange={e=>{setMode(e.target.value);setPage(1)}}><option value="">{fa?"همه":"All"}</option><option value="normal">normal</option><option value="hijack">hijack</option><option value="route">route</option><option value="specific_ip">specific_ip</option><option value="block">block</option><option value="refused">refused</option><option value="servfail">servfail</option></select></label>
            <label className="text-sm">{fa?"مدیریت‌شده":"Managed"}<select className="mt-2 block rounded-lg border border-white/20 bg-slate-950 p-3" value={managed} onChange={e=>{setManaged(e.target.value);setPage(1)}}><option value="">{fa?"همه":"All"}</option><option value="true">{fa?"بله":"Yes"}</option><option value="false">{fa?"خیر":"No"}</option></select></label>
            <button type="submit" className="rounded-lg bg-cyan-600 px-5 py-3 text-white">{fa?"جست‌وجو":"Search"}</button>
            <button type="button" onClick={()=>{setSearch("");setSubmitted("");setSourceIp("");setSubmittedSourceIp("");setController("");setRcode("");setQtype("");setMode("");setManaged("");setPage(1);setRefresh(n=>n+1)}} className="rounded-lg border border-white/20 px-5 py-3">{fa?"پاک کردن فیلترها":"Clear filters"}</button>
        </form>
        {confirmClear&&<div role="dialog" aria-modal="true" aria-labelledby="dns-clear-title" className="mt-5 rounded-xl border border-red-500/50 bg-slate-950 p-5">
            <h2 id="dns-clear-title" className="text-lg font-semibold">{fa?"حذف تمام گزارش‌های DNS؟":"Delete all DNS query reports?"}</h2>
            <p className="mt-2 text-sm text-gray-300">{fa?"این کار تمام تاریخچه گزارش‌ها را برای همیشه حذف می‌کند. گزارش‌گیری DNS فعال می‌ماند و درخواست‌های جدید ثبت خواهند شد.":"This permanently deletes all stored DNS query history. DNS reporting stays enabled and new queries will continue to be recorded."}</p>
            <div className="mt-4 flex gap-3">
                <button type="button" disabled={clearing} onClick={()=>void clearReports()} className="rounded-lg bg-red-600 px-4 py-2 text-white disabled:opacity-50">{clearing?(fa?"در حال حذف…":"Deleting…"):(fa?"بله، حذف همه":"Yes, delete all")}</button>
                <button type="button" disabled={clearing} onClick={()=>setConfirmClear(false)} className="rounded-lg border border-white/20 px-4 py-2">{fa?"انصراف":"Cancel"}</button>
            </div>
        </div>}
        {notice&&<p role="status" className="mt-5 text-green-400">{notice}</p>}
        {error&&<p role="alert" className="mt-5 text-red-400">{error}</p>}
        <div className="mt-6 overflow-x-auto rounded-xl border border-white/15">
            <table className="w-full text-sm"><thead className="bg-white/5"><tr>
                {[fa?"زمان":"Time",fa?"دامنه":"Domain",fa?"آدرس IP مبدأ":"Source IP",fa?"کنترلر":"Controller","Type","RCODE",fa?"حالت گزارش‌شده":"Reported mode",fa?"مدیریت‌شده":"Managed",fa?"سیاست":"Policy",fa?"دامنه سیاست":"Policy domain",fa?"مدت":"Latency",fa?"عملیات":"Action"].map(label=><th key={label} className="p-3 text-start">{label}</th>)}
            </tr></thead><tbody>
                {data.queries.map(q=><tr key={q.controllerId+q.eventId} className="border-t border-white/10">
                    <td className="whitespace-nowrap p-3">{new Date(q.observedAt).toLocaleString(fa?"fa-IR":"en-US")}</td>
                    <td className="p-3 font-medium" dir="ltr">{q.domain}</td><td className="whitespace-nowrap p-3" dir="ltr">{q.sourceIp||"—"}</td><td className="p-3">{q.controllerId}</td>
                    <td className="p-3">{q.qtype}</td><td className="p-3">{q.rcode}</td><td className="p-3">{q.resolutionMode}</td>
                    <td className="p-3">{q.managed===undefined?"—":q.managed?(fa?"بله":"Yes"):(fa?"خیر":"No")}</td>
                    <td className="p-3">{q.managedMode||"—"}</td>
                    <td className="p-3" dir="ltr">{q.managedDomain||"—"}</td>
                    <td className="p-3">{q.durationMs} ms</td>
                    <td className="p-3">{canManageDomains && <Link href={`/admin/domain-policies?domain=${encodeURIComponent(q.managed&&q.managedDomain?q.managedDomain:q.domain)}`} className="whitespace-nowrap text-cyan-300 underline">{q.managed?(fa?"مشاهده / ویرایش":"View / Edit"):(fa?"ثبت دامنه":"Register domain")}</Link>}</td>
                </tr>)}
            </tbody></table>
            {!loading&&!error&&data.queries.length===0&&<p className="p-6 text-center text-gray-400">{fa?"درخواستی یافت نشد.":"No queries found."}</p>}
            {loading&&<p role="status" className="p-6 text-center text-gray-400">{fa?"در حال بارگذاری…":"Loading…"}</p>}
        </div>
        <div className="mt-5 flex items-center justify-between gap-4 text-sm"><span>{fa?"مجموع":"Total"}: {loading||error?"—":data.total}</span>
            <div className="flex items-center gap-3"><button disabled={page===1||loading} onClick={()=>setPage(p=>p-1)} className="rounded border px-3 py-2 disabled:opacity-40">{fa?"قبلی":"Previous"}</button>
                <span>{page} / {Math.max(1,Math.ceil(data.total/PAGE_SIZE))}</span>
                <button disabled={loading||page*PAGE_SIZE>=data.total} onClick={()=>setPage(p=>p+1)} className="rounded border px-3 py-2 disabled:opacity-40">{fa?"بعدی":"Next"}</button></div>
        </div>
    {permissions.includes("network_monitor")&&<><div className="mt-4"><Traffic/></div><BandwidthHolds/></>}</main>;
}
