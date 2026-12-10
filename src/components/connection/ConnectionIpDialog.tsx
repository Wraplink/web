"use client";

import {useEffect, useRef, useState, type FormEvent} from "react";
import {useTranslations} from "next-intl";

import {Button} from "@/components/ui/button";
import {Dialog, DialogContent, DialogDescription, DialogTitle} from "@/components/ui/dialog";
import {Input} from "@/components/ui/input";
import {routing} from "@/i18n/routing";
import {deleteSavedConnectionIp, getSavedConnectionIps, type ConnectionIpApproval} from "@/lib/api/connection";

type Props = {
    locale: string;
    connecting: boolean;
    error: string | null;
    approval: ConnectionIpApproval | null;
    onCheckApproval: () => Promise<void>;
    onClearError: () => void;
    onClose: () => void;
    onConnect: (clientIp?: string) => Promise<void>;
};

export default function ConnectionIpDialog({
    locale, connecting, error, approval, onCheckApproval, onClearError, onClose, onConnect,
}: Props) {
    const t = useTranslations("ConnectionPage.ipDialog");
    const [clientIp, setClientIp] = useState("");
    const [selection, setSelection] = useState<"detected" | "saved" | "manual">("detected");
    const [search, setSearch] = useState("");
    const [manage, setManage] = useState(false);
    const [detectedIp, setDetectedIp] = useState<string>();
    const [savedIps, setSavedIps] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [deleteFailed, setDeleteFailed] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);
    const approvalLinkInput = useRef<HTMLInputElement>(null);
    const [copyResult, setCopyResult] = useState<{url: string; copied: boolean} | null>(null);
    const busy = connecting || deleting !== null;
    const visibleIps = [...new Set(savedIps)].filter(ip => ip !== detectedIp && ip.includes(search.trim()));
    const approvalUrl = approval && new URL(
        `${locale === routing.defaultLocale ? "" : `/${locale}`}/connection#approve-ip=${approval.id}`,
        window.location.origin,
    ).href;

    useEffect(() => {
        let current = true;
        getSavedConnectionIps()
            .then(({ips, detectedIp}) => {
                if (current) {
                    setSavedIps(ips);
                    setDetectedIp(detectedIp);
                }
            })
            .catch(() => {
                if (current) setLoadFailed(true);
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
        };
    }, [loadAttempt]);

    const selectIp = (ip: string) => {
        setClientIp(ip);
        onClearError();
    };

    const removeIp = async (ip: string) => {
        setDeleting(ip);
        setDeleteFailed(false);
        try {
            await deleteSavedConnectionIp(ip);
            setSavedIps((current) => current.filter((savedIp) => savedIp !== ip));
            if (clientIp.trim() === ip) { selectIp(""); setSelection("detected"); }
        } catch {
            setDeleteFailed(true);
        } finally {
            setDeleting(null);
        }
    };

    const copyApprovalLink = async (url: string) => {
        setCopyResult(null);
        try {
            await navigator.clipboard.writeText(url);
            setCopyResult({url, copied: true});
        } catch {
            approvalLinkInput.current?.focus();
            approvalLinkInput.current?.select();
            setCopyResult({url, copied: false});
        }
    };

    const submitIp = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!busy && (selection === "detected" || clientIp.trim())) void onConnect(selection === "detected" ? undefined : clientIp.trim());
    };

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
            <DialogContent dir={locale === "fa" ? "rtl" : "ltr"} showCloseButton={false} className="wraplink-user-dialog max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-md">
                <DialogTitle>{t("title")}</DialogTitle>
                <DialogDescription>{t("description")}</DialogDescription>
                <form onSubmit={submitIp} className="space-y-4">
                    <fieldset disabled={busy} className="space-y-3">
                        <legend className="mb-2 font-medium">{t("chooseNetwork")}</legend>
                        <label className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 has-[:checked]:border-violet-500 has-[:checked]:bg-violet-500/10">
                            <input type="radio" name="network" checked={selection === "detected"} onChange={() => { setSelection("detected"); selectIp(""); }} className="size-5 accent-violet-600"/>
                            <span className="flex min-w-0 flex-col gap-1">
                                <strong>{t("currentRecommended")}</strong>
                                {detectedIp && <bdi className="font-mono">{detectedIp}</bdi>}
                                <span className="text-sm text-muted-foreground">{t("currentHint")}</span>
                            </span>
                        </label>
                        {savedIps.some(ip => ip !== detectedIp) && <section className="space-y-2">
                            <h3 className="font-medium">{t("useSaved")}</h3>
                            <p className="text-sm text-muted-foreground">{t("savedHint")}</p>
                            {savedIps.length > 3 && <Input aria-label={t("searchSaved")} value={search} onChange={event => setSearch(event.target.value)} placeholder={t("searchPlaceholder")}/>}
                            <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border p-1">
                                {visibleIps.map(ip => <label key={ip} className="flex cursor-pointer items-center gap-3 rounded-lg p-3 has-[:checked]:bg-violet-500/10">
                                    <input type="radio" name="network" checked={selection === "saved" && clientIp === ip} onChange={() => { setSelection("saved"); selectIp(ip); }} className="size-5 accent-violet-600"/>
                                    <bdi className="font-mono">{ip}</bdi>
                                </label>)}
                                {!visibleIps.length && <p className="p-2 text-sm text-muted-foreground">{t("noMatches")}</p>}
                            </div>
                        </section>}
                        <label className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 has-[:checked]:border-violet-500">
                            <input type="radio" name="network" checked={selection === "manual"} onChange={() => { setSelection("manual"); selectIp(""); }} className="size-5 accent-violet-600"/>
                            <span>{t("anotherIp")}</span>
                        </label>
                        {selection === "manual" && <Input id="connection-ip" aria-label={t("manual")} dir="ltr" value={clientIp} autoComplete="off" spellCheck={false} onChange={event => selectIp(event.target.value)}/>}
                    </fieldset>
                    {selection !== "detected" && <p className="text-sm text-muted-foreground">{t("approvalHint")}</p>}
                    <Button type="submit" className="min-h-11 w-full" disabled={busy || (selection !== "detected" && !clientIp.trim())}>
                        {selection === "detected" ? t("connectCurrent") : t("connect")}
                    </Button>
                    {connecting && <p role="status">{t("connecting")}</p>}
                </form>
                {approvalUrl && (
                    <section className="space-y-2 border-t pt-3">
                        <p>{t("approvalInstructions")}</p>
                        <label htmlFor="ip-approval-link" className="font-medium">{t("approvalLink")}</label>
                        <Input ref={approvalLinkInput} id="ip-approval-link" dir="ltr" value={approvalUrl} readOnly
                            onFocus={(event) => event.currentTarget.select()} />
                        <Button type="button" variant="secondary" className="min-h-11 w-full"
                            onClick={() => void copyApprovalLink(approvalUrl)}>
                            {t("copyApprovalLink")}
                        </Button>
                        {copyResult?.url === approvalUrl && (
                            <p role="status" className={copyResult.copied ? "text-muted-foreground" : "text-destructive"}>
                                {t(copyResult.copied ? "approvalLinkCopied" : "approvalLinkCopyFailed")}
                            </p>
                        )}
                        <Button type="button" variant="outline" disabled={busy} onClick={() => void onCheckApproval()}>
                            {t("approvalCheck")}
                        </Button>
                    </section>
                )}
                {error && <p role="alert" className="text-destructive">{error}</p>}
                <section className="space-y-2 border-t pt-3">
                    <Button type="button" variant="ghost" disabled={busy} onClick={() => setManage(value => !value)} aria-expanded={manage}>{t("manageSaved")}</Button>
                    {loading && <p role="status">{t("loading")}</p>}
                    {loadFailed && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p role="alert">{t("loadFailed")}</p>
                            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
                                setLoadFailed(false);
                                setLoading(true);
                                setLoadAttempt((attempt) => attempt + 1);
                            }}>{t("retry")}</Button>
                        </div>
                    )}
                    {!loading && !loadFailed && savedIps.length === 0 && <p>{t("empty")}</p>}
                    {manage && savedIps.length > 0 && (
                        <ul className="max-h-44 space-y-1 overflow-auto">
                            {savedIps.map((ip) => (
                                <li key={ip} className="flex items-center justify-between gap-2">
                                    <bdi className="font-mono">{ip}</bdi>
                                    <Button type="button" size="sm" variant="outline" disabled={busy}
                                        aria-label={t("deleteIp", {ip})} onClick={() => void removeIp(ip)}>
                                        {t(deleting === ip ? "deleting" : "delete")}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {deleteFailed && <p role="alert" className="text-destructive">{t("deleteFailed")}</p>}
                </section>
                <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>{t(approval ? "close" : "cancel")}</Button>
            </DialogContent>
        </Dialog>
    );
}
