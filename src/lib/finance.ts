import {apiClient,getAccessToken} from "@/lib/api/client";
import type {MarketPlan} from "@/lib/api/plans";
export type Price={code:string;currency:string;minor:string;default:boolean;decimals:number;format:string;symbol:string;nameEn:string;nameFa:string};
type Catalog={active:boolean;prices:Price[]};
export type Quote={id:string;amount:string;fee:string;tax:string;discount:string;currency:string;total:string;expires:string;inclusive:boolean};
export const currencyKey="wraplink_currency";
export async function pricedPlans(plans:MarketPlan[]):Promise<MarketPlan[]>{
    const {data}=await apiClient.get<Catalog>("/api/v1/finance/catalog");
    if(!data.active)return plans;
    let preferred:string|null=null;
    try{preferred=localStorage.getItem(currencyKey)}catch{/* Restricted storage uses the system default. */}
    if(getAccessToken()){
        const {data:account}=await apiClient.get<{currency:string}>("/api/v1/me/finance/preference");
        preferred=account.currency||preferred;
    }
    const choices=Array.from(new Set(data.prices.map(p=>p.currency)));
    const selected=preferred&&choices.includes(preferred)?preferred:choices[0];
    return plans.flatMap((plan):MarketPlan[]=>{
        if(plan.priceMinor===0)return [plan];
        const price=data.prices.find(p=>p.code===plan.code&&p.currency===selected);
        if(!price||!Number.isSafeInteger(Number(price.minor)))return [];
        return [{...plan,priceMinor:Number(price.minor),currency:price.currency,finance:price,choices}];
    });
}
export async function cardQuote(codes:string[],currency:string,discount:string){
    const {data}=await apiClient.post<Quote>("/api/v1/me/checkout/finance",{codes,currency,discount});
    if(data.currency!==currency||!data.id||!/^\d+$/.test(data.total))throw Error("Invalid payment quote");
    return data;
}
