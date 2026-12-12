export type ProxyNode = {
    id: string;
    region: string;
    online: boolean;
    host?: string;
    publicIpv4?: string;
    httpPort?: number;
    httpReady?: boolean;
    socks5Port?: number;
    socks5Ready?: boolean;
    socks5UdpReady?: boolean;
    socksPort?: number;
    socksReady?: boolean;
    httpsPort?: number;
    httpsReady?: boolean;
};

export const protocols = ["http", "plain", "tls", "https"] as const;
export type Protocol = typeof protocols[number];

export function endpoint(node: ProxyNode, protocol: Protocol) {
    const options = {
        http: [node.publicIpv4, node.httpPort, node.httpReady],
        plain: [node.publicIpv4, node.socks5Port, node.socks5Ready],
        tls: [node.host, node.socksPort, node.socksReady !== false],
        https: [node.host, node.httpsPort, node.httpsReady !== false],
    } as const;
    const [host, number, available] = options[protocol];
    if (!node.online || !available || !host?.trim() || !number || !Number.isInteger(number) || number < 1 || number > 65535) return null;
    return {address: host.trim(), port: String(number)};
}

export function regionName(region: string, names: Intl.DisplayNames) {
    const code = region.trim().split(/[-_]/)[0].toUpperCase();
    if (!/^([A-Z]{2}|[0-9]{3})$/.test(code)) return region;
    return names.of(code === "EU" ? "150" : code) || region;
}
