export type Certificate = {
    id: string;
    title: string;
    description: string;
    logoUrl: string;
    verificationUrl: string;
    code?: string;
    enabled: boolean;
    order: number;
    mode: "external" | "dialog" | "iframe";
};

const code = "b0lrfdaOPi08efvaT6GTIYqdWevON3KK";
const query = `id=9309351&Code=${code}`;

export const certificates: readonly Certificate[] = [
    {
        id: "enamad",
        title: "enamadTitle",
        description: "enamadDescription",
        logoUrl: `https://trustseal.enamad.ir/logo.aspx?${query}`,
        verificationUrl: `https://trustseal.enamad.ir/?${query}`,
        code,
        enabled: true,
        order: 10,
        // Keep verification external until the issuer confirms framing is permitted.
        mode: "dialog",
    },
];

export function visibleCertificates(entries: readonly Certificate[]) {
    return entries.filter(entry => entry.enabled).sort((a, b) => a.order - b.order);
}
