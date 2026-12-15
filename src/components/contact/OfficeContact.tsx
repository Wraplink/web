import {useTranslations} from "next-intl";
import {Mail, MapPin, Phone, Smartphone} from "lucide-react";

const contact = {
    email: "contact@waplink.ir",
    phone: "+982177650911",
    mobile: "+989214770454",
} as const;

export default function OfficeContact() {
    const t = useTranslations("OfficeContact");
    const items = [
        {label: t("addressLabel"), value: t("address"), icon: MapPin},
        {label: t("phone"), value: "+98 21 7765 0911", href: `tel:${contact.phone}`, icon: Phone},
        {label: t("mobile"), value: "+98 921 477 0454", href: `tel:${contact.mobile}`, icon: Smartphone},
        {label: t("email"), value: contact.email, href: `mailto:${contact.email}`, icon: Mail},
    ];
    return (
        <address className="not-italic space-y-4 text-sm text-gray-300">
            {items.map(({label, value, href, icon: Icon}) => (
                <div key={label} className="flex items-start gap-3">
                    <Icon aria-hidden="true" size={18} className="mt-1 shrink-0 text-cyan-400"/>
                    <div className="min-w-0">
                        <div className="font-semibold">{label}</div>
                        {href ? <a dir="ltr" className="inline-block break-all hover:text-cyan-300 focus-visible:underline" href={href}>{value}</a> : <p className="leading-7">{value}</p>}
                    </div>
                </div>
            ))}
        </address>
    );
}
