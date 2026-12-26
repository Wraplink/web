import {formatMinor} from "@/lib/money";
import type {MarketPlan} from "@/lib/api/plans";

export function formatPlanPrice(plan: MarketPlan, locale: string) {
    const price=plan.finance;
    if(price?.format==="toman"&&plan.currency==="IRR"){
        const toman=formatMinor(price.minor,"IRR",locale,1).replace(/IRR|ریال|﷼/g,"").trim();
        return toman+(locale==="fa"?" تومان":" Toman")+" ("+formatMinor(price.minor,"IRR",locale,0)+")";
    }
    const display=price?.format==="code"?plan.currency:price?.format==="name"?(locale==="fa"?price.nameFa:price.nameEn):price?.symbol;
    return formatMinor(plan.priceMinor, plan.currency, locale,price?.decimals,display);
}

export function formatPlanData(bytes: number, locale: string) {
    const fa = locale === "fa";
    if (bytes === 0) return fa ? "نامشخص" : "Unknown";
    if (!Number.isFinite(bytes) || bytes < 0) return fa ? "نامشخص" : "Unknown";
    const localeTag = fa ? "fa-IR" : "en-US";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let amount = bytes;
    let unit = 0;
    while (amount >= 1024 && unit < units.length - 1) { amount /= 1024; unit++; }
    return `${new Intl.NumberFormat(localeTag, {maximumFractionDigits: amount < 10 ? 2 : 1}).format(amount)} ${units[unit]}`;
}
