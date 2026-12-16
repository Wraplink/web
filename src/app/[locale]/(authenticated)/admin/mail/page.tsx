import MailCenter from "@/components/admin/MailCenter";
export default async function Page({params}:{params:Promise<{locale:string}>}){const {locale}=await params;return <MailCenter locale={locale}/>;}
