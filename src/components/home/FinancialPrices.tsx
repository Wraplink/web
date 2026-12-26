"use client";
import {useEffect,useState} from "react";
import {getMarketPlans,type MarketPlan} from "@/lib/api/plans";
import {formatPlanPrice} from "@/lib/plan-format";
import {CurrencyPicker} from "@/components/Finance";
import {Link} from "@/i18n/navigation";

export default function FinancialPrices({locale}:{locale:string}){
 const [plans,setPlans]=useState<MarketPlan[]>([]);
 useEffect(()=>{
  let current=true;
  getMarketPlans().then(rows=>{if(current)setPlans(rows.filter(p=>p.finance).slice(0,3))}).catch(()=>{});
  return ()=>{current=false};
 },[]);
 if(!plans.length)return null;
 return <section className="wl-wrap">
  <h2>{locale==="fa"?"قیمت پلن‌ها":"Plan pricing"}</h2>
  <CurrencyPicker plans={plans} locale={locale}/>
  <div className="wl-grid">{plans.map(plan=><article className="wl-mode" key={plan.id}>
   <h3>{plan.name}</h3><p><bdi>{formatPlanPrice(plan,locale)}</bdi></p>
   <Link href="/pricing" className="wl-link">{locale==="fa"?"مشاهده پلن‌ها":"View plans"}</Link>
  </article>)}</div>
 </section>;
}
