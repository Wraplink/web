import test from "node:test";
import assert from "node:assert/strict";
import {endpoint, protocols, regionName} from "../src/components/connection/proxy-endpoints.ts";

const node = {
    online: true, host: "edge.example.invalid", publicIpv4: "192.0.2.1",
    httpReady: true, httpPort: 8080, socks5Ready: true, socks5Port: 1081,
    socksPort: 1080, httpsPort: 8443,
};

test("offline and incomplete nodes never yield copyable values", () => {
    for (const protocol of protocols) {
        assert.equal(endpoint({...node, online: false}, protocol), null);
        assert.equal(endpoint({...node, publicIpv4: "", host: " "}, protocol), null);
        assert.equal(endpoint({...node, httpPort: 0, socks5Port: -1, socksPort: 65536, httpsPort: 1.5}, protocol), null);
    }
});

test("readiness is independent for each listener", () => {
    const partial = {...node, httpReady: false, socks5Ready: false};
    assert.equal(endpoint(partial, "http"), null);
    assert.equal(endpoint(partial, "plain"), null);
    assert.deepEqual(endpoint(partial, "tls"), {address: node.host, port: "1080"});
    assert.deepEqual(endpoint(partial, "https"), {address: node.host, port: "8443"});
    assert.equal(endpoint({...node, httpsReady: false}, "https"), null);
    assert.equal(endpoint({...node, socksReady: false}, "tls"), null);
});

test("region display follows locale and preserves named locations", () => {
    const names = new Intl.DisplayNames("en", {type:"region"});
    assert.equal(regionName("ca-east", names), "Canada");
    assert.equal(regionName("eu", names), "Europe");
    assert.equal(regionName("Frankfurt", names), "Frankfurt");
    assert.equal(regionName("ca", new Intl.DisplayNames("fa", {type:"region"})), "کانادا");
});
