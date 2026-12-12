"use client";
import ConnectionLifecycle from "./ConnectionLifecycle";
import AdminProxyNodes from "./AdminProxyNodes";
import AdminIPReservations from "./AdminIPReservations";
import {useAdminCapabilities} from "./adminCapabilities";
import {Link} from "@/i18n/navigation";
import {useEffect,useMemo,useRef,useState} from "react";
import {useLocale} from "next-intl";
import {apiClient} from "@/lib/api/client";

type RouteIP={agentId:string;publicIp:string;enabled:boolean;lastSeenAt:string|null;domain:string;state:string};
type ForwardingHealth={targetIp:string;protocol:"tcp"|"udp";status:string;latencyMs:number|null;lastCheckedAt:string|null;lastSuccessAt:string|null};
function ForwardingStatus({measurement,locale,online}:{measurement?:ForwardingHealth;locale:string;online:boolean}){
 const status=online&&measurement?.lastCheckedAt&&Date.now()-Date.parse(measurement.lastCheckedAt)<=120000?measurement.status:"unverified";
 const labels:Record<string,[string,string]>={healthy:["Healthy","سالم"],degraded:["Degraded","ناپایدار"],unhealthy:["Unhealthy","ناسالم"],unverified:["Unverified","تأیید نشده"]};
 const colors:Record<string,string>={healthy:"text-green-400",degraded:"text-amber-300",unhealthy:"text-red-400",unverified:"text-gray-400"};
 return <span className="inline-flex flex-col gap-1"><span className={colors[status]||colors.unverified}>{(labels[status]||labels.unverified)[locale==="fa"?1:0]}</span>{status!=="unverified"&&measurement?.latencyMs!=null&&<span className="text-xs text-gray-400" dir="ltr">{measurement.latencyMs.toFixed(1)} ms</span>}</span>;
}
type EdgeAgent={id:string;region:string;status:string;sniCapacity:number;routeCapacity:number;proxyCapacity?:number;registeredAt:string;lastSeenAt:string;online:boolean;fullRouteStatus?:string;forwardingHealth?:ForwardingHealth[]};
type DNSNode={id:string;region:string;addresses:string[];lastSeenAt:string;online:boolean};

type FullRouteStatus="active"|"offline"|"unavailable"|"disabled"|"provisioned"|"unknown";
function fullRouteStatus(agent:EdgeAgent, activeAgents:ReadonlySet<string>):FullRouteStatus{
 if(!agent.online)return "offline";
 if(activeAgents.has(agent.id))return "active";
 if(agent.fullRouteStatus==="disabled"||agent.fullRouteStatus==="unavailable"||agent.fullRouteStatus==="provisioned")return agent.fullRouteStatus;
 return "unknown";
}
const REFRESH_SECONDS=15;
const PENDING_REFRESH_SECONDS=3;

export default function AdminNetworkContent(){
 const permissions=useAdminCapabilities();
 const canManage=permissions.includes("network_manage");
 const canManageDomains=permissions.includes("domain_policies");
 const locale=useLocale();
 const [nodes,setNodes]=useState<DNSNode[]>([]);
 const [agents,setAgents]=useState<EdgeAgent[]>([]);
 const [routeIPs,setRouteIPs]=useState<RouteIP[]>([]);
 const [networkSearch,setNetworkSearch]=useState("");
 const [nodeType,setNodeType]=useState<"all"|"dns"|"edge"|"proxy">("all");
 const [fullRouteFilter,setFullRouteFilter]=useState<"all"|FullRouteStatus>("all");
 const [loading,setLoading]=useState(true);
 const [deleteError,setDeleteError]=useState("");
 const [error,setError]=useState("");
 const [refreshIn,setRefreshIn]=useState(REFRESH_SECONDS);
 const [checkingNodes,setCheckingNodes]=useState(false);
 const [deletingNode,setDeletingNode]=useState<string|null>(null);
 const [deleteTarget,setDeleteTarget]=useState<{id:string;type:"dns"|"edge"|"proxy";region:string}|null>(null);
 const checkingRef=useRef(false);
 const normalizedNetworkSearch=networkSearch.trim().toLowerCase();
 const activeRouteAgents=useMemo(()=>new Set(routeIPs.filter(ip=>ip.enabled&&ip.domain&&ip.state==="active").map(ip=>ip.agentId)),[routeIPs]);
 const unifiedNodes=useMemo(()=>[
  ...nodes.map(node=>({key:"dns:"+node.id,id:node.id,type:"dns" as const,region:node.region,online:node.online,addresses:node.addresses.join(", "),capacity:"—",fullRoute:null as FullRouteStatus|null,lastSeenAt:node.lastSeenAt})),
  ...agents.map(agent=>({key:"edge:"+agent.id,id:agent.id,type:agent.proxyCapacity == null ? "edge" as const : "proxy" as const,region:agent.region,online:agent.online,addresses:"—",capacity:agent.proxyCapacity?.toString() ?? agent.sniCapacity+" / "+agent.routeCapacity,fullRoute:agent.proxyCapacity == null ? fullRouteStatus(agent,activeRouteAgents) : null as FullRouteStatus|null,lastSeenAt:agent.lastSeenAt}))
 ],[nodes,agents,activeRouteAgents]);
 const visibleNodes=useMemo(()=>unifiedNodes.filter(node=>(nodeType==="all"||node.type===nodeType)&&(fullRouteFilter==="all"||node.fullRoute===fullRouteFilter)&&[node.id,node.type,node.type==="dns"?"dns control":"edge agent",node.region,node.addresses,node.capacity,node.online?"online":"offline",node.fullRoute||""].some(value=>value.toLowerCase().includes(normalizedNetworkSearch))),[unifiedNodes,nodeType,fullRouteFilter,normalizedNetworkSearch]);
 const visibleRouteIPs=useMemo(()=>routeIPs.filter(item=>[item.agentId,item.publicIp,item.domain,item.state,item.enabled?"enabled":"disabled"].some(value=>value.toLowerCase().includes(normalizedNetworkSearch))),[routeIPs,normalizedNetworkSearch]);
 const pendingRoutes=routeIPs.some(ip=>ip.enabled&&ip.domain&&ip.state!=="active");
 const pendingRoutesRef=useRef(false);
 pendingRoutesRef.current=pendingRoutes;
 const requestVersion=useRef(0);
 const [proxyVersion,setProxyVersion]=useState(0);
 async function refreshNodes(force=false){
  if(checkingRef.current&&!force)return;
  const version=++requestVersion.current;
  checkingRef.current=true;
  setCheckingNodes(true);
  setError("");
  const [dns,health,inventory]=await Promise.allSettled([
   apiClient.get<{nodes:DNSNode[]}>("/api/v1/admin/network/dns-controls"),
   apiClient.get<{agents:EdgeAgent[]}>("/api/v1/admin/network/agents"),
   apiClient.get<{addresses:RouteIP[]}>("/api/v1/admin/network/route-agent-ips"),
  ]);
  // A deletion supersedes any refresh that started before it committed.
  if(version!==requestVersion.current)return;
  const failed=[];
  if(dns.status==="fulfilled")setNodes(dns.value.data.nodes);
  else failed.push("DNS controllers");
  if(health.status==="fulfilled")setAgents(health.value.data.agents);
  else failed.push("agent health");
  if(inventory.status==="fulfilled")setRouteIPs(inventory.value.data.addresses);
  else {setRouteIPs([]);failed.push("route inventory")}
  if(failed.length)setError("Unable to refresh "+failed.join(", ")+". Check your access and retry.");
  checkingRef.current=false;
  setCheckingNodes(false);
  setLoading(false);
  setRefreshIn(pendingRoutesRef.current?PENDING_REFRESH_SECONDS:REFRESH_SECONDS);
 }
 async function removeNode(){
  if(!deleteTarget||deletingNode)return;
  const target=deleteTarget;
  setDeletingNode(target.type+":"+target.id);setDeleteError("");
  try{
   await apiClient.delete(`/api/v1/admin/network/nodes/${target.type}/${encodeURIComponent(target.id)}`);
   setDeleteTarget(null);
   if(target.type==="dns")setNodes(list=>list.filter(node=>node.id!==target.id));
   else setAgents(list=>list.filter(agent=>agent.id!==target.id));
   if(target.type==="proxy")setProxyVersion(value=>value+1);
   await refreshNodes(true);
  }catch(e){
   const response=(e as {response?:{status?:number;data?:{code?:string;error?:string}}}).response;
   const {code,error}=response?.data??{};
   const fa:Record<string,string>={
    node_online:"نود آنلاین است. ابتدا ارسال ضربان را متوقف کنید و منتظر آفلاین شدن بمانید.",
    node_not_found:"نود یافت نشد. فهرست را تازه کنید.",
    route_assignments:"ابتدا تخصیص‌های مسیریابی این نود را آزاد کنید.",
    active_sessions:"ابتدا اتصال‌های فعال را قطع کنید یا منتظر انقضای آن‌ها بمانید.",
    pending_disconnect:"منتظر پایان یا انقضای فرمان قطع اتصال بمانید.",
    active_allocations:"تخصیص‌های فعال را منتقل کنید یا منتظر انقضای آن‌ها بمانید.",
    active_tickets:"منتظر انقضای مجوزهای تونل پروکسی بمانید.",
    active_reservations:"منتظر تسویه یا انقضای رزروهای پهنای باند بمانید.",
   };
   const fallback=locale==="fa"?"اتصال را بررسی و فهرست را تازه کنید.":"Check your connection, refresh the list and retry.";
   const reason=typeof error==="string"&&error.trim()?error:fallback;
   setDeleteError(response?.status===403
    ?(locale==="fa"?"دسترسی مدیر لازم است.":"Administrator permission required.")
    :locale==="fa"&&code&&Object.hasOwn(fa,code)?fa[code]:reason);
  }finally{setDeletingNode(null)}
 }
 useEffect(()=>{void refreshNodes()},[]);
 useEffect(()=>{
  const timer=window.setInterval(()=>{
   if(document.visibilityState!=="visible"||checkingRef.current)return;
   setRefreshIn(seconds=>{
    if(seconds<=1){void refreshNodes();return pendingRoutesRef.current?PENDING_REFRESH_SECONDS:REFRESH_SECONDS}
    return Math.min(seconds-1,pendingRoutesRef.current?PENDING_REFRESH_SECONDS:REFRESH_SECONDS);
   });
  },1000);
  return ()=>window.clearInterval(timer);
 },[]);
 useEffect(()=>{if(pendingRoutes)setRefreshIn(seconds=>Math.min(seconds,PENDING_REFRESH_SECONDS))},[pendingRoutes]);

 return <main className="mx-auto max-w-5xl px-6 py-12">
  <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-bold">Network operations</h1><div className="flex items-center gap-3"><span role="status" className="text-sm text-gray-400">{checkingNodes?"Checking DNS controllers…":`Auto-refresh in ${refreshIn}s`}</span><button onClick={()=>{setRefreshIn(REFRESH_SECONDS);void refreshNodes()}} disabled={loading||checkingNodes} className="rounded-lg border px-4 py-2 disabled:opacity-50">Refresh now</button></div></div>
  <p className="mt-3 text-gray-400">DNS controller registration and heartbeat status from the backend registry.</p>
  {canManageDomains && <Link href="/admin/network/content-protection" className="text-cyan-300 underline">{locale==="fa"?"محافظت از محتوا":"Content Protection"}</Link>}
  <p className="mt-3"><Link href="/admin/network/online-users" className="text-cyan-300 underline">{locale==="fa"?"کاربران آنلاین شبکه":"Online network sessions"}</Link></p>
  {error&&<p role="alert" className="mt-4 text-red-400">{error}</p>}
  {canManage&&<ConnectionLifecycle />}
  {permissions.includes("network_monitor")&&<AdminIPReservations canRelease={canManage} />}
  {permissions.includes("network_monitor")&&<AdminProxyNodes key={proxyVersion} canManage={canManage} />}
  <section className="mt-8 rounded-xl border border-white/15 p-5">
   <h2 className="font-semibold">{locale==="fa"?"وضعیت کنترلرهای DNS و عامل‌های شبکه":"DNS controllers and Edge Agents"}</h2>
   <p className="mt-2 text-sm text-gray-400">{locale==="fa"?"نمای یکپارچه وضعیت و آخرین فعالیت ثبت‌شده در بک‌اند":"Unified Backend-reported status and last activity"}</p>
   <div className="mt-4 flex flex-wrap gap-3 text-sm"><span>{locale==="fa"?"آنلاین":"Online"}: {unifiedNodes.filter(n=>n.online).length}</span><span>{locale==="fa"?"آفلاین":"Offline/stale"}: {unifiedNodes.filter(n=>!n.online).length}</span><span>{locale==="fa"?"مجموع":"Total"}: {unifiedNodes.length}</span></div>
   <div className="mt-5 flex flex-wrap items-end gap-4">
    <label className="block min-w-0 flex-1 text-sm">{locale==="fa"?"جست‌وجوی شبکه":"Search network"}<input type="search" value={networkSearch} onChange={e=>setNetworkSearch(e.target.value)} placeholder={locale==="fa"?"شناسه، نوع، منطقه، IP یا وضعیت":"ID, type, region, IP or status"} className="mt-2 block w-full rounded-lg border border-white/20 bg-transparent p-3" /></label>
    <label className="block text-sm">{locale==="fa"?"نوع":"Type"}<select value={nodeType} onChange={e=>setNodeType(e.target.value as "all"|"dns"|"edge"|"proxy")} className="mt-2 block w-full rounded-lg border border-white/20 bg-slate-950 p-3"><option value="all">{locale==="fa"?"همه":"All types"}</option><option value="dns">DNS Control</option><option value="edge">Edge Agent</option><option value="proxy">Proxy</option></select></label>
    <label className="block text-sm">{locale==="fa"?"وضعیت Full Route":"Full Route status"}<select value={fullRouteFilter} onChange={e=>setFullRouteFilter(e.target.value as "all"|FullRouteStatus)} className="mt-2 block w-full rounded-lg border border-white/20 bg-slate-950 p-3"><option value="all">{locale==="fa"?"همه":"All"}</option><option value="active">{locale==="fa"?"مسیر فعال":"Active route"}</option><option value="provisioned">{locale==="fa"?"آماده تخصیص":"Ready for allocation"}</option><option value="disabled">{locale==="fa"?"غیرفعال":"Disabled"}</option><option value="offline">{locale==="fa"?"آفلاین":"Offline"}</option><option value="unavailable">{locale==="fa"?"بدون آی‌پی مسیر":"Unavailable"}</option><option value="unknown">{locale==="fa"?"نامشخص":"Unknown"}</option></select></label>
   </div>
   {loading?<p className="mt-5">{locale==="fa"?"در حال بارگذاری…":"Loading network nodes…"}</p>:<div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm" dir={locale==="fa"?"rtl":"ltr"}><thead><tr><th scope="col" className="p-2">{locale==="fa"?"شناسه":"Node"}</th><th scope="col" className="p-2">{locale==="fa"?"نوع":"Type"}</th><th scope="col" className="p-2">{locale==="fa"?"منطقه":"Region"}</th><th scope="col" className="p-2">{locale==="fa"?"وضعیت":"Health"}</th><th scope="col" className="p-2">{locale==="fa"?"آدرس‌های DNS":"DNS addresses"}</th><th scope="col" className="p-2">{locale==="fa"?"وضعیت Full Route":"Full Route status"}</th><th scope="col" className="p-2">{locale==="fa"?"ظرفیت":"Capacity"}</th><th scope="col" className="p-2">{locale==="fa"?"آخرین فعالیت":"Last activity"}</th>{canManage&&<th scope="col" className="p-2">{locale==="fa"?"عملیات":"Actions"}</th>}</tr></thead><tbody>{visibleNodes.map(node=><tr key={node.key} className="border-t border-white/10"><td className="p-2 font-medium">{node.id}</td><td className="p-2">{node.type==="dns"?"DNS Control":node.type==="proxy"?"Proxy":"Edge Agent"}</td><td className="p-2">{node.region||"—"}</td><td className={node.online?"p-2 text-green-400":"p-2 text-amber-300"}>{node.online?(locale==="fa"?"آنلاین":"Online"):(locale==="fa"?"آفلاین / قدیمی":"Offline / stale")}</td><td className="p-2">{node.addresses||"—"}</td><td className={node.fullRoute==="active"||node.fullRoute==="provisioned"?"p-2 text-green-400":node.fullRoute==="offline"?"p-2 text-red-400":"p-2 text-amber-300"}>{node.fullRoute===null?"—":node.fullRoute==="active"?(locale==="fa"?"مسیر فعال":"Active route"):node.fullRoute==="provisioned"?(locale==="fa"?"آماده تخصیص":"Ready for allocation"):node.fullRoute==="offline"?(locale==="fa"?"آفلاین":"Offline"):node.fullRoute==="disabled"?(locale==="fa"?"غیرفعال":"Disabled"):node.fullRoute==="unknown"?(locale==="fa"?"نامشخص (نیازمند به‌روزرسانی بک‌اند)":"Unknown (update backend)"):(locale==="fa"?"ناموجود":"Unavailable")}</td><td className="p-2">{node.capacity}</td><td className="p-2">{node.lastSeenAt?new Date(node.lastSeenAt).toLocaleString(locale):"—"}</td>{canManage&&<td className="p-2"><button type="button" disabled={node.online||!!deletingNode} onClick={()=>{setDeleteError("");setDeleteTarget({id:node.id,type:node.type,region:node.region})}} className="rounded border border-red-400/50 px-3 py-1 text-red-300 disabled:cursor-not-allowed disabled:opacity-30" title={node.online?(locale==="fa"?"نود آنلاین قابل حذف نیست":"Online nodes cannot be removed"):undefined}>{locale==="fa"?"حذف":"Remove"}</button></td>}</tr>)}</tbody></table>{visibleNodes.length===0&&<p className="mt-4 text-sm text-gray-400">{locale==="fa"?"موردی مطابق فیلترها یافت نشد.":"No network nodes match your filters."}</p>}</div>}
  </section>
  {deleteTarget&&<div role="dialog" aria-modal="true" aria-labelledby="delete-node-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"><div className="w-full max-w-md rounded-xl border border-white/20 bg-slate-950 p-6"><h2 id="delete-node-title" className="text-lg font-semibold">{locale==="fa"?"تأیید حذف نود":"Confirm node removal"}</h2><p className="mt-3 text-sm text-gray-300">{deleteTarget.id} · {deleteTarget.type==="dns"?"DNS Control":deleteTarget.type==="proxy"?"Proxy Node":"Edge Agent"} · {deleteTarget.region||"—"}</p><p className="mt-3 text-sm text-amber-200">{locale==="fa"?"حذف فقط برای نود آفلاین و بدون تخصیص مسیریابی مجاز است. آدرس‌های مسیریابی بدون تخصیص نیز حذف می‌شوند.":"Only offline nodes without route assignments can be removed. Unassigned route IPs are also removed."}</p>{deleteError&&<p role="alert" className="mt-3 text-sm text-red-400">{deleteError}</p>}<div className="mt-6 flex justify-end gap-3"><button type="button" disabled={!!deletingNode} onClick={()=>setDeleteTarget(null)} className="rounded-lg border px-4 py-2">{locale==="fa"?"انصراف":"Cancel"}</button><button type="button" disabled={!!deletingNode} onClick={()=>void removeNode()} className="rounded-lg bg-red-700 px-4 py-2 text-white disabled:opacity-50">{deletingNode?(locale==="fa"?"در حال حذف…":"Removing…"):(locale==="fa"?"حذف نود":"Remove node")}</button></div></div></div>}
  <div className="mt-5 flex flex-wrap gap-5"><Link href="/admin/network/dns-queries" className="text-cyan-300 underline">{locale==="fa"?"پایش درخواست‌های DNS":"Monitor DNS queries"}</Link>{canManageDomains&&<Link href="/admin/domain-policies" className="text-cyan-300 underline">{locale==="fa"?"مدیریت سیاست‌های تفکیک دامنه":"Manage domain resolution policies"}</Link>}</div>
  <section className="mt-8 rounded-xl border border-white/15 p-5">
   <h2 className="font-semibold">Edge agent public IP inventory</h2>
   <p className="mt-2 text-sm text-gray-400">Backend-registered routing IPs and their current assignments. Addresses marked free can accept a waiting Full Route domain after allocation is enabled.</p>
   <p className="mt-2 text-sm text-gray-400">{locale==="fa"?"سلامت TCP و UDP مستقل از تخصیص مسیر است؛ نتیجه بدون آزمون معتبر، تأیید نشده نمایش داده می‌شود.":"TCP and UDP health are independent of route allocation. Missing or expired probe results are unverified."}</p>
   <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Agent</th><th className="p-2">Public IP</th><th className="p-2">Domain</th><th className="p-2">Status</th><th className="p-2">TCP</th><th className="p-2">UDP</th></tr></thead>
   <tbody>{visibleRouteIPs.map(item=><tr key={item.agentId+item.publicIp} className="border-t border-white/10"><td className="p-2">{item.agentId}</td><td className="p-2">{item.publicIp}</td><td className="p-2">{item.domain||"Free"}</td><td className="p-2">{!item.enabled?"Disabled":item.state||"Available"}</td>{(["tcp","udp"] as const).map(protocol=>{const agent=agents.find(a=>a.id===item.agentId);return <td key={protocol} className="p-2"><ForwardingStatus locale={locale} online={!!agent?.online&&item.enabled&&!error} measurement={agent?.forwardingHealth?.find(m=>m.targetIp===item.publicIp&&m.protocol===protocol)}/></td>})}</tr>)}</tbody></table></div>
   {visibleRouteIPs.length===0&&<p className="mt-3 text-sm text-gray-400">{networkSearch?"No matching edge routing IPs.":"No edge routing IPs registered yet."}</p>}
  </section>
  <Link href="/admin" locale={locale} className="mt-8 inline-block text-cyan-300">Back to admin overview</Link>
 </main>;
}
