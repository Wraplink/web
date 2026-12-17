"use client";

import {useRef, useState} from "react";
import {useLocale, useTranslations} from "next-intl";
import {ExternalLink, ShieldCheck} from "lucide-react";
import {Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle} from "@/components/ui/dialog";
import {certificates, visibleCertificates, type Certificate} from "./certificates";
import styles from "./trust.module.css";

export default function TrustCertificates({entries = certificates}: {entries?: readonly Certificate[]}) {
    const t = useTranslations("Trust");
    const dir = useLocale() === "fa" ? "rtl" : "ltr";
    const items = visibleCertificates(entries);
    if (!items.length) return null;

    return (
        <section aria-labelledby="trust-heading" dir={dir} className={styles.section}>
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
                <h2 id="trust-heading" className="flex items-center gap-2 font-semibold">
                    <ShieldCheck size={20} aria-hidden/>{t("heading")}
                </h2>
                <ul className="flex flex-wrap gap-3">
                    {items.map(item => <li key={item.id}><Seal item={item}/></li>)}
                </ul>
            </div>
        </section>
    );
}

function Seal({item}: {item: Certificate}) {
    const t = useTranslations("Trust");
    const dir = useLocale() === "fa" ? "rtl" : "ltr";
    const trigger = useRef<HTMLAnchorElement>(null);
    const [open, setOpen] = useState(false);
    const [failed, setFailed] = useState(false);
    const [loading, setLoading] = useState(true);
    const title = t(item.title);
    const embedded = item.mode === "iframe";
    const link = {href: item.verificationUrl, target: "_blank", rel: "noopener", referrerPolicy: "origin"} as const;

    return (
        <>
            <a {...link} ref={trigger} className={styles.seal}
               aria-haspopup={item.mode === "external" ? undefined : "dialog"}
               aria-label={t("verify", {title})}
               onClick={item.mode === "external" ? undefined : event => {
                   if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                   event.preventDefault();
                   setLoading(true);
                   setOpen(true);
               }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- Direct browser request required by the issuer. */}
                <img src={item.logoUrl} referrerPolicy="origin" {...(item.code && {code: item.code})}
                     ref={image => {
                         // The issuer can fail before hydration attaches onError.
                         if (image?.complete && !image.naturalWidth) setFailed(true);
                     }}
                     width={80} height={80} alt="" hidden={failed} style={{cursor: "pointer", objectFit: "contain"}}
                     loading="lazy" onError={() => setFailed(true)}/>
                {failed && (item.id === "enamad" ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Local fallback for issuer outages.
                    <img src="/certificates/enamad.jpg" width={80} height={80}
                         alt={title} style={{objectFit: "contain"}}/>
                ) : <span>{title}</span>)}
            </a>
            {item.mode !== "external" && (
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent dir={dir} finalFocus={trigger} showCloseButton={false}
                                   className={embedded ? styles.frameDialog : styles.dialog}>
                        <DialogTitle>{t("verify", {title})}</DialogTitle>
                        <DialogDescription>{t(item.description)} {t("externalHint")}</DialogDescription>
                        {embedded && (
                            <>
                                {loading && <p role="status">{t("loading")}</p>}
                                <iframe src={item.verificationUrl} title={title} referrerPolicy="origin"
                                        className="h-full min-h-48 w-full" onLoad={() => setLoading(false)}/>
                            </>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <a {...link} className={styles.action}>{t("external")} <ExternalLink size={16} aria-hidden/></a>
                            <DialogClose className="min-h-11 cursor-pointer px-3">{t("close")}</DialogClose>
                        </div>
                    </DialogContent>
                </Dialog>
            )}
        </>
    );
}
