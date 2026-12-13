"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useReading } from "./networkData";

type Hold = {
  id: string;
  node: string;
  subscriptionId: string;
  reservedBytes: number;
  unlimited: boolean;
  expiresAt: string;
};

export default function BandwidthHolds() {
  const t = useTranslations("Network");
  const locale = useLocale();
  const [cursors, setCursors] = useState<string[]>([]);
  const after = cursors.at(-1);
  const { data, isError, isPending } = useReading<{
    items: Hold[];
    next: string;
  }>("usage/holds" + (after ? "?after=" + encodeURIComponent(after) : ""));
  const bytes = new Intl.NumberFormat(locale, { style: "unit", unit: "byte" });
  return (
    <section className="network-panel mt-4">
      <h2>{t("holds")}</h2>
      {isPending ? (
        <p role="status">{t("loading")}</p>
      ) : isError || !data?.items ? (
        <p role="alert">{t("unknown")}</p>
      ) : data.items.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {(["id", "subscription", "reserved", "expires"] as const).map(
                  (key) => (
                    <th key={key} scope="col">
                      {t(key)}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.node}</td>
                  <td>
                    <bdi>{item.subscriptionId}</bdi>
                    {item.unlimited && <div>{t("unlimited")}</div>}
                  </td>
                  <td>
                    {Number.isFinite(item.reservedBytes)
                      ? bytes.format(item.reservedBytes)
                      : t("unknown")}
                  </td>
                  <td>{new Date(item.expiresAt).toLocaleString(locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(after || data?.next) && (
        <div className="mt-3 flex justify-end gap-3">
          <button
            disabled={!after}
            onClick={() => setCursors((c) => c.slice(0, -1))}
          >
            {t("previous")}
          </button>
          <button
            disabled={isError || !data?.next}
            onClick={() => {
              if (data?.next) setCursors((c) => [...c, data.next]);
            }}
          >
            {t("next")}
          </button>
        </div>
      )}
    </section>
  );
}
