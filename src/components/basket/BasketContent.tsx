"use client";
import {listPaymentMethods} from "@/lib/api/paymentCards";
import {CurrencyPicker, Breakdown, useCardQuote, useSubtotal} from "@/components/Finance";
import {formatMinor} from "@/lib/money";
import {useBasket} from "@/hooks/useBasket";

import {useEffect, useMemo, useState} from "react";

import {
    ShoppingBag,
    Minus,
    Plus,
    Trash2,
    ArrowRight,
    CreditCard,
} from "lucide-react";

import {quoteBasketDiscount,type DiscountQuote} from "@/lib/api/checkout";
import {useTranslations} from "next-intl";

import {Link, usePathname} from "@/i18n/navigation";
import {getMarketPlans, type MarketPlan} from "@/lib/api/plans";

import {
    updateBasketQuantity,
    removeBasketItem,
    clearBasket,
} from "@/lib/basket";

type Props = {
    locale: string;
};

export default function BasketContent({
                                          locale,
                                      }: Props) {
    const t = useTranslations("BasketPage");
    const inUserZone = usePathname().startsWith("/user/");

    const {items, loaded} = useBasket();

    const [discountCode,setDiscountCode]=useState("");
    const [discount,setDiscount]=useState<DiscountQuote|null>(null);
    const [discountError,setDiscountError]=useState("");
    const [applying,setApplying]=useState(false);
    const tr=(en:string,fa:string)=>locale==="fa"?fa:en;
    const [cryptoCurrency,setCryptoCurrency]=useState("");
    const [plans, setPlans] = useState<MarketPlan[]>([]);
    const [error, setError] = useState("");
    const [validating, setValidating] = useState(true);

    useEffect(() => {
        listPaymentMethods().then(m=>setCryptoCurrency(m.crypto?m.cryptoCurrency??"":"")).catch(()=>setCryptoCurrency(""));
        getMarketPlans().then(setPlans).catch(() => setError("Unable to verify current plan prices. Please retry before checkout.")).finally(() => setValidating(false));
    }, []);

    const refreshBasket = () => {
        setDiscount(null);setDiscountError("");sessionStorage.removeItem("wraplink_basket_discount");
    };

    const verifiedItems = useMemo(() => items.map(item => {
        const plan = plans.find(p => p.code === item.id);
        return plan ? {...item, name: plan.name, price: plan.priceMinor, currency: plan.currency} : {...item, currency: ""};
    }), [items, plans]);
    const valid = !validating && !error && verifiedItems.every(item => Boolean(item.currency)&&Number.isInteger(item.quantity)&&item.quantity>0&&item.quantity<=100);
    const currency = verifiedItems[0]?.currency ?? "";
    const sameCurrency = verifiedItems.every(item => item.currency === currency);
    const money = (amount?: number|string) => currency&&amount!==undefined ? formatMinor(amount, currency, locale,plans.find(p=>p.finance)?.finance?.decimals) : "—";

    const configured=plans.some(p=>p.finance);
    const codes=verifiedItems.flatMap(item=>Array.from({length:Math.min(item.quantity,100)},()=>item.id));
    const financial=useCardQuote(codes,currency,discount?.code??"",configured&&valid&&sameCurrency);
    const preview=useSubtotal(codes,currency,valid&&sameCurrency);
    const subtotal=preview?.subtotal;

    const totalItems = useMemo(
        () =>
            items.reduce(
                (sum, item) =>
                    sum + item.quantity,
                0
            ),
        [items]
    );

    const applyDiscount=async()=>{
      if(applying||!valid||totalItems!==1||!discountCode.trim())return;
      setApplying(true);setDiscountError("");setDiscount(null);sessionStorage.removeItem("wraplink_basket_discount");
      try{const q=await quoteBasketDiscount(verifiedItems[0].id,discountCode.trim(),plans.find(p=>p.code===verifiedItems[0].id)?.finance?.currency);setDiscount(q);sessionStorage.setItem("wraplink_basket_discount",JSON.stringify({planCode:verifiedItems[0].id,code:q.code}));}
      catch(e){setDiscountError((e as {response?:{status?:number}}).response?.status===401?tr("Sign in to apply a discount.","برای اعمال تخفیف وارد حساب شوید."):tr("Discount unavailable or invalid.","کد تخفیف نامعتبر یا غیرقابل استفاده است."));}
      finally{setApplying(false)}
    };
    if (!loaded) {
        return (
            <section className="min-h-screen px-6 py-12">
                <div className="mx-auto max-w-7xl">
                    <div className="animate-pulse text-gray-500">
                        Loading basket...
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section className="min-h-screen px-6 py-12">
            <CurrencyPicker plans={plans} locale={locale}/>

            <div className="mx-auto max-w-7xl">

                {/* Header */}

                <div className="mb-10 flex items-center gap-4">

                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-400/10">
                        <ShoppingBag
                            size={28}
                            className="text-cyan-400"
                        />
                    </div>

                    <div>

                        <h1 className="text-4xl font-black">
                            {t("title")}
                        </h1>

                        <p className="mt-2 text-gray-400">
                            {t("subtitle")}
                        </p>

                    </div>

                </div>

                {error && <div role="alert" className="mb-6 rounded-xl border border-red-400/30 p-4 text-red-300">{error} <button className="ml-3 underline" onClick={() => {setValidating(true); setError(""); getMarketPlans().then(setPlans).catch(() => setError("Unable to verify plan prices")).finally(() => setValidating(false));}}>Retry</button></div>}
                {items.length === 0 ? (

                    <div className="rounded-3xl border border-white/10 bg-white/5 py-20 text-center backdrop-blur-xl">

                        <ShoppingBag
                            size={44}
                            className="mx-auto text-gray-500"
                        />

                        <h2 className="mt-6 text-2xl font-bold">
                            {t("empty.title")}
                        </h2>

                        <p className="mx-auto mt-3 max-w-md text-gray-400">
                            {t("empty.description")}
                        </p>

                        <Link
                            href={inUserZone ? "/user/market" : "/market"}
                            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-6 py-3 font-bold text-black transition hover:scale-105"
                        >
                            {t("empty.button")}

                            <ArrowRight
                                size={18}
                            />
                        </Link>

                    </div>

                ) : (

                    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">

                        {/* Basket Items */}

                        <div className="space-y-4">

                            <div className="flex items-center justify-between">

                                <span className="text-sm text-gray-400">
                                    {totalItems} {t("items")}
                                </span>

                                <button
                                    type="button"
                                    disabled={applying}
                                    onClick={() => {
                                        clearBasket();
                                        refreshBasket();
                                    }}
                                    className="text-sm text-red-400 hover:text-red-300"
                                >
                                    {t("clear")}
                                </button>

                            </div>

                            {verifiedItems.map((item) => (

                                <div
                                    key={item.id}
                                    className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl"
                                >

                                    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">

                                        <div className="flex items-center gap-4">

                                            <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-cyan-400/20 bg-cyan-400/10">
                                                <ShoppingBag
                                                    className="text-cyan-400"
                                                    size={22}
                                                />
                                            </div>

                                            <div>

                                                <h3 className="font-bold">
                                                    {item.name}
                                                </h3>

                                                <p className="mt-1 text-sm text-gray-500">
                                                    {item.category}
                                                </p>

                                                <p className="mt-1 text-sm text-cyan-400">
                                                    {money(item.price)}
                                                </p>

                                            </div>

                                        </div>

                                        <div className="flex items-center gap-4">

                                            <div className="flex items-center rounded-xl border border-white/10 bg-black/20">

                                                <button
                                                    type="button"
                                                    disabled={applying}
                                                    onClick={() => {
                                                        updateBasketQuantity(
                                                            item.id,
                                                            item.quantity - 1
                                                        );
                                                        refreshBasket();
                                                    }}
                                                    className="p-2 text-gray-400 hover:text-cyan-400"
                                                >
                                                    <Minus size={16}/>
                                                </button>

                                                <span className="w-10 text-center font-bold">
                                                    {item.quantity}
                                                </span>

                                                <button
                                                    type="button"
                                                    disabled={applying}
                                                    onClick={() => {
                                                        updateBasketQuantity(
                                                            item.id,
                                                            item.quantity + 1
                                                        );
                                                        refreshBasket();
                                                    }}
                                                    className="p-2 text-gray-400 hover:text-cyan-400"
                                                >
                                                    <Plus size={16}/>
                                                </button>

                                            </div>

                                            <div className="min-w-20 text-right font-bold">
                                                {money(preview?.lines[item.id])}
                                            </div>

                                            <button
                                                type="button"
                                                disabled={applying}
                                                onClick={() => {
                                                    removeBasketItem(item.id);
                                                    refreshBasket();
                                                }}
                                                className="rounded-lg p-2 text-gray-500 hover:bg-red-400/10 hover:text-red-400"
                                            >
                                                <Trash2 size={18}/>
                                            </button>

                                        </div>

                                    </div>

                                </div>

                            ))}

                        </div>

                        {/* Summary */}

                        <div className="h-fit rounded-3xl border border-cyan-400/20 bg-white/5 p-6 backdrop-blur-xl">

                            <h2 className="text-xl font-bold">
                                {t("summary.title")}
                            </h2>

                            <div className="mt-6 space-y-4">

                                <div className="flex justify-between text-gray-400">
                                    <span>{t("summary.subtotal")}</span>

                                    <span className="text-white">
                                        {money(subtotal)}
                                    </span>
                                </div>

                                <div className="space-y-2">
                                  <label htmlFor="basket-discount" className="text-sm">{tr("Discount code","کد تخفیف")}</label>
                                  <div className="flex gap-2"><input id="basket-discount" dir="ltr" disabled={applying||!!discount} value={discountCode} onChange={e=>setDiscountCode(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/20 bg-black/20 p-2" placeholder={tr("Enter code","کد تخفیف")}/><button type="button" disabled={applying||!valid||totalItems!==1||!discountCode.trim()} onClick={()=>{if(discount){setDiscount(null);setDiscountCode("");sessionStorage.removeItem("wraplink_basket_discount")}else void applyDiscount()}} className="rounded-lg border border-cyan-400/40 px-3 text-cyan-400 disabled:opacity-40">{discount?tr("Remove","حذف"):applying?tr("Checking…","بررسی…"):tr("Apply","اعمال")}</button></div>
                                  {totalItems!==1&&<p className="text-xs text-gray-400">{tr("Discounts currently support one plan per checkout.","تخفیف فعلاً برای خرید تک‌پلن قابل استفاده است.")}</p>}
                                  {discountError&&<p role="alert" className="text-sm text-red-300">{discountError}</p>}
                                  {discount&&<p role="status" className="text-sm text-green-300">{tr("Discount applied — card payment only.","تخفیف اعمال شد — فقط پرداخت کارت به کارت.")}</p>}
                                </div>
                                <div className="flex justify-between text-gray-400">
                                    <span>{t("summary.discount")}</span>

                                    <span>{money(discount?.discountMinor??0)}</span>
                                </div>

                                <div className="border-t border-white/10 pt-4">

                                    <div className="flex justify-between">

                                        <span className="font-semibold">
                                            {t("summary.total")}
                                        </span>

                                        <span className="text-2xl font-black text-cyan-400">
                                            {configured?(financial.quote?formatMinor(financial.quote.total,currency,locale,plans.find(p=>p.finance)?.finance?.decimals):"—"):money(discount?.payableMinor??subtotal)}
                                        </span>

                                    </div>

                                </div>

                            </div>

                            {(!valid || !sameCurrency) && <p role="status" className="mt-4 text-sm text-amber-300">{validating ? "Verifying prices…" : "Checkout unavailable: invalid plans or mixed currencies."}</p>}
                            {financial.quote&&<Breakdown quote={financial.quote} locale={locale} precision={plans.find(p=>p.finance)?.finance?.decimals}/>}
                            {financial.failed&&<button type="button" onClick={financial.retry}>{tr("Sign in to verify the payable amount or retry.","برای بررسی مبلغ وارد شوید یا دوباره تلاش کنید.")}</button>}
                            <Link
                                aria-disabled={applying || !valid || !sameCurrency}
                                onClick={(event) => {if (applying || !valid || !sameCurrency) event.preventDefault();}}
                                href="/checkout"
                                className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 font-bold text-black transition hover:scale-[1.02]"
                            >
                                <CreditCard size={19}/>

                                {t("checkout")}
                                {configured&&cryptoCurrency===currency&&totalItems===1&&<small className="block">{tr("USDT on TRON available at checkout","پرداخت تتر روی ترون در تسویه حساب")}</small>}
                            </Link>

                            <Link
                                href={inUserZone ? "/user/market" : "/market"}
                                className="mt-3 flex w-full justify-center rounded-xl border border-white/10 py-3 text-sm text-gray-300 transition hover:border-cyan-400 hover:text-cyan-400"
                            >
                                {t("continueShopping")}
                            </Link>

                        </div>

                    </div>

                )}

            </div>

        </section>
    );
}