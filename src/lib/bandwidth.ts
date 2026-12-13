export const bandwidthRefreshMs = 5000;

export function formatBytes(value: number | null, locale: string): string {
    if (value === null || !Number.isFinite(value) || value < 0) return "-";
    if (value === 0) return "0 B";
    const unit = Math.min(Math.floor(Math.log(value) / Math.log(1024)), 4);
    const units = ["B", "KB", "MB", "GB", "TB"];
    return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", {
        maximumFractionDigits: unit === 0 ? 0 : 2,
    }).format(value / 1024 ** unit) + " " + units[unit];
}
