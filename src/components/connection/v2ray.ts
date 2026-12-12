import type {Protocol} from "./proxy-endpoints";

export function v2rayConfig(
    protocol: Protocol,
    endpoint: {address: string; port: string},
    remarks: string,
    credentials: {username: string; password: string},
    legacy = false,
) {
    const tls = protocol === "tls" || protocol === "https";
    if (!credentials.username.trim() || !credentials.password) throw new Error("Missing proxy credentials");
    const socks = protocol === "plain" || protocol === "tls";
    const server = {address: endpoint.address, port: Number(endpoint.port)};
    const auth = {user: credentials.username, pass: credentials.password};
    const settings = legacy ? {servers: [{...server, users: [auth]}]} : {...server, ...auth};

    // v2rayNG identifies custom clipboard profiles by these three top-level sections.
    return JSON.stringify({
        remarks,
        inbounds: [{
            tag: "socks", listen: "127.0.0.1", port: 10808, protocol: "socks",
            settings: {auth: "noauth", udp: true},
        }],
        outbounds: [{
            tag: "proxy", protocol: socks ? "socks" : "http",
            settings,
            streamSettings: tls ? {
                network: "tcp", security: "tls",
                tlsSettings: {serverName: endpoint.address, allowInsecure: false},
            } : undefined,
        }],
        routing: {domainStrategy: "AsIs", rules: []},
    });
}
