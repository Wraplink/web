import {useTranslations} from "next-intl";

const latitude = process.env.NEXT_PUBLIC_OFFICE_MAP_LATITUDE;
const longitude = process.env.NEXT_PUBLIC_OFFICE_MAP_LONGITUDE;
const zoomValue = process.env.NEXT_PUBLIC_OFFICE_MAP_ZOOM;

export default function OfficeMap({compact = false}: {compact?: boolean}) {
    const t = useTranslations("OfficeContact");
    const lat = Number(latitude);
    const lon = Number(longitude);
    const valid = Boolean(latitude?.trim() && longitude?.trim()) &&
        Number.isFinite(lat) && Number.isFinite(lon) &&
        Math.abs(lat) <= 85 && Math.abs(lon) <= 180;
    const zoom = Math.min(19, Math.max(3, Math.round(Number(zoomValue) || 17)));
    const delta = 180 / Math.pow(2, zoom);
    const bbox = [Math.max(-180, lon - delta), Math.max(-85, lat - delta),
        Math.min(180, lon + delta), Math.min(85, lat + delta)].join(",");
    const link = valid
        ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=${zoom}/${lat}/${lon}`
        : `https://www.openstreetmap.org/search?query=${encodeURIComponent(t("address"))}`;
    return (
        <div className="min-w-0 space-y-2">
            {valid && <iframe
                title={t("mapTitle")}
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat}%2C${lon}`}
                className={`w-full rounded-xl border border-white/10 ${compact ? "h-40" : "h-72"}`}
                loading="lazy"
                referrerPolicy="no-referrer"
            />}
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-cyan-400 hover:underline">{t("mapLink")}</a>
        </div>
    );
}
