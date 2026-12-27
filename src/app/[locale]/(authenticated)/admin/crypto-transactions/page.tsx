import {CryptoTransactions} from "@/components/admin/CryptoAdmin";
export default async function Page({params}:{params:Promise<{locale:string}>}){const {locale}=await params;return <CryptoTransactions locale={locale}/>;}
