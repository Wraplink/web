"use client";
import {Link} from "@/i18n/navigation";
import {useEffect,useState} from "react";
import {useLocale} from "next-intl";
import {useSearchParams} from "next/navigation";
import type {ConnectionMode as DNSConnectionMode} from "@/lib/api/connection";
type ConnectionMode = DNSConnectionMode | "proxy";
import {apiClient} from "@/lib/api/client";
import ProxyBlockedNetworks from "./ProxyBlockedNetworks";

type DomainPolicy={domain:string;mode:"normal"|"hijack"|"route"|"specific_ip"|"block";specific_ip?:string;route?:{destination_ip?:string;protocol:"tcp"|"udp"|"tcp_udp";destination_port_start?:number;destination_port_end?:number};connection_modes?:ConnectionMode[]};
const connectionModeOptions: {value: ConnectionMode; en: string; fa: string}[] = [
 {value: "gaming", en: "Gaming", fa: "گیمینگ"},
 {value: "developer", en: "Programmer", fa: "برنامه‌نویس"},
 {value: "proxy", en: "Proxy", fa: "پروکسی"},
];
type ConnectionModeFilter = ConnectionMode | "all" | "";
type RouteIP={agentId:string;publicIp:string;enabled:boolean;lastSeenAt:string|null;domain:string;state:string};

function configuredConnectionModes(policy: DomainPolicy) {
 const savedModes = policy.connection_modes ?? [];
 return savedModes;
}

export default function AdminDomainPoliciesContent(){
 const locale=useLocale();
 const isPersian = locale === "fa";
 const connectionModesLabel = isPersian ? "حالت‌های اتصال" : "Connection modes";
 const allConnectionModesLabel = isPersian ? "همهٔ حالت‌ها" : "All connection modes";
 const searchParams=useSearchParams();
 const suggestedDomain=searchParams.get("domain")?.trim().toLowerCase()??"";
 const [routeIPs,setRouteIPs]=useState<RouteIP[]>([]);
 const [domains,setDomains]=useState<DomainPolicy[]>([]);
 const [revision,setRevision]=useState(0);
 const [search,setSearch]=useState("");
 const [modeFilter,setModeFilter]=useState<DomainPolicy["mode"]|"">("");
 const [connectionModeFilter, setConnectionModeFilter] = useState<ConnectionModeFilter>("");
 const [policyRefresh, setPolicyRefresh] = useState(0);
 const [page,setPage]=useState(1);
 const [pageSize,setPageSize]=useState(25);
 const [total,setTotal]=useState(0);
 const [policiesLoading,setPoliciesLoading]=useState(false);
 const [domain,setDomain]=useState(suggestedDomain);
 const [mode,setMode]=useState<DomainPolicy["mode"]>("normal");
 const [ip,setIp]=useState("");
 const [connectionModes, setConnectionModes] = useState<ConnectionMode[]>([]);
 const [editedPolicy, setEditedPolicy] = useState<DomainPolicy>();
 const [protocol,setProtocol]=useState<"tcp"|"udp"|"tcp_udp">("tcp");
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const [deleteTarget,setDeleteTarget]=useState<string|null>(null);
 const [deleting,setDeleting]=useState(false);
 function loadRouteIPs() {
  return apiClient.get<{addresses: RouteIP[]}>("/api/v1/admin/network/route-agent-ips")
   .then(({data}) => setRouteIPs(data.addresses))
   .catch(() => setError("Unable to load route agent IP inventory"));
 }
 useEffect(()=>{void loadRouteIPs()},[]);
 useEffect(() => {
  const request = new AbortController();
  async function loadPolicies() {
   setPoliciesLoading(true);
   try {
    const {data} = await apiClient.get<{revision: number; domains: DomainPolicy[]; total?: number}>(
     "/api/v1/admin/network/domains",
     {signal: request.signal, params: {search, mode: modeFilter, connectionMode: connectionModeFilter, page, pageSize}},
    );
    if (request.signal.aborted) return;
    const total = data.total ?? data.domains.length;
    const lastPage = Math.max(1, Math.ceil(total / pageSize));
    if (page > lastPage) {
     setPage(lastPage);
     return;
    }
    setDomains(data.domains);
    setRevision(data.revision);
    setTotal(total);
   } catch {
    if (!request.signal.aborted) setError("Unable to load domain policies");
   } finally {
    if (!request.signal.aborted) setPoliciesLoading(false);
   }
  }
  void loadPolicies();
  return () => request.abort();
 }, [search, page, pageSize, modeFilter, connectionModeFilter, policyRefresh]);

 function describeConnectionModes(policy: DomainPolicy) {
  const savedModes = configuredConnectionModes(policy);
  if (!savedModes.length) return allConnectionModesLabel;
  return connectionModeOptions.filter(({value}) => savedModes.includes(value))
   .map(({en, fa}) => isPersian ? fa : en).join(isPersian ? "، " : ", ");
 }

 const wildcard = domain.includes("*");
 const normalizedDomain = domain.trim().toLowerCase();
 const labels = normalizedDomain.split(".");
 const validDomain = normalizedDomain.length <= 253 && labels.some(label => label !== "*") && labels.every(label => label === "*" || /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
 const unsupportedWildcard = wildcard && (mode === "route" || mode === "hijack");
 const wildcardHelp = isPersian ? "ستاره (*) جایگزین یک یا چند بخش کامل دامنه می‌شود. مثال: *.stun.playstation.net یا stun.*.playstation.net" : "Use * for one or more complete DNS labels, e.g. *.stun.playstation.net or stun.*.playstation.net.";
 const wildcardModeError = isPersian ? "الگوی دامنه فقط برای DNS عادی، مسدودسازی و IP مشخص مجاز است." : "Wildcard patterns support Normal DNS, Block and Specific IP only.";
 async function save(){if(!validDomain || unsupportedWildcard)return;setSaving(true);setError("");setMessage("");try{
 const policy:DomainPolicy={domain:domain.trim().toLowerCase(),mode,connection_modes:connectionModes};
 if(mode==="specific_ip")policy.specific_ip=ip.trim();
 if (mode === "route") {
  const previousRoute = editedPolicy?.domain === policy.domain ? editedPolicy.route : undefined;
  policy.route = {
   protocol,
   destination_ip: ip.trim() || undefined,
   destination_port_start: previousRoute?.destination_port_start,
   destination_port_end: previousRoute?.destination_port_end,
  };
 }
 await apiClient.put("/api/v1/admin/network/domains",policy);
 setDomain("");setIp("");setConnectionModes([]);setEditedPolicy(undefined);setMessage(mode==="route"?"Full Route policy saved. An agent public IP must be allocated and forwarding acknowledged before DNS can activate this domain.":"Policy saved. DNS Control will apply it after synchronization.");setPolicyRefresh(current => current + 1);await loadRouteIPs();
 }catch(e){setError((e as {response?:{data?:{error?:string}}}).response?.data?.error||"Unable to save policy")}finally{setSaving(false)}}
 async function remove(name:string){setDeleting(true);setError("");try{await apiClient.delete("/api/v1/admin/network/domains/"+encodeURIComponent(name));setPolicyRefresh(current => current + 1);await loadRouteIPs();setDeleteTarget(null)}catch{setError("Unable to delete policy")}finally{setDeleting(false)}}
 function edit(policy: DomainPolicy) {
  setEditedPolicy(policy);
  setConnectionModes(configuredConnectionModes(policy));
  setDomain(policy.domain);
  setMode(policy.mode);
  setIp((policy.mode === "specific_ip" ? policy.specific_ip : policy.route?.destination_ip) ?? "");
  setProtocol(policy.route?.protocol ?? "tcp");
 }

 return <main className="mx-auto max-w-5xl px-6 py-12">
  <h1 className="text-3xl font-bold">{locale==="fa"?"سیاست‌های تفکیک دامنه":"Domain resolution policies"}</h1>
  <Link href="/admin/network/content-protection" className="text-cyan-300 underline">{locale==="fa"?"محافظت از محتوا":"Content Protection"}</Link>
  <ProxyBlockedNetworks/>
  {error&&<p role="alert" className="mt-4 text-red-400">{error}</p>}
  <section className="mt-8 rounded-xl border border-white/15 p-5">
  <h2 className="text-xl font-semibold">Domain resolution policies</h2>
  <p className="mt-2 text-sm text-gray-400">Revision {revision}</p>
  <form onSubmit={e=>{e.preventDefault();void save()}} className="mt-4 grid gap-3 md:grid-cols-2">
   <label className="text-sm">Domain<input required value={domain} onChange={e=>setDomain(e.target.value)} placeholder="example.com / *.example.com" dir="ltr" aria-describedby="domain-pattern-help" aria-invalid={domain.length>0&&!validDomain} className="mt-1 w-full rounded-lg border bg-transparent p-2"/><span id="domain-pattern-help" className="mt-1 block text-xs text-gray-400">{wildcardHelp}</span>{domain.length>0&&!validDomain&&<span role="alert" className="mt-1 block text-xs text-red-400">{isPersian?"نام یا الگوی دامنه نامعتبر است.":"Invalid domain or wildcard pattern."}</span>}</label>
   <label className="text-sm">Resolution mode<select value={mode} onChange={e=>setMode(e.target.value as DomainPolicy["mode"])} className="mt-1 w-full rounded-lg border bg-gray-900 p-2"><option value="normal">Normal DNS</option><option value="hijack" disabled={wildcard}>SNI hijack</option><option value="route" disabled={wildcard}>Full route</option><option value="specific_ip">Specific IP</option><option value="block">Block (DNS REFUSED)</option></select></label>
   <fieldset className="md:col-span-2 rounded-lg border border-white/15 p-3">
    <legend className="px-1 text-sm">{connectionModesLabel}</legend>
    <p className="mb-2 text-sm text-gray-400">
     {locale === "fa" ? "اگر گزینه‌ای انتخاب نشود، قانون در همهٔ حالت‌ها اعمال می‌شود." : "Leave all options clear to apply this rule in every mode."}
    </p>
    <div className="flex flex-wrap gap-4">
     {connectionModeOptions.map(({value, en, fa}) => (
      <label key={value} className="flex items-center gap-2 text-sm">
       <input
        type="checkbox"
        checked={connectionModes.includes(value)}
        onChange={event => {
         const checked = event.currentTarget.checked;
         setConnectionModes(current => checked
          ? [...current, value]
          : current.filter(selected => selected !== value));
        }}
       />
       {locale === "fa" ? fa : en}
      </label>
     ))}
    </div>
   </fieldset>
   {(mode==="specific_ip"||mode==="route")&&<label className="text-sm"> {mode==="route"?"Destination IPv4 or IPv6 (optional override)":"DNS response IP"}<input required={mode==="specific_ip"} value={ip} onChange={e=>setIp(e.target.value)} placeholder="192.0.2.10" className="mt-1 w-full rounded-lg border bg-transparent p-2"/></label>}
   {mode==="route"&&<label className="text-sm">Protocol<select value={protocol} onChange={e=>setProtocol(e.target.value as "tcp"|"udp"|"tcp_udp")} className="mt-1 w-full rounded-lg border bg-gray-900 p-2"><option value="tcp">TCP</option><option value="udp">UDP</option><option value="tcp_udp">TCP/UDP</option></select></label>}
   {mode==="route"&&<div className="md:col-span-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
   Full Route uses public DNS to discover the destination when no override is provided. It requires a dedicated IPv4 or IPv6 address from a connected edge agent in the same family as the destination. DNS publishes the assigned address after the agent confirms forwarding.
  </div>}
   <div className="md:col-span-2">{unsupportedWildcard&&<p role="alert" className="mb-2 text-sm text-amber-300">{wildcardModeError}</p>}<button disabled={saving||!validDomain||unsupportedWildcard} className="rounded-lg bg-cyan-600 px-5 py-2 text-white disabled:opacity-50">{saving?"Saving…":"Save domain policy"}</button></div>
  </form>
  {message&&<p role="status" className="mt-3 text-green-400">{message}</p>}
  <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
   <label className="text-sm">Search domains<input type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder="Search by domain" className="mt-1 block rounded-lg border bg-transparent p-2"/></label>
   <label className="text-sm">Resolution mode filter<select aria-label="Filter by resolution mode" value={modeFilter} onChange={e=>{setModeFilter(e.target.value as DomainPolicy["mode"]|"");setPage(1)}} className="mt-1 block rounded-lg border bg-gray-900 p-2"><option value="">All modes</option><option value="normal">Normal DNS</option><option value="hijack">SNI hijack</option><option value="route">Full route</option><option value="specific_ip">Specific IP</option><option value="block">Block</option></select></label>
   <label className="text-sm">
    {isPersian ? "فیلتر حالت‌های اتصال" : "Connection mode filter"}
    <select value={connectionModeFilter} onChange={event => {
     setConnectionModeFilter(event.target.value as ConnectionModeFilter);
     setPage(1);
    }} className="mt-1 block rounded-lg border bg-gray-900 p-2">
     <option value="">{isPersian ? "بدون فیلتر" : "Any scope"}</option>
     <option value="all">{allConnectionModesLabel}</option>
     {connectionModeOptions.map(({value, en, fa}) => (
      <option key={value} value={value}>{isPersian ? fa : en}</option>
     ))}
    </select>
   </label>
   <label className="text-sm">Per page<select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1)}} className="mt-1 block rounded-lg border bg-gray-900 p-2">{[10,25,50,100].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
  </div>
  {policiesLoading&&<p role="status" className="mt-3 text-sm text-gray-400">Loading policies…</p>}
  {!policiesLoading&&domains.length===0&&<p className="mt-3 text-sm text-gray-400">No matching domains found.</p>}
  <div className="mt-5 space-y-2">{domains.map(p=><div key={p.domain} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 p-3"><div><strong dir="ltr" className="break-all">{p.domain}</strong>{p.domain.includes("*")&&<span className="mx-2 rounded border border-white/20 px-2 py-0.5 text-xs text-gray-300">{isPersian?"الگوی دامنه":"Wildcard"}</span>}<p className="text-sm text-gray-400">{p.mode}{p.specific_ip?" · "+p.specific_ip:""}{p.route?" · "+(p.route.destination_ip||"Automatic DNS")+" / "+p.route.protocol:""}</p><p className="text-sm text-gray-400">{connectionModesLabel}: {describeConnectionModes(p)}</p>{p.mode==="route"&&(()=>{const assigned=routeIPs.find(i=>i.domain===p.domain);return <p className={assigned?.state==="active"&&assigned.enabled?"text-sm text-green-400":"text-sm text-amber-300"}>Allocated IP: {assigned?.publicIp||"Not assigned"} · Routing: {assigned?(assigned.enabled?assigned.state||"Pending":"Disabled"):"Waiting for an available agent IP"}{assigned?" · Agent: "+assigned.agentId:""}</p>})()}</div><div className="flex gap-2"><button type="button" onClick={()=>edit(p)} className="rounded border px-3 py-1">Edit</button><button type="button" onClick={()=>setDeleteTarget(p.domain)} className="rounded border border-red-400/40 px-3 py-1 text-red-300">Delete</button></div></div>)}</div>
  <nav aria-label="Domain policy pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
   <span>{total===0?"0 results":`${(page-1)*pageSize+1}–${Math.min(page*pageSize,total)} of ${total}`}</span>
   <div className="flex items-center gap-3"><button type="button" disabled={page<=1||policiesLoading} onClick={()=>setPage(p=>Math.max(1,p-1))} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button><span>Page {page} of {Math.max(1,Math.ceil(total/pageSize))}</span><button type="button" disabled={page>=Math.ceil(total/pageSize)||policiesLoading} onClick={()=>setPage(p=>p+1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button></div>
  </nav>
  </section>
  {deleteTarget&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onMouseDown={e=>{if(e.target===e.currentTarget&&!deleting)setDeleteTarget(null)}}>
   <div role="alertdialog" aria-modal="true" aria-labelledby="delete-domain-title" aria-describedby="delete-domain-description" className="w-full max-w-md rounded-2xl border border-white/15 bg-gray-950 p-6 text-white shadow-2xl" onKeyDown={e=>{if(e.key==="Escape"&&!deleting)setDeleteTarget(null)}}>
    <h2 id="delete-domain-title" className="text-xl font-semibold">Delete domain policy?</h2>
    <p id="delete-domain-description" className="mt-3 text-sm text-gray-300">This will remove the resolution policy for <strong className="break-all text-white">{deleteTarget}</strong>. DNS Control will apply the change after synchronization.</p>
    <div className="mt-6 flex justify-end gap-3">
     <button type="button" autoFocus disabled={deleting} onClick={()=>setDeleteTarget(null)} className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50">Cancel</button>
     <button type="button" disabled={deleting} onClick={()=>void remove(deleteTarget)} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50">{deleting?"Deleting…":"Delete policy"}</button>
    </div>
   </div>
  </div>}
  <Link href="/admin" className="mt-8 inline-block text-cyan-300">{locale==="fa"?"بازگشت به مدیریت":"Back to admin overview"}</Link>
 </main>;
}
