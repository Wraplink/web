"use client";
import {CryptoInvoice,cryptoPath,type Invoice} from "./CryptoInvoice";
import {CurrencyPicker, Breakdown, useCardQuote, useSubtotal} from "@/components/Finance";
import {apiClient} from "@/lib/api/client";
import type {Quote} from "@/lib/finance";
import {formatMinor} from "@/lib/money";
import {useLatestLoad} from "@/hooks/useLatestLoad";

import {useCallback,useMemo, useRef, useState} from "react";
import {useTranslations} from "next-intl";
import {Link, useRouter} from "@/i18n/navigation";
import {clearBasket, getBasket, type BasketItem} from "@/lib/basket";
import {getMarketPlans, createPendingSubscription, paySubscriptionWithWallet, type MarketPlan} from "@/lib/api/plans";
import {quoteBasketDiscount, submitCardReceipt, submitGroupedCardReceipt, type DiscountQuote} from "@/lib/api/checkout";
import {getWalletBalance, type WalletBalance} from "@/lib/api/wallet";
import {listPaymentCards,listPaymentMethods, type PaymentCard} from "@/lib/api/paymentCards";

type Props = {locale: string};

function formatMoney(amount: number|string, currency: string, locale: string) {
    return formatMinor(amount, currency, locale);
}

export default function CheckoutContent({locale}: Props) {
    const t = useTranslations("CheckoutPage");
    const router = useRouter();
    const [items, setItems] = useState<BasketItem[]>([]);
    const [plans, setPlans] = useState<MarketPlan[]>([]);
    const [enabledMethods,setEnabledMethods]=useState({card:false,isp:false,crypto:false});
    const [wallet, setWallet] = useState<WalletBalance | null>(null);
    const [cards, setCards] = useState<PaymentCard[]>([]);
    const [selectedCardId, setSelectedCardId] = useState("");
    const [checking, setChecking] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [method, setMethod] = useState<"wallet" | "card" | "isp" | "crypto">("wallet");
    const [receipt, setReceipt] = useState<File | null>(null);
    const [receiptError, setReceiptError] = useState("");
    const receiptInputRef = useRef<HTMLInputElement>(null);
    const [discountCode, setDiscountCode] = useState("");
    const [quote, setQuote] = useState<DiscountQuote | null>(null);
    const pendingIds = useRef<string[]>([]);

    const [invoice,setInvoice]=useState<Invoice|null>(null);
    const paid=useCallback(()=>{sessionStorage.removeItem("wraplink_invoice");clearBasket();sessionStorage.removeItem("wraplink_basket_discount");router.push("/orders")},[router]);
    const submitting = useRef(false);
    const walletKeys = useRef<Record<string, string>>({});
    const walletPaid = useRef<Set<string>>(new Set());

    const fetchLatest = useLatestLoad(
        useCallback(
            async (isCurrent) => {
                try {
                    const savedInvoice=sessionStorage.getItem("wraplink_invoice");
                    if(savedInvoice){
                        let saved: {id?:unknown;basket?:unknown}|null = null;
                        try { saved=JSON.parse(savedInvoice); } catch { /* discard invalid browser state */ }
                        const id=saved?.id;
                        if(typeof id==="string" && /^[a-zA-Z0-9_-]{1,120}$/.test(id) && saved?.basket===JSON.stringify(getBasket())){
                            try{
                                const {data}=await apiClient.get<Invoice>(cryptoPath+"/"+encodeURIComponent(id));
                                if(!isCurrent())return;
                                if(data.id!==id)throw new Error("Invoice mismatch");
                                if(data.state==="Completed"){paid();return;}
                                if(!["Expired","Failed","Refunded"].includes(data.state)){setInvoice(data);return;}
                            }catch(error){
                                if((error as {response?:{status:number}}).response?.status!==404)throw error;
                            }
                        }
                        sessionStorage.removeItem("wraplink_invoice");
                    }
                    const [catalog, availableCards, availableMethods, balance] = await Promise.all([
                        getMarketPlans(),
                        listPaymentCards(),
                        listPaymentMethods(),
                        getWalletBalance(),
                    ]);
                    if (!isCurrent()) return;
                    setWallet(balance);
                    if(catalog.some(p=>p.finance))setMethod("card");
                    setEnabledMethods({...availableMethods,crypto:availableMethods.crypto && availableMethods.cryptoCurrency===catalog.find(p=>p.finance)?.currency});
                    setCards(availableCards);
                    setSelectedCardId((current) =>
                        availableCards.some((card) => card.id === current)
                            ? current
                            : (availableCards[0]?.id ?? ""),
                    );
                    const basket = getBasket();
                    setItems(basket);
                    setQuote(null);
                    const stored = sessionStorage.getItem("wraplink_basket_discount");
                    if (stored && basket.length === 1 && basket[0].quantity === 1) {
                        const saved = JSON.parse(stored) as {planCode: string; code: string};
                        if (saved.planCode === basket[0].id) {
                            setDiscountCode(saved.code);
                            setMethod("card");
                            try {
                                const quote = await quoteBasketDiscount(saved.planCode, saved.code,catalog.find(p=>p.code===saved.planCode)?.finance?.currency);
                                if (!isCurrent()) return;
                                setQuote(quote);
                            } catch {
                                if (!isCurrent()) return;
                                setError(
                                    locale === "fa"
                                        ? "کد تخفیف دیگر معتبر نیست."
                                        : "Discount is no longer available.",
                                );
                            }
                        }
                    }
                    setPlans(catalog);
                } catch {
                    if (!isCurrent()) return;
                    setError("Could not verify plan prices or wallet balance. Please retry.");
                } finally {
                    if (isCurrent()) setChecking(false);
                }
            },
            [locale,paid],
        ),
    );
    const load = () => {
        setChecking(true);
        setError("");
        return fetchLatest();
    };

    const lines = useMemo(() => items.map(item => ({
        item, plan: plans.find(plan => plan.code === item.id),
    })), [items, plans]);
    const currency = lines[0]?.plan?.currency ?? "";
    const valid = lines.length > 0 && lines.every(({item, plan}) =>
        plan && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity<=100 &&
        plan.currency === currency && Number.isSafeInteger(plan.priceMinor) && plan.priceMinor >= 0
    );


    const units = useMemo(() => lines.flatMap(({item, plan}) => Array.from({length: Math.min(item.quantity, 100)}, () => plan)), [lines]);
    const preview=useSubtotal(units.map(p=>p?.code??""),currency,valid);
    const total=preview?.subtotal;
    const balance=String(wallet?.balanceMinor??0);
    const enough=!!total&&!!wallet&&Number.isSafeInteger(wallet.balanceMinor)&&(balance.length>total.length||(balance.length===total.length&&balance>=total));
    const configured=plans.some(p=>p.finance);
    const financial=useCardQuote(units.map(p=>p?.code??""),currency,quote?.code??"",configured&&valid&&method!=="crypto");
    const [started,setStarted]=useState<Quote|null>(null);
    const priced=started??financial.quote;
    const startTransfer=async()=>{
        if(!priced||!selectedCardId||loading)return;
        setLoading(true);
        try{
            await apiClient.post("/api/v1/me/checkout/finance/"+priced.id+"/start",{cardId:selectedCardId});
            setStarted(priced);setError("");
        }catch{
            setError(locale==="fa"?"مبلغ یا کارت در دسترس نیست. دوباره بررسی کنید.":"Quote or card unavailable. Refresh before transferring.");
            financial.retry();
        }finally{setLoading(false)}
    };
    const payable=configured?(priced?formatMinor(priced.total,currency,locale,units[0]?.finance?.decimals)+" "+currency:"—"):total?formatMoney(quote?.payableMinor??total,currency,locale):"—";
    const canSubmit = !!total && (!configured||!!started||method==="crypto") && !checking && !loading && (!discountCode.trim() || !!quote) && valid && units.length > 0 && units.length <= 100 && (method === "crypto" ? configured && !started && enabledMethods.crypto && units.length===1 : method === "wallet" ? wallet !== null && wallet.currency === currency && enough && !quote : method === "card" && enabledMethods.card && receipt !== null && !!selectedCardId && !receiptError);
    const onReceiptChange = (files: FileList | null) => {
        setReceipt(null);
        setReceiptError("");
        if (!files) return;
        const selected = Array.from(files);
        const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
        if (selected.some(file => !allowed.includes(file.type))) {setReceiptError(locale === "fa" ? "فرمت فایل باید JPG، PNG، WebP یا PDF باشد." : "Each receipt must be JPG, PNG, WebP or PDF.");return;}
        if (selected.some(file => file.size === 0 || file.size > 5 * 1024 * 1024)) {setReceiptError(locale === "fa" ? "حجم هر فایل باید حداکثر ۵ مگابایت باشد." : "Each receipt must be nonempty and at most 5 MB.");return;}
        if (selected.length !== 1) {setReceiptError(locale === "fa" ? "فقط یک رسید برای کل سبد انتخاب کنید." : "Select one receipt for the entire basket.");return;}
        setReceipt(selected[0]);
    };

    const prepareSubscription = async (index: number) => {
        if (!valid || !units[index]) throw new Error("Invalid plan");
        if (!pendingIds.current[index]) {
            pendingIds.current[index] = (await createPendingSubscription(units[index]!.code)).id;
        }
        return pendingIds.current[index];
    };

    const applyDiscount = async () => {
        setError("");
        if (units.length !== 1) {
            setError(locale === "fa" ? "کد تخفیف در حال حاضر فقط برای خرید تک‌پلن پشتیبانی می‌شود." : "Discount codes currently support single-plan checkout only.");
            return;
        }
        setLoading(true);
        try {
            const updated=await quoteBasketDiscount(units[0]!.code, discountCode,units[0]?.finance?.currency);
            setQuote(updated);sessionStorage.setItem("wraplink_basket_discount",JSON.stringify({planCode:units[0]!.code,code:updated.code}));
        } catch (e) { setQuote(null); setError(e instanceof Error ? e.message : "Invalid discount"); }
        finally { setLoading(false); }
    };

    const pay = async () => {
        if (submitting.current || loading) return;
        if (!canSubmit) {
            setError(locale === "fa" ? "روش پرداخت یا موجودی کیف پول را بررسی کنید." : "Check your payment method or wallet balance.");
            return;
        }
        submitting.current = true;
        setLoading(true);
        setError("");
        try {
            if(quote&&!configured){const fresh=await quoteBasketDiscount(units[0]!.code,quote.code);if(fresh.payableMinor!==quote.payableMinor||fresh.currency!==quote.currency){setQuote(fresh);throw new Error(locale==="fa"?"مبلغ تخفیف تغییر کرده است؛ مبلغ جدید را بررسی کنید.":"Discount amount changed; review the new total.");}}
            const ids: string[] = [];
            for (let i = 0; i < units.length; i++) ids.push(await prepareSubscription(i));
            if(method==="crypto"){
                const {data}=await apiClient.post<Invoice>(cryptoPath,{subscriptionId:ids[0],method:"USDT-TRON",currency,discountCode:quote?.code??""});
                setInvoice(data);
                sessionStorage.setItem("wraplink_invoice",JSON.stringify({id:data.id,basket:JSON.stringify(getBasket())}));
                return;
            }
            if (method === "wallet") {
                for (const id of ids) {
                    if (walletPaid.current.has(id)) continue;
                    const key = walletKeys.current[id] ?? (walletKeys.current[id] = crypto.randomUUID());
                    await paySubscriptionWithWallet(id, key);
                    walletPaid.current.add(id);
                }
                setWallet(await getWalletBalance());
            } else {
                const saved = quote ? await submitCardReceipt(ids[0],receipt!,quote.code,selectedCardId,priced?.id) : await submitGroupedCardReceipt(ids, receipt!, selectedCardId,priced?.id);
                if (saved.status !== "pending_review") throw new Error("Receipt was not accepted.");
            }
            clearBasket();sessionStorage.removeItem("wraplink_basket_discount");
            router.push("/orders");
        } catch (e) {
            setError((e instanceof Error ? e.message : "Payment failed.") + (locale === "fa" ? " برخی سفارش‌ها ممکن است پرداخت شده باشند؛ سفارش‌ها را بررسی کنید." : " Some orders may already be paid. Check Orders before retrying."));
            if (method === "wallet") { try {setWallet(await getWalletBalance());} catch { /* preserve error */ } }
        } finally {
            submitting.current = false;
            setLoading(false);
        }
    };

    if(invoice)return <CryptoInvoice initial={invoice} fa={locale==="fa"} onPaid={paid}/>;
    return (
        <section className="min-h-screen px-6 py-12">
            {!started&&!loading&&<CurrencyPicker plans={plans} locale={locale}/>}
            <div className="mx-auto max-w-4xl">
                <Link href="/basket" className="text-cyan-400">← {t("backToBasket")}</Link>
                <h1 className="mt-6 text-4xl font-black">{t("title")}</h1>
                <p className="mt-2 text-gray-400">{t("subtitle")}</p>
                {error && <div role="alert" className="mt-6 rounded-xl border border-red-400/30 p-4 text-red-300">{error}</div>}
                {checking ? <p className="mt-8 text-gray-400">{t("loading")}</p> : (
                    <div className="mt-8 grid gap-6 md:grid-cols-[1fr_320px]">
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
                            <h2 className="text-xl font-bold">{t("summary.title")}</h2>
                            {lines.map(({item, plan}) => (
                                <div key={item.id} className="mt-4 flex justify-between gap-3 border-b border-white/10 pb-4">
                                    <span>{plan?.name ?? item.name} × {item.quantity}</span>
                                    <span>{plan&&preview ? formatMinor(preview.lines[item.id], plan.currency, locale,plan.finance?.decimals) : "Unavailable"}</span>
                                </div>
                            ))}
                            {items.length === 0 && <p className="mt-5 text-gray-400">{t("empty.description")}</p>}
                            {priced&&<Breakdown locked={!!started} quote={priced} locale={locale} precision={units[0]?.finance?.decimals}/>}
                            {!started&&financial.failed&&<button type="button" className="my-3 underline" onClick={financial.retry}>{locale==="fa"?"دریافت مجدد مبلغ پرداخت":"Quote unavailable or expired. Refresh quote"}</button>}
                            <div className="mt-5 flex justify-between font-bold">
                                <span>{t("summary.total")}</span>
                                <span>{valid ? method==="crypto"?(locale==="fa"?"در صورتحساب نهایی":"See final invoice"):payable : "—"}</span>
                            </div>
                        </div>
                        <div className="h-fit rounded-2xl border border-cyan-400/20 bg-white/5 p-6">
                            <h2 className="text-xl font-bold">{t("paymentMethod")}</h2>
                            <div className="mt-4 space-y-2">
                                {(["wallet", "card", "isp", "crypto"] as const).filter(value => configured ? (value==="card"&&enabledMethods.card || value==="crypto"&&enabledMethods.crypto&&!started) : value === "wallet" || (value!=="crypto"&&enabledMethods[value])).map(value => (
                                    <label key={value} className="flex items-center gap-2 text-sm">
                                        <input type="radio" name="paymentMethod" checked={method === value} disabled={loading || (!!discountCode.trim() && value !== "card" && value !== "crypto")} onChange={() => setMethod(value)} />
                                        {value === "wallet" ? (locale === "fa" ? "کیف پول" : "Wallet") : value === "card" ? t("methods.card") : value === "isp" ? t("methods.isp") : t("methods.crypto")}
                                        {value === "isp" && <span className="text-amber-300">(Coming soon)</span>}
                                    </label>
                                ))}
                            </div>
                            {!started&&discountCode.trim()&&<p className="mt-2 text-sm text-amber-300">{locale==="fa"?"تخفیف برای کارت یا رمزارز قابل استفاده است.":"Discount codes apply to card or crypto."} <button type="button" disabled={loading} onClick={()=>{setDiscountCode("");setQuote(null);sessionStorage.removeItem("wraplink_basket_discount")}} className="underline">{locale==="fa"?"حذف کد":"Remove code"}</button></p>}
                            {method==="crypto"&&<div className="mt-4 grid gap-3">
                                <label>{locale==="fa"?"ارز":"Asset"} <select className="bg-transparent" aria-label="Asset"><option>USDT</option></select></label>
                                <label>{locale==="fa"?"شبکه":"Network"} <select className="bg-transparent" aria-label="Network"><option>TRON (TRC20)</option></select></label>
                                {units.length!==1&&<p role="alert">{locale==="fa"?"برای هر پرداخت یک پلن انتخاب کنید.":"Select one plan per crypto invoice."}</p>}
                            </div>}
                            {method === "wallet" && <div className="mt-5 rounded-xl border border-white/10 p-4 text-sm">
                                <p>{locale === "fa" ? "موجودی کیف پول:" : "Wallet balance:"} {wallet && wallet.currency === currency ? formatMoney(wallet.balanceMinor, currency, locale) : "—"}</p>
                                {wallet && wallet.currency === currency && !enough && <p role="alert" className="mt-2 text-amber-300">{locale === "fa" ? "موجودی کافی نیست." : "Insufficient balance."} <Link href="/wallet" className="underline">{locale === "fa" ? "شارژ کیف پول" : "Add funds"}</Link></p>}
                                {quote && !configured && <p className="mt-2 text-amber-300">{locale === "fa" ? "پرداخت کیف پول با کد تخفیف پشتیبانی نمی‌شود." : "Discount quotes are not supported with wallet payment."}</p>}
                                {units.length > 1 && <p className="mt-2 text-amber-300">{locale === "fa" ? "پرداخت هر پلن جداگانه انجام می‌شود." : "Each plan is charged separately."}</p>}
                            </div>}
                            {(method === "card"||method==="crypto") && !started && <>
                                <label className="mt-4 block text-sm">{locale === "fa" ? "کد تخفیف (اختیاری)" : "Discount code (optional)"}</label>
                                <input className="mt-2 w-full rounded-lg border border-white/20 bg-black/30 p-2" disabled={loading} value={discountCode} onChange={event => {setDiscountCode(event.target.value);setQuote(null);sessionStorage.removeItem("wraplink_basket_discount");}} placeholder={locale === "fa" ? "کد تخفیف" : "Discount code"} />
                                <button type="button" disabled={loading || !valid || units.length !== 1} onClick={() => void applyDiscount()} className="mt-2 text-sm text-cyan-400">{locale === "fa" ? "اعمال تخفیف" : "Apply discount"}</button>
                                {discountCode&&<button type="button" disabled={loading} onClick={()=>{setDiscountCode("");setQuote(null);sessionStorage.removeItem("wraplink_basket_discount")}} className="ms-3 text-sm text-gray-400">{locale==="fa"?"حذف کد":"Remove code"}</button>}
                                {quote && !configured && <p className="mt-2 text-sm text-green-300">{locale === "fa" ? "تخفیف:" : "Discount:"} {formatMoney(quote.discountMinor, quote.currency, locale)} — {locale === "fa" ? "مبلغ قابل پرداخت:" : "Payable:"} {formatMoney(quote.payableMinor, quote.currency, locale)}</p>}
                            </>}
                            {method==="card"&&configured&&!started&&priced&&<button type="button" className="mt-4 rounded-lg border p-3 font-semibold" onClick={()=>void startTransfer()} disabled={loading||!selectedCardId||!!discountCode.trim()&&!quote}>
                              {locale==="fa"?"تأیید مبلغ و نمایش اطلاعات واریز":"Confirm total and show transfer instructions"}
                            </button>}
                            {method === "card" && (!configured||started) && <>
                                <div className="mt-5">
                                    <h3 className="text-base font-bold">{locale === "fa" ? "انتخاب کارت مقصد" : "Choose destination card"}</h3>
                                    <p className="mt-1 text-xs text-gray-400">{locale === "fa" ? "وجه را به کارت انتخاب‌شده انتقال دهید و سپس رسید را بارگذاری کنید." : "Transfer the amount to the selected card, then attach your receipt."}</p>
                                    <div className="mt-3 grid gap-3">
                                        {cards.map(card => <button key={card.id} type="button" disabled={!!started} aria-pressed={selectedCardId===card.id} onClick={()=>setSelectedCardId(card.id)}
                                            className={`w-full rounded-2xl border-2 p-5 text-left shadow-lg transition ${selectedCardId===card.id ? "border-cyan-300 bg-gradient-to-br from-cyan-950 via-slate-800 to-indigo-950 ring-2 ring-cyan-400/30" : "border-white/20 bg-gradient-to-br from-slate-800 to-slate-950 hover:border-cyan-400/50"}`}>
                                            <div className="flex items-center justify-between"><span className="text-xs uppercase tracking-widest text-cyan-200">{card.bankName}</span><span className="text-xl" aria-hidden="true">💳</span></div>
                                            <div dir="ltr" className="mt-5 text-center font-mono text-lg font-bold tracking-wider text-white">{card.cardNumber.replace(/(\\d{4})(?=\\d)/g,"$1 ")}</div>
                                            <div className="mt-4 flex items-center justify-between text-xs text-gray-300"><span>{card.cardholderName}</span><span>{selectedCardId===card.id ? (locale==="fa"?"✓ انتخاب شده":"✓ Selected") : (locale==="fa"?"انتخاب کارت":"Select card")}</span></div>
                                        </button>)}
                                    </div>
                                    {cards.length===0 && <p role="alert" className="mt-3 text-sm text-amber-300">{locale==="fa"?"کارت مقصد فعالی ثبت نشده است.":"No active payment card is configured. Please contact support."}</p>}
                                </div>

                                <div className="mt-5 rounded-2xl border-2 border-dashed border-cyan-400/70 bg-cyan-400/10 p-5 text-center">
                                    <div className="text-3xl" aria-hidden="true">📎</div>
                                    <h3 className="mt-2 text-base font-bold">{locale === "fa" ? "پیوست رسید پرداخت" : "Attach your payment receipt"}</h3>
                                    <p className="mt-2 text-sm text-gray-300">{locale === "fa" ? "یک رسید انتقال برای مبلغ کل سبد بارگذاری کنید. همه پلن‌ها با هم بررسی می‌شوند." : "Upload one transfer receipt covering the full basket total. All plans will be reviewed together."}</p>
                                    <input ref={receiptInputRef} id="transfer-receipt" aria-label={locale === "fa" ? "انتخاب تصویر رسید پرداخت" : "Choose payment receipt image"} type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={event => onReceiptChange(event.target.files)} />
                                    <button type="button" onClick={() => receiptInputRef.current?.click()} className="mt-4 inline-flex min-h-12 items-center justify-center rounded-xl bg-cyan-400 px-6 py-3 font-bold text-black shadow-lg shadow-cyan-500/20 hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300">
                                        {locale === "fa" ? "📁 انتخاب تصویر یا فایل رسید" : "📁 Choose receipt image or PDF"}
                                    </button>
                                    <p className="mt-3 text-xs text-gray-400">{locale === "fa" ? "JPG، PNG، WebP یا PDF — حداکثر ۵ مگابایت" : "JPG, PNG, WebP or PDF — maximum 5 MB"}</p>
                                    {receipt && <p className="mt-3 break-all rounded-lg bg-green-500/10 px-3 py-2 text-sm font-medium text-green-300">✓ {locale === "fa" ? "رسیدهای انتخاب‌شده:" : "Selected receipts:"} {receipt.name}</p>}
                                    {receiptError && <p role="alert" className="mt-3 text-sm text-red-300">{receiptError}</p>}
                                    {!receipt && !receiptError && <p className="mt-3 text-xs text-amber-300">{locale === "fa" ? "پیوست رسید برای ثبت پرداخت الزامی است." : "A receipt is required before submitting payment."}</p>}
                                </div>
                                <p className="mt-4 text-sm text-gray-400">{locale === "fa" ? "مبلغ انتقال:" : "Amount to transfer:"} {valid ? payable : "—"}. {locale === "fa" ? "اطلاعات حساب مقصد باید توسط مدیر پرداخت اعلام شود." : "Bank transfer details must be provided by an authorized payment administrator."}</p>
                            </>}
                            {method === "card" && valid && units.length > 1 && <p role="status" className="mt-4 text-sm text-amber-300">{locale === "fa" ? `یک رسید برای هر ${units.length} پلن کافی است. مدیر مبلغ کل پرداخت را بررسی می‌کند.` : `One receipt covers all ${units.length} plans. The administrator will review the combined payment.`}</p>}
                            {!valid && !checking && <p role="status" className="mt-3 text-sm text-amber-300">{locale === "fa" ? "قیمت یا پلن معتبر نیست؛ سبد خرید را بررسی کنید." : "Plan or price is invalid. Check your basket."}</p>}
                            <button type="button" disabled={!canSubmit}
                                onClick={() => void pay()} className="mt-6 w-full rounded-xl bg-cyan-400 px-5 py-3 font-bold text-black disabled:cursor-not-allowed disabled:opacity-40">
                                {loading ? t("processing") : method==="crypto" ? (locale==="fa"?"مشاهده صورتحساب":"Review crypto invoice") : method === "wallet" ? (locale === "fa" ? "پرداخت از کیف پول" : "Pay with wallet") : locale === "fa" ? "ثبت رسیدها برای بررسی" : "Submit receipts for review"}
                            </button>
                            <button type="button" onClick={() => void load()} disabled={loading||!!started} className="mt-4 w-full text-sm text-cyan-400">{locale === "fa" ? "به‌روزرسانی قیمت‌ها" : "Refresh prices"}</button>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
