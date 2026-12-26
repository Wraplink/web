// Split decimal strings before localization so a bigint API value never passes through Number.
export function formatMinor(value: number | string, code: string, locale: string, precision?: number, display?:string): string {
    if (typeof value === "number" && !Number.isSafeInteger(value)) return "—";
    const raw = String(value);
    const currency = code.toUpperCase();
    if (!/^-?\d+$/.test(raw) || !/^[A-Z]{3}$/.test(currency)) return "—";
    const tag = locale === "fa" ? "fa-IR" : "en-US";
    const standard = new Intl.NumberFormat(tag, {style: "currency", currency});
    const digits = precision ?? standard.resolvedOptions().maximumFractionDigits ?? 2;
    if (!Number.isInteger(digits) || digits < 0 || digits > 9) return "—";
    const negative = raw.startsWith("-");
    const padded = raw.replace(/^-/, "").padStart(digits + 1, "0");
    const whole = padded.slice(0, padded.length - digits);
    const fraction = padded.slice(whole.length);
    const integer = new Intl.NumberFormat(tag, {useGrouping: false});
    const localize = (s: string) => s.replace(/\d/g, d => integer.format(Number(d)));
    const grouped = localize(whole.replace(/\B(?=(\d{3})+(?!\d))/g, locale === "fa" ? "٬" : ","));
    const formatter = new Intl.NumberFormat(tag, {
        style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits,
    });
    if (typeof formatter.formatToParts !== "function") {
        return (negative ? "-" : "") + grouped + (digits ? (locale === "fa" ? "٫" : ".") + localize(fraction) : "") + " " + (display || currency);
    }
    return formatter.formatToParts(negative ? -1 : 1).map(part => {
        if (part.type === "currency" && display) return display;
        if (part.type === "integer") return grouped;
        if (part.type === "fraction") return localize(fraction);
        return part.value;
    }).join("");
}
