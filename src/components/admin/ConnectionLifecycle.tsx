"use client";

import {useEffect, useState} from "react";
import {useLocale} from "next-intl";
import {apiClient} from "@/lib/api/client";

const path = "/api/v1/admin/network/connection-lifecycle";
type Settings = {enabled: boolean; minutes: number};

export default function ConnectionLifecycle() {
    const fa = useLocale() === "fa";
    const [value, setValue] = useState<Settings>();
    const [status, setStatus] = useState<"loading" | "ready" | "saving" | "saved" | "error">("loading");
    useEffect(() => {
        const controller = new AbortController();
        apiClient.get<Settings>(path, {signal: controller.signal}).then(({data}) => {
            if (controller.signal.aborted) return;
            setValue(data);
            setStatus("ready");
        }).catch(() => {
            if (!controller.signal.aborted) setStatus("error");
        });
        return () => controller.abort();
    }, []);

    function change(next: Settings) {
        setValue(next);
        setStatus("ready");
    }

    return <main dir={fa ? "rtl" : "ltr"} className="mx-auto max-w-6xl space-y-6 p-4 text-foreground sm:p-8">
        <section className="rounded-xl border border-border bg-background p-5">
        <h1 className="text-xl font-bold">{fa ? "چرخه عمر اتصال" : "Connection lifecycle"}</h1>
        <p className="my-3 text-sm leading-6">
            {fa ? "ترافیک هر تونل یا درخواست مجاز DNS زمان اتصال همان شبکه را تمدید می‌کند. باز بودن داشبورد لازم نیست. زمان پیش‌فرض ۱۲۰ دقیقه است. محدودیت حجم و اعتبار اشتراک همیشه اعمال می‌شود."
                : "Traffic on any tunnel or an authorized DNS query resets the timer for that network. You can close the dashboard. The default is 120 minutes. Subscription and data limits always apply."}
        </p>
        {value && <form onSubmit={async event => {
            event.preventDefault();
            setStatus("saving");
            try {
                const {data} = await apiClient.put<Settings>(path, value);
                setValue(data);
                setStatus("saved");
            } catch {
                setStatus("error");
            }
        }}>
            <fieldset disabled={status === "saving"} className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2">
                    <input type="checkbox" checked={value.enabled}
                           onChange={e => change({...value, enabled: e.target.checked})}/>
                    {fa ? "قطع خودکار شبکه‌های غیرفعال" : "Automatically disconnect inactive networks"}
                </label>
                <label className="flex flex-wrap items-center gap-2">
                    {fa ? "مدت عدم فعالیت (دقیقه)" : "Inactive minutes"}
                    <input className="w-28 rounded border bg-transparent p-2" dir="ltr" type="number"
                           min={1} max={525600} required value={value.minutes || ""}
                           onChange={e => change({...value, minutes: Number(e.target.value)})}/>
                </label>
                <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
                    {fa ? "ذخیره" : "Save"}
                </button>
            </fieldset>
        </form>}
        <p role="status" className="mt-2 text-sm">
            {status === "saved" && (fa ? "ذخیره شد" : "Settings saved")}
            {status === "error" && (fa ? "خطا در دریافت یا ذخیره تنظیمات" : "Could not load or save settings")}
            {status === "loading" && (fa ? "در حال دریافت…" : "Loading…")}
        </p>
        </section>
    </main>;
}
