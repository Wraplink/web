"use client";
import {useAdminCapabilities} from "./adminCapabilities";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import type { ConnectionMode as DNSConnectionMode } from "@/lib/api/connection";
type ConnectionMode = DNSConnectionMode | "proxy";
import { apiClient } from "@/lib/api/client";
import ProxyBlockedNetworks from "./ProxyBlockedNetworks";

type DomainPolicy = {
  domain: string;
  mode: "normal" | "hijack" | "route" | "specific_ip" | "block";
  specific_ip?: string;
  route?: {
    destination_ip?: string;
    protocol: "tcp" | "udp" | "tcp_udp";
    destination_port_start?: number;
    destination_port_end?: number;
  };
  connection_modes?: ConnectionMode[];
};
const connectionModeOptions: {
  value: ConnectionMode;
  en: string;
  fa: string;
}[] = [
  { value: "gaming", en: "Gaming", fa: "گیمینگ" },
  { value: "developer", en: "Programmer", fa: "برنامه‌نویس" },
  { value: "proxy", en: "Proxy", fa: "پروکسی" },
];
type ConnectionModeFilter = ConnectionMode | "all" | "";
type RouteIP = {
  agentId: string;
  publicIp: string;
  enabled: boolean;
  lastSeenAt: string | null;
  domain: string;
  state: string;
};

function configuredConnectionModes(policy: DomainPolicy) {
  const savedModes = policy.connection_modes ?? [];
  return savedModes;
}

export default function AdminDomainPoliciesContent() {
 const caps=useAdminCapabilities();
  const t = useTranslations("Network");
  const [protocolFilter, setProtocolFilter] = useState("");
  const locale = useLocale();
  const isPersian = locale === "fa";
  const connectionModesLabel = isPersian
    ? "حالت‌های اتصال"
    : "Connection modes";
  const allConnectionModesLabel = isPersian
    ? "همهٔ حالت‌ها"
    : "All connection modes";
  const searchParams = useSearchParams();
  const suggestedDomain =
    searchParams.get("domain")?.trim().toLowerCase() ?? "";
  const [routeIPs, setRouteIPs] = useState<RouteIP[]>([]);
  const [domains, setDomains] = useState<DomainPolicy[]>([]);
  const [strategy, setStrategy] = useState<"selective" | "hijack_all">();
  const [savingStrategy, setSavingStrategy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<DomainPolicy["mode"] | "">("");
  const [connectionModeFilter, setConnectionModeFilter] =
    useState<ConnectionModeFilter>("");
  const [policyRefresh, setPolicyRefresh] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [listFailed, setListFailed] = useState(false);
  const [policiesLoading, setPoliciesLoading] = useState(true);
  const [domain, setDomain] = useState(suggestedDomain);
  const [mode, setMode] = useState<DomainPolicy["mode"]>("normal");
  const [ip, setIp] = useState("");
  const [connectionModes, setConnectionModes] = useState<ConnectionMode[]>([]);
  const [editedPolicy, setEditedPolicy] = useState<DomainPolicy>();
  const [protocol, setProtocol] = useState<"tcp" | "udp" | "tcp_udp">("tcp");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const loadRouteIPs = useCallback(
    (signal?: AbortSignal) => {
      return apiClient
        .get<{ addresses: RouteIP[] }>(
          "/api/v1/admin/network/route-agent-ips",
          {
            signal,
          },
        )
        .then(({ data }) => setRouteIPs(data.addresses))
        .catch(() => {
          if (!signal?.aborted) setError(t("stale"));
        });
    },
    [t],
  );
  useEffect(() => {
    const c = new AbortController();
    void loadRouteIPs(c.signal);
    return () => c.abort();
  }, [loadRouteIPs]);
  useEffect(() => {
    const request = new AbortController();
    async function loadPolicies() {
      setPoliciesLoading(true);
      try {
        const { data } = await apiClient.get<{
          gaming_dns_strategy?: "selective" | "hijack_all";
          revision: number;
          domains: DomainPolicy[];
          total?: number;
        }>("/api/v1/admin/network/domains", {
          signal: request.signal,
          params: {
            search,
            protocol: protocolFilter || undefined,
            mode: modeFilter,
            connectionMode: connectionModeFilter,
            page,
            pageSize,
          },
        });
        if (request.signal.aborted) return;
        const total = data.total ?? data.domains.length;
        const lastPage = Math.max(1, Math.ceil(total / pageSize));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setListFailed(false);
        setDomains(data.domains);
        setRevision(data.revision);
        setStrategy(data.gaming_dns_strategy);
        setTotal(total);
      } catch {
        if (!request.signal.aborted) setListFailed(true);
      } finally {
        if (!request.signal.aborted) setPoliciesLoading(false);
      }
    }
    void loadPolicies();
    return () => request.abort();
  }, [
    t,
    protocolFilter,
    search,
    page,
    pageSize,
    modeFilter,
    connectionModeFilter,
    policyRefresh,
  ]);

  function describeConnectionModes(policy: DomainPolicy) {
    const savedModes = configuredConnectionModes(policy);
    if (!savedModes.length) return allConnectionModesLabel;
    return connectionModeOptions
      .filter(({ value }) => savedModes.includes(value))
      .map(({ en, fa }) => (isPersian ? fa : en))
      .join(isPersian ? "، " : ", ");
  }

  const wildcard = domain.includes("*");
  const normalizedDomain = domain.trim().toLowerCase();
  const labels = normalizedDomain.split(".");
  const validDomain =
    normalizedDomain.length <= 253 &&
    labels.some((label) => label !== "*") &&
    labels.every(
      (label) =>
        label === "*" || /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label),
    );
  const unsupportedWildcard =
    wildcard && (mode === "route" || mode === "hijack");
  const wildcardHelp = isPersian
    ? "ستاره (*) جایگزین یک یا چند بخش کامل دامنه می‌شود. مثال: *.stun.playstation.net یا stun.*.playstation.net"
    : "Use * for one or more complete DNS labels, e.g. *.stun.playstation.net or stun.*.playstation.net.";
  const wildcardModeError = isPersian
    ? "الگوی دامنه فقط برای DNS عادی، مسدودسازی و IP مشخص مجاز است."
    : "Wildcard patterns support Normal DNS, Block and Specific IP only.";
  async function save() {
    if (!validDomain || unsupportedWildcard) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const policy: DomainPolicy = {
        domain: domain.trim().toLowerCase(),
        mode,
        connection_modes: connectionModes,
      };
      if (mode === "specific_ip") policy.specific_ip = ip.trim();
      if (mode === "route") {
        const previousRoute =
          editedPolicy?.domain === policy.domain
            ? editedPolicy.route
            : undefined;
        policy.route = {
          protocol,
          destination_ip: ip.trim() || undefined,
          destination_port_start: previousRoute?.destination_port_start,
          destination_port_end: previousRoute?.destination_port_end,
        };
      }
      await apiClient.put("/api/v1/admin/network/domains", policy);
      setDomain("");
      setIp("");
      setConnectionModes([]);
      setEditedPolicy(undefined);
      setMessage(mode === "route" ? t("routeSaved") : t("saved"));
      setPolicyRefresh((current) => current + 1);
      await loadRouteIPs();
    } catch (e) {
      setError(
        (e as { response?: { data?: { error?: string } } }).response?.data
          ?.error || t("saveError"),
      );
    } finally {
      setSaving(false);
    }
  }
  async function remove(name: string) {
    setDeleting(true);
    setError("");
    try {
      await apiClient.delete(
        "/api/v1/admin/network/domains/" + encodeURIComponent(name),
      );
      setPolicyRefresh((current) => current + 1);
      await loadRouteIPs();
      setDeleteTarget(null);
    } catch {
      setError(t("deleteError"));
    } finally {
      setDeleting(false);
    }
  }
  function edit(policy: DomainPolicy) {
    document.getElementById("policy-domain")?.focus();
    setEditedPolicy(policy);
    setConnectionModes(configuredConnectionModes(policy));
    setDomain(policy.domain);
    setMode(policy.mode);
    setIp(
      (policy.mode === "specific_ip"
        ? policy.specific_ip
        : policy.route?.destination_ip) ?? "",
    );
    setProtocol(policy.route?.protocol ?? "tcp");
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold">
        {locale === "fa"
          ? "سیاست‌های تفکیک دامنه"
          : "Domain resolution policies"}
      </h1>
      {caps.includes("protection_view")&&<Link
        href="/admin/network/content-protection"
        className="text-cyan-300 underline"
      >
        {locale === "fa" ? "محافظت از محتوا" : "Content Protection"}
      </Link>}

      {listFailed && <p role="alert">{t("stale")}</p>}
      {error && (
        <p role="alert" className="mt-4 text-red-400">
          {error}
        </p>
      )}
      {strategy && !listFailed && (
        <form
          key={strategy}
          className="mt-8 rounded-xl border border-white/15 p-5"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!caps.includes("domains_save") || savingStrategy) return;
            const value = new FormData(event.currentTarget).get("strategy");
            setSavingStrategy(true);
            setMessage("");
            setError("");
            try {
              await apiClient.put("/api/v1/admin/network/gaming-dns-strategy", { strategy: value });
              setPolicyRefresh((current) => current + 1);
              setMessage(t("saved"));
            } catch {
              setError(t("saveError"));
            } finally {
              setSavingStrategy(false);
            }
          }}
        >
          <fieldset disabled={!caps.includes("domains_save") || savingStrategy || policiesLoading}>
            <legend className="font-semibold">{t("gamingStrategy")}</legend>
            <p className="my-3 text-sm opacity-80">{t("gamingHelp")}</p>
            <div className="flex flex-wrap items-center gap-4">
              {(["selective", "hijack_all"] as const).map((value) => (
                <label key={value} className="flex items-center gap-2">
                  <input type="radio" name="strategy" value={value} defaultChecked={strategy === value} />
                  {t(value === "selective" ? "selective" : "hijackAll")}
                </label>
              ))}
              {caps.includes("domains_save") && (
                <button className="rounded-lg bg-cyan-600 px-5 py-2 text-white disabled:opacity-50">
                  {savingStrategy ? t("saving") : t("saveStrategy")}
                </button>
              )}
            </div>
          </fieldset>
        </form>
      )}
      <section className="mt-8 rounded-xl border border-white/15 p-5">
        <p className="mt-2 text-sm text-gray-400">
          {t("revision")} {policiesLoading || listFailed ? "—" : revision}
        </p>
        {caps.includes("domains_save")&&<form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="mt-4 grid gap-3 md:grid-cols-2"
        >
          <label className="text-sm">
            {t("domain")}
            <input
              required
              id="policy-domain"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="example.com / *.example.com"
              dir="ltr"
              aria-describedby="domain-pattern-help"
              aria-invalid={domain.length > 0 && !validDomain}
              className="mt-1 w-full rounded-lg border bg-transparent p-2"
            />
            <span
              id="domain-pattern-help"
              className="mt-1 block text-xs text-gray-400"
            >
              {wildcardHelp}
            </span>
            {domain.length > 0 && !validDomain && (
              <span role="alert" className="mt-1 block text-xs text-red-400">
                {isPersian
                  ? "نام یا الگوی دامنه نامعتبر است."
                  : "Invalid domain or wildcard pattern."}
              </span>
            )}
          </label>
          <label className="text-sm">
            {t("resolution")}
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as DomainPolicy["mode"])}
              className="mt-1 w-full rounded-lg border bg-gray-900 p-2"
            >
              <option value="normal">{t("normal")}</option>
              <option value="hijack" disabled={wildcard}>
                {t("hijack")}
              </option>
              <option value="route" disabled={wildcard}>
                {t("route")}
              </option>
              <option value="specific_ip">{t("specific_ip")}</option>
              <option value="block">{t("block")} (DNS REFUSED)</option>
            </select>
          </label>
          <fieldset className="md:col-span-2 rounded-lg border border-white/15 p-3">
            <legend className="px-1 text-sm">{connectionModesLabel}</legend>
            <p className="mb-2 text-sm text-gray-400">
              {locale === "fa"
                ? "اگر گزینه‌ای انتخاب نشود، قانون در همهٔ حالت‌ها اعمال می‌شود."
                : "Leave all options clear to apply this rule in every mode."}
            </p>
            <div className="flex flex-wrap gap-4">
              {connectionModeOptions.map(({ value, en, fa }) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={connectionModes.includes(value)}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setConnectionModes((current) =>
                        checked
                          ? [...current, value]
                          : current.filter((selected) => selected !== value),
                      );
                    }}
                  />
                  {locale === "fa" ? fa : en}
                </label>
              ))}
            </div>
          </fieldset>
          {(mode === "specific_ip" || mode === "route") && (
            <label className="text-sm">
              {" "}
              {mode === "route" ? t("dest") : t("reply")}
              <input
                required={mode === "specific_ip"}
                value={ip}
                onChange={(e) => setIp(e.target.value)}
                placeholder="192.0.2.10"
                className="mt-1 w-full rounded-lg border bg-transparent p-2"
              />
            </label>
          )}
          {mode === "route" && (
            <label className="text-sm">
              {t("protocol")}
              <select
                value={protocol}
                onChange={(e) =>
                  setProtocol(e.target.value as "tcp" | "udp" | "tcp_udp")
                }
                className="mt-1 w-full rounded-lg border bg-gray-900 p-2"
              >
                <option value="tcp">TCP</option>
                <option value="udp">UDP</option>
                <option value="tcp_udp">TCP/UDP</option>
              </select>
            </label>
          )}
          {mode === "route" && (
            <div className="md:col-span-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              {t("routeHelp")}
            </div>
          )}
          <div className="md:col-span-2">
            {unsupportedWildcard && (
              <p role="alert" className="mb-2 text-sm text-amber-300">
                {wildcardModeError}
              </p>
            )}
            <button
              disabled={saving || !validDomain || unsupportedWildcard}
              className="rounded-lg bg-cyan-600 px-5 py-2 text-white disabled:opacity-50"
            >
              {saving ? t("saving") : t("save")}
            </button>
          </div>
        </form>}
        {message && (
          <p role="status" className="mt-3 text-green-400">
            {message}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <label className="text-sm">
            {t("search")}
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t("search")}
              className="mt-1 block rounded-lg border bg-transparent p-2"
            />
          </label>
          <label className="text-sm">
            {t("filter")}
            <select
              aria-label={t("filter")}
              value={modeFilter}
              onChange={(e) => {
                setModeFilter(e.target.value as DomainPolicy["mode"] | "");
                setPage(1);
              }}
              className="mt-1 block rounded-lg border bg-gray-900 p-2"
            >
              <option value="">{t("all")}</option>
              <option value="normal">{t("normal")}</option>
              <option value="hijack">{t("hijack")}</option>
              <option value="route">{t("route")}</option>
              <option value="specific_ip">{t("specific_ip")}</option>
              <option value="block">{t("block")}</option>
            </select>
          </label>
          <label className="text-sm">
            {isPersian ? "فیلتر حالت‌های اتصال" : "Connection mode filter"}
            <select
              value={connectionModeFilter}
              onChange={(event) => {
                setConnectionModeFilter(
                  event.target.value as ConnectionModeFilter,
                );
                setPage(1);
              }}
              className="mt-1 block rounded-lg border bg-gray-900 p-2"
            >
              <option value="">{isPersian ? "بدون فیلتر" : "Any scope"}</option>
              <option value="all">{allConnectionModesLabel}</option>
              {connectionModeOptions.map(({ value, en, fa }) => (
                <option key={value} value={value}>
                  {isPersian ? fa : en}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("protocol")}
            <select
              value={protocolFilter}
              onChange={(e) => {
                setProtocolFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("all")}</option>
              <option value="tcp">TCP</option>
              <option value="udp">UDP</option>
              <option value="tcp_udp">TCP + UDP</option>
            </select>
          </label>
          <label className="text-sm">
            {t("perPage")}
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="mt-1 block rounded-lg border bg-gray-900 p-2"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        {policiesLoading && (
          <p role="status" className="mt-3 text-sm text-gray-400">
            {t("loading")}
          </p>
        )}
        {!listFailed && !policiesLoading && domains.length === 0 && (
          <p className="mt-3 text-sm text-gray-400">{t("empty")}</p>
        )}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr>
                <th>{t("domain")}</th>
                <th>{t("policies")}</th>
                <th>{connectionModesLabel}</th>
                <th>{t("details")}</th>
              </tr>
            </thead>
            <tbody>
              {domains.map((p) => (
                <tr key={p.domain}>
                  <td>
                    <strong dir="ltr" className="break-all">
                      {p.domain}
                    </strong>
                    {p.domain.includes("*") && (
                      <span className="mx-2 rounded border border-white/20 px-2 py-0.5 text-xs text-gray-300">
                        {isPersian ? "الگوی دامنه" : "Wildcard"}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="rounded bg-muted px-2 py-1">
                      {t(p.mode)}
                    </span>
                    {p.specific_ip ? " · " + p.specific_ip : ""}
                    {p.route
                      ? " · " +
                        (p.route.destination_ip || t("automatic")) +
                        " / " +
                        p.route.protocol
                      : ""}
                  </td>
                  <td>
                    {describeConnectionModes(p)}
                    {p.mode === "route" &&
                      (() => {
                        const assigned = routeIPs.find(
                          (i) => i.domain === p.domain,
                        );
                        return (
                          <p
                            className={
                              assigned?.state === "active" && assigned.enabled
                                ? "text-sm text-green-400"
                                : "text-sm text-amber-300"
                            }
                          >
                            {t("assigned")} ·{" "}
                            {assigned?.publicIp || t("unassigned")} ·{" "}
                            {t("route")}{" "}
                            {assigned
                              ? assigned.enabled
                                ? assigned.state || t("pending")
                                : t("disabled")
                              : t("waiting")}
                            {assigned
                              ? " · " + t("agent") + " " + assigned.agentId
                              : ""}
                          </p>
                        );
                      })()}
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!caps.includes("domains_save")} onClick={() => edit(p)}
                        className="rounded border px-3 py-1"
                      >
                        {t("edit")}
                      </button>
                      <button
                        type="button"
                        disabled={!caps.includes("domains_delete")} onClick={() => setDeleteTarget(p.domain)}
                        className="rounded border border-red-400/40 px-3 py-1 text-red-300"
                      >
                        {t("delete")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <nav
          aria-label={t("policies")}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <span dir="ltr">
            {policiesLoading || listFailed
              ? "—"
              : total === 0
                ? "0"
                : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} / ${total}`}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={page <= 1 || policiesLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              {t("previous")}
            </button>
            <span>
              {page} / {Math.max(1, Math.ceil(total / pageSize))}
            </span>
            <button
              type="button"
              disabled={page >= Math.ceil(total / pageSize) || policiesLoading}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              {t("next")}
            </button>
          </div>
        </nav>
      </section>
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !deleting)
              setDeleteTarget(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-domain-title"
            aria-describedby="delete-domain-description"
            className="w-full max-w-md rounded-2xl border border-white/15 bg-gray-950 p-6 text-white shadow-2xl"
            onKeyDown={(e) => {
              if (e.key === "Escape" && !deleting) setDeleteTarget(null);
            }}
          >
            <h2 id="delete-domain-title" className="text-xl font-semibold">
              {t("confirm")}
            </h2>
            <p
              id="delete-domain-description"
              className="mt-3 text-sm text-gray-300"
            >
              {t("removeHelp")}{" "}
              <strong className="break-all text-white">{deleteTarget}</strong>.
              {t("syncHelp")}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                autoFocus
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void remove(deleteTarget)}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {deleting ? t("removing") : t("remove")}
              </button>
            </div>
          </div>
        </div>
      )}
      {caps.includes("blocked_manage")&&<ProxyBlockedNetworks />}
      <Link href="/admin" className="mt-8 inline-block text-cyan-300">
        {locale === "fa" ? "بازگشت به مدیریت" : "Back to admin overview"}
      </Link>
    </main>
  );
}
