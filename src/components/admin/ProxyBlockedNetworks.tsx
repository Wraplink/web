"use client";

import {useEffect, useState} from "react";
import {useTranslations} from "next-intl";
import {apiClient} from "@/lib/api/client";

const path = "/api/v1/admin/network/proxy-blocked-networks";

export default function ProxyBlockedNetworks() {
    const t = useTranslations("AdminProxyBlockedNetworks");
    const [saved, setSaved] = useState<string>();
    const [draft, setDraft] = useState("");
    const [attempt, setAttempt] = useState(0);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<"saved" | "loadFailed" | "invalid" | "saveFailed">();

    useEffect(() => {
        const request = new AbortController();
        apiClient.get<string[]>(path, {signal: request.signal}).then(({data}) => {
            if (request.signal.aborted) return;
            const value = data.join("\n");
            setSaved(value);
            setDraft(value);
        }).catch(() => {
            if (!request.signal.aborted) setFeedback("loadFailed");
        });
        return () => request.abort();
    }, [attempt]);

    async function save() {
        setSaving(true);
        setFeedback(undefined);
        try {
            const networks = draft.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
            const {data} = await apiClient.put<string[]>(path, networks);
            const value = data.join("\n");
            setSaved(value);
            setDraft(value);
            setFeedback("saved");
        } catch (error) {
            const status = (error as {response?: {status?: number}} | undefined)?.response?.status;
            setFeedback(status === 400 ? "invalid" : "saveFailed");
        } finally {
            setSaving(false);
        }
    }

    return (
        <section aria-labelledby="proxy-networks-heading" className="mt-8 rounded-xl border border-white/15 p-5">
            <h2 id="proxy-networks-heading" className="text-xl font-semibold">{t("title")}</h2>
            <form className="mt-4 grid gap-3" onSubmit={(event) => {event.preventDefault(); void save();}}>
                <label htmlFor="proxy-network-list" className="text-sm">{t("label")}</label>
                <p id="proxy-networks-help" className="text-sm text-gray-400">{t("help")}</p>
                <textarea id="proxy-network-list" dir="ltr" spellCheck={false} rows={5}
                    aria-describedby="proxy-networks-help" value={draft} disabled={saved === undefined || saving}
                    onChange={(event) => {setDraft(event.target.value); setFeedback(undefined);}}
                    className="w-full rounded-lg border bg-transparent p-2 font-mono"/>
                <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={saved === undefined || saved === draft || saving}
                        className="rounded-lg border px-3 py-2 disabled:opacity-50">{t(saving ? "saving" : "save")}</button>
                    {feedback === "loadFailed" && <button type="button" className="rounded-lg border px-3 py-2"
                        onClick={() => {setFeedback(undefined); setAttempt(value => value + 1);}}>{t("retry")}</button>}
                </div>
                {feedback && <p role={feedback === "saved" ? "status" : "alert"}>{t(feedback)}</p>}
            </form>
        </section>
    );
}
