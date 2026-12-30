import type {Protocol} from "./proxy-endpoints";

export function v2rayConfig(
    protocol: Protocol,
    endpoint: {address: string; port: string},
    remarks: string,
    core: "v2ray" | "xray" = "v2ray",
) {
    const tls = protocol === "tls" || protocol === "https";
    const socks = protocol === "plain" || protocol === "tls";
    const server = {address: endpoint.address, port: Number(endpoint.port)};
    // v2rayNG identifies custom clipboard profiles by these three top-level sections.
    return JSON.stringify({
        remarks,
        inbounds: [{
            tag: "socks", listen: "127.0.0.1", port: 10808, protocol: "socks",
            settings: {auth: "noauth", udp: true},
        }],
        outbounds: [{
            tag: "proxy", protocol: socks ? "socks" : "http",
            settings: core === "xray" ? server : {servers: [server]},
            streamSettings: tls ? {
                network: "tcp", security: "tls",
                tlsSettings: {serverName: endpoint.address, allowInsecure: false},
            } : undefined,
        }],
        routing: {domainStrategy: "AsIs", rules: []},
    });
}
