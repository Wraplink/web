import {devices, expect, test, type Page} from "@playwright/test";
import {themes} from "../../src/lib/themes";

const sessionID = "9a7a5aaa-1c1c-4600-9103-8dbceac64ca7";
const commandID = "04811c53-939c-4c97-81ce-234df39ed41d";
const clientIp = "203.0.113.15";
const active = {
    id: sessionID, agentId: "fra-edge-1", region: "Frankfurt", protocol: "tcp", clientIp,
    connectedAt: "2026-12-09T12:15:00Z", lastHeartbeat: "2026-12-09T12:24:30Z",
    status: "online", canDisconnect: true, uploadBytes: 120_000, downloadBytes: 2_000_000, pendingCommandId: null,
};
const sample = {at: "2026-12-09T12:00:00Z", count: 2, observations: 10};
const confirmedZero = {at: "2026-12-09T12:05:00Z", count: 0, observations: 10};
const missing = {at: "2026-12-09T12:10:00Z", count: null, observations: 0};
const anotherSample = {at: "2026-12-09T12:15:00Z", count: 1, observations: 10};
const history = {points: [sample, confirmedZero, missing, anotherSample], peak: 2, average: 1, bucketSeconds: 300};

function deferred() {
    let release!: () => void;
    const promise = new Promise<void>((resolve) => { release = resolve; });
    return {promise, release};
}

async function intercept(page: Page, initiallyConnected = true) {
    const state = {
        usedBytes: 0, unlimitedBandwidth: false,
        network: {ip: "8.8.4.4", name: "Home", description: "Gaming network"}, failMetadata: false,
        connected: initiallyConnected, mode: "gaming", modeWrites: [] as string[], failMode: false, holdMode: Promise.resolve(), ready: true, sse: 1, requests: [] as string[],
        sessionOnline: initiallyConnected, postCount: 0, activationCount: 0,
        requestedIps: [] as (string | undefined)[],
        extraNetworks: [] as {ip: string; name: string; description: string}[],
        commandStatus: "pending", failHistory: false, holdHistory: Promise.resolve(),
        holdActivation: Promise.resolve(), holdDeactivation: Promise.resolve(), approvalRequired: false,
    };
    await page.route("**/api/v1/**", async (route) => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        const leaf = url.pathname.split("/").filter(Boolean).at(-1);
        if (leaf === "session-stream") {
            const status = {onlineSessions: state.sessionOnline ? state.sse : 0, lastAdminDisconnectAt: null};
            return route.fulfill({contentType: "text/event-stream", body: `data: ${JSON.stringify(status)}\n\n`});
        }
        const json = (body: object, status = 200) => route.fulfill({status, json: body});
        switch (leaf) {
            case "refresh": return json({accessToken: "browser-test-token"});
            case "me": return url.pathname.includes("/admin/")
                ? json({permissions: []})
                : json({id: "test-user", full_name: "Test User", email: "test@example.invalid"});
            case "mode":
                if (method === "PUT") {
                    const {mode} = route.request().postDataJSON();
                    state.modeWrites.push(mode);
                    await state.holdMode;
                    if (state.failMode) return json({error: "Mode unavailable"}, 409);
                    state.mode = mode;
                }
                return json({mode: state.mode});
            case "dashboard": return json({
                wallet: {currency: "USD", balanceMinor: 0},
                access: {status: "active", planCode: "starter", dataLimitBytes: 102400, usedBytes: state.usedBytes, unlimitedBandwidth: state.unlimitedBandwidth, remainingBytes: 102400 - state.usedBytes, connection: {dnsServers: ["192.0.2.53"]}},
                entitlement: state.connected ? {status: "active", clientIp} : null,
                recentPayments: [],
            });
            case "entitlement":
                if (method === "POST") {
                    state.activationCount++;
                    state.requestedIps.push(route.request().postDataJSON()?.clientIp);
                    await state.holdActivation;
                    if (state.approvalRequired) return json({code: "CLIENT_IP_MISMATCH"}, 409);
                    state.connected = true;
                }
                if (method === "DELETE") {
                    await state.holdDeactivation;
                    state.connected = false;
                    return json({});
                }
                return state.connected ? json({status: "active", clientIp, planCode: "starter", remainingBytes: 102400, expiresAt: "2027-01-09T00:00:00Z"}) : json({}, 404);
            case "access": return json({
                status: "active", dnsRegistryReady: state.ready, planCode: "starter", usedBytes: state.usedBytes, unlimitedBandwidth: state.unlimitedBandwidth, remainingBytes: 102400 - state.usedBytes,
                readiness: {agentReady: state.ready, sniReady: state.ready, routeReady: state.ready},
                connection: {dnsServers: ["192.0.2.53", "198.51.100.53"]},
            });
            case "saved-ips": {
                if (method === "PATCH") {
                    if (state.failMetadata) return json({}, 503);
                    const payload = route.request().postDataJSON();
                    expect(payload.ip).toBe(state.network.ip);
                    state.network = {...state.network, ...payload};
                    return route.fulfill({status: 204});
                }
                const networks = [{ip: clientIp, name: "", description: ""}, state.network, ...state.extraNetworks];
                return json({ips: networks.map(network => network.ip), detectedIp: clientIp, networks});
            }
            case "ip-approvals": return json({id: "c77f3596-bd5a-4173-b312-ff92864ae160", expiresAt: "2099-12-09T12:15:00Z"});
            case "nodes": return json([]);
            case "events": return json({events: [{id: "event1", type: "success", title: "Connection activated", time: sample.at}]});
            case "sessions": return json({items: state.sessionOnline ? [active] : [], truncated: false});
            case "session-history": {
                const range = url.searchParams.get("range");
                state.requests.push(range ?? "");
                await state.holdHistory;
                if (state.failHistory) return json({}, 503);
                if (range === "7d") return json({...history, points: [missing], peak: null, average: null});
                if (range === "30d") return json({...history, points: [confirmedZero, missing], peak: 0, average: 0});
                return json(history);
            }
            case "disconnect":
                expect(route.request().headers()["idempotency-key"]).toMatch(/^[a-f0-9-]{36}$/);
                state.postCount++;
                return json({commandId: commandID, status: "pending"}, 202);
            case commandID: return json({commandId: commandID, status: state.commandStatus});
            default: return json({});
        }
    });
    return state;
}

test("updates live count and distinguishes history loading, errors, zero and missing observations", async ({page}) => {
    const state = await intercept(page);
    const hold = deferred();
    state.holdHistory = hold.promise;
    await page.goto("/en/connection");
    await expect(page.getByText("Loading session history…")).toBeVisible();
    await expect(page.getByRole("heading", {name: "Connected", exact: true})).toBeVisible();
    await expect.poll(() => state.requests).toEqual(["24h"]);
    hold.release();
    const chart = page.getByRole("region", {name: "Session activity"});
    const slider = chart.getByRole("slider");
    await slider.focus();
    await slider.press("Home");
    await expect(slider).toHaveAttribute("aria-valuetext", /2 active at peak/);
    await slider.press("ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuetext", /0 active at peak/);
    await slider.press("ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuetext", /No observation/);
    if (process.env.CONNECTION_SCREENSHOTS) {
        await page.screenshot({path: `${process.env.CONNECTION_SCREENSHOTS}/connection-en-desktop.png`, fullPage: true, style: "nextjs-portal { display: none; }"});
    }

    state.sse = 2;
    await expect(chart.getByText("Active now").locator("..").getByText("2", {exact: true})).toBeVisible();
    await chart.getByRole("button", {name: "7 days"}).click();
    await expect(chart.getByText("No observations in this time range.")).toBeVisible();
    state.failHistory = true;
    await chart.getByRole("button", {name: "30 days"}).click();
    await expect(chart.getByRole("alert")).toContainText("Could not load session history.");
    state.failHistory = false;
    await chart.getByRole("button", {name: "Retry"}).click();
    await expect(chart.getByText("Peak", {exact: true}).locator("..").getByText("0", {exact: true})).toBeVisible();
    await expect(chart.getByRole("slider")).toBeVisible();
    expect(state.requests).toEqual(["24h", "7d", "30d", "30d"]);
});

test("confirms disconnect, handles a failed attempt and refreshes after acknowledgement", async ({page}) => {
    const state = await intercept(page);
    await page.goto("/en/connection");
    const list = page.getByRole("region", {name: "Active sessions"});
    const button = list.getByRole("button", {name: "Disconnect session on fra-edge-1"});
    await button.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", {name: "Cancel"})).toBeFocused();
    await dialog.getByRole("button", {name: "Cancel"}).click();
    expect(state.postCount).toBe(0);
    await button.click();
    await dialog.getByRole("button", {name: "Disconnect session", exact: true}).click();
    await expect(list.getByRole("status")).toContainText("Disconnect pending");
    state.commandStatus = "failed";
    await expect(list.getByText("The edge could not disconnect this session.")).toBeVisible();
    await button.click();
    state.commandStatus = "pending";
    await dialog.getByRole("button", {name: "Disconnect session", exact: true}).click();
    await expect(list.getByRole("status")).toContainText("Disconnect pending");
    state.commandStatus = "succeeded";
    state.sessionOnline = false;
    await expect(list.getByText("Session disconnected.")).toBeVisible();
    await expect(list.getByText("There are no active sessions.")).toBeVisible();
    await expect(page.getByRole("heading", {name: "Access provisioned · no active sessions"})).toBeVisible();
    expect(state.postCount).toBe(2);
});

test("preserves IP approval, activation and deactivation transitions", async ({page}) => {
    const state = await intercept(page, false);
    await page.goto("/en/connection");
    await expect(page.getByRole("heading", {name: "Disconnected", exact: true})).toBeVisible();
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(clientIp).first()).toBeVisible();
    await dialog.getByRole("radio", {name: "Use another IP address"}).check();
    await dialog.locator("#connection-ip").fill(clientIp);
    state.approvalRequired = true;
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog.locator("#ip-approval-link")).toHaveValue(/#approve-ip=/);
    const connect = deferred();
    state.holdActivation = connect.promise;
    state.approvalRequired = false;
    await dialog.locator('button[type="submit"]').click();
    await expect(page.locator("main h2", {hasText: "Connecting…"})).toBeVisible();
    connect.release();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("heading", {name: "Access provisioned · no active sessions"})).toBeVisible();
    const disconnect = deferred();
    state.holdDeactivation = disconnect.promise;
    await page.getByRole("button", {name: "Disconnect service", exact: true}).click();
    await expect(page.getByRole("heading", {name: "Disconnecting…", exact: true})).toBeVisible();
    disconnect.release();
    await expect(page.getByRole("heading", {name: "Disconnected", exact: true})).toBeVisible();
    expect(state.activationCount).toBe(2);
});

test("renders Persian RTL in a narrow, reduced-motion viewport", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.emulateMedia({reducedMotion: "reduce"});
    await page.addInitScript(() => localStorage.setItem("wraplink-theme", "arctic-frost"));
    const state = await intercept(page);
    state.ready = false;
    await page.goto("/connection");
    await expect(page.locator(".connection-page")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", {name: "آمادگی محدود"})).toBeVisible();
    await expect(page.getByRole("heading", {name: "فعالیت نشست‌ها"})).toBeVisible();
    await expect(page.getByRole("heading", {name: "نشست‌های فعال"})).toBeVisible();
    await expect(page.getByRole("slider")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    if (process.env.CONNECTION_SCREENSHOTS) {
        await page.screenshot({path: `${process.env.CONNECTION_SCREENSHOTS}/connection-fa-mobile.png`, fullPage: true, style: "nextjs-portal { display: none; }"});
    }
});

test("confirms the Proxy IP and displays credential-free PS5 settings", async ({page}) => {
    const state = await intercept(page, false);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.route("**/api/v1/me/proxy/nodes", (route) => route.fulfill({json: [
        {id: "proxy-fra", host: "proxy-fra.example.invalid", publicIpv4: "1.1.1.1", httpPort: 8080, httpReady: true, socksPort: 1080, httpsPort: 8443, region: "Frankfurt", online: true},
        {id: "proxy-ams", host: "proxy-ams.example.invalid", publicIpv4: "8.8.8.8", socks5Ready: true, socks5UdpReady: true, socks5Port: 1081, httpPort: 8081, httpReady: true, socksPort: 1080, httpsPort: 8443, region: "Amsterdam", online: true},
    ]}));
    await page.goto("/en/connection");
    await page.getByRole("button", {name: /^Proxy/}).click();
    await expect(page.getByRole("combobox", {name: "Protocol"})).toHaveValue("http");
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(clientIp, {exact: true})).toBeVisible();
    expect(state.activationCount).toBe(0);
    await dialog.getByRole("button", {name: "Connect to current network"}).click();
    await expect(page.getByRole("button", {name: "Disconnect service", exact: true})).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", {name:"Setup Guide"}).click();
    await expect(dialog.getByText("PS5 setup")).toBeVisible();
    await expect(dialog).toContainText("No username or password is required.");
    await expect(dialog).toContainText("does not tunnel UDP");
    await page.keyboard.press("Escape");
    const panel = page.locator("#proxy");
    const editor = panel.getByRole("combobox", {name: "Server location"});
    await expect(editor).toHaveValue("proxy-fra");
    await editor.selectOption("proxy-ams");
    await page.getByRole("button", {name: "Copy server address"}).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("8.8.8.8");
    await page.getByRole("button", {name: "Copy port"}).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("8081");
    const protocol = panel.getByRole("combobox", {name:"Protocol"});
    for (const [id, port] of [["plain","1081"], ["tls","1080"], ["https","8443"], ["http","8081"]]) {
        await protocol.selectOption(id);
        await expect(panel.locator("dd")).toHaveCount(2);
        await expect(panel.locator("dd").last()).toHaveText(port);
        await expect(editor).toHaveValue("proxy-ams");
        if (id === "plain") {
            await panel.getByText("Setup Guide").click();
            await expect(dialog).toContainText("UDP requires an authorized client IP");
            await page.keyboard.press("Escape");
        }
    }
    await protocol.selectOption("tls");
    await page.reload();
    await expect(protocol).toHaveValue("tls");
    await expect(editor).toHaveValue("proxy-ams");
    await expect(panel.locator("dd").first()).toHaveText("proxy-ams.example.invalid");
    await expect(page.getByText(clientIp, {exact: true}).first()).toBeVisible();
    expect(state.activationCount).toBe(1);
    await page.getByRole("button", {name: "Disconnect service", exact: true}).click();
    await expect(page.getByRole("button", {name: "Connect Now", exact: true})).toBeVisible();
});

test("saved networks are selectable without manual IP entry", async ({page}) => {
    await intercept(page, false);
    await page.goto("/en/connection");
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Home", {exact: true})).toBeVisible();
    await expect(dialog.getByText("Gaming network", {exact: true})).toBeVisible();
    await dialog.getByRole("radio", {name: /Home/}).check();
    await expect(dialog.getByRole("radio", {name: /Home/})).toBeChecked();
    await expect(dialog.locator("#connection-ip")).toHaveCount(0);
    await expect(dialog.locator('button[type="submit"]')).toBeEnabled();
});

test("edits saved network metadata, handles failure and reloads persisted details", async ({page}) => {
    const state = await intercept(page, false);
    await page.goto("/en/connection");
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Home", {exact: true})).toBeVisible();
    await dialog.getByRole("button", {name: "Manage saved networks"}).click();
    await dialog.getByRole("button", {name: "Edit", exact: true}).last().click();
    await dialog.getByLabel("Network name (optional)").fill("Office");
    await dialog.getByLabel("Description (optional)").fill("Development");
    state.failMetadata = true;
    await dialog.getByRole("button", {name: "Save details"}).click();
    await expect(dialog.getByRole("alert")).toContainText("Could not save network details");
    state.failMetadata = false;
    await dialog.getByRole("button", {name: "Save details"}).click();
    await expect(dialog.getByText("Office", {exact: true})).toBeVisible();
    expect(state.network.description).toBe("Development");
    await page.reload();
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    await expect(page.getByRole("dialog").getByText("Office", {exact: true})).toBeVisible();
});

test("dashboard switches account mode without activating a disconnected user", async ({page}) => {
    const state = await intercept(page, false);
    await page.goto("/en/dashboard");
    const group = page.getByRole("group", {name: "Connection mode"});
    const gaming = group.getByRole("button", {name: "Gaming"});
    const developer = group.getByRole("button", {name: "Developer"});
    await expect(gaming).toHaveAttribute("aria-pressed", "true");
    const proxy = group.getByRole("button", {name: "Proxy"});
    await expect(proxy).toBeEnabled();
    const hold = deferred();
    state.holdMode = hold.promise;
    await developer.click();
    await expect(gaming).toBeDisabled();
    await expect(group).toHaveAttribute("aria-busy", "true");
    hold.release();
    await expect(developer).toHaveAttribute("aria-pressed", "true");
    await expect(group.getByRole("status")).toContainText("Connection mode updated.");
    expect(state.modeWrites).toEqual(["developer"]);
    expect(state.activationCount).toBe(0);
    await page.reload();
    await expect(developer).toHaveAttribute("aria-pressed", "true");
    await proxy.click();
    await expect(proxy).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#proxy p").filter({hasText:"No server available"})).toBeVisible();
    expect(state.modeWrites).toEqual(["developer", "proxy"]);
    expect(state.activationCount).toBe(0);
    await page.reload();
    await expect(proxy).toHaveAttribute("aria-pressed", "true");
});

test("dashboard power button authorizes and revokes the Proxy IP", async ({page}) => {
    const state = await intercept(page, false);
    await page.route("**/api/v1/me/proxy/nodes", route => route.fulfill({json: [{id:"proxy-test",region:"ca",online:true,httpReady:true,httpPort:8080,publicIpv4:"192.0.2.1"}]}));
    await page.goto("/en/dashboard");
    await page.getByRole("group", {name: "Connection mode"}).getByRole("button", {name: "Proxy"}).click();
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(clientIp, {exact: true})).toBeVisible();
    expect(state.activationCount).toBe(0);
    const activation = page.waitForRequest(request => request.method() === "POST" && request.url().includes("/network/entitlement"));
    await dialog.getByRole("button", {name: "Connect to current network"}).click();
    expect(new URL((await activation).url()).searchParams.get("proxyNode")).toBe("proxy-test");
    await expect(page.getByText("Authorized public IP", {exact: true})).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(state.activationCount).toBe(1);
    await page.getByRole("button", {name: "Disconnect service"}).click();
    await expect(page.getByRole("button", {name: "Connect Now", exact: true})).toBeVisible();
});

test("dashboard submits only the chosen saved network in Gaming mode", async ({page}) => {
    const state = await intercept(page, false);
    state.extraNetworks.push({ip: "9.9.9.9", name: "Office", description: ""});
    await page.goto("/en/dashboard");
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("radio", {name: /Home/})).toBeVisible();
    await dialog.getByRole("radio", {name: /Office/}).check();
    expect(state.activationCount).toBe(0);
    await dialog.getByRole("button", {name: "Connect with this IP"}).click();
    await expect(page.getByRole("button", {name: "Disconnect service"})).toBeVisible();
    expect(state.requestedIps).toEqual(["9.9.9.9"]);
});

test("dashboard allows manual IP and approval in Developer mode", async ({page}) => {
    const state = await intercept(page, false);
    state.mode = "developer";
    state.approvalRequired = true;
    await page.goto("/en/dashboard");
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", {name: "Use another IP address"}).check();
    await dialog.getByRole("textbox", {name: "Public IP address"}).fill("1.1.1.1");
    expect(state.activationCount).toBe(0);
    await dialog.getByRole("button", {name: "Connect with this IP"}).click();
    await expect(dialog.getByLabel("Approval link", {exact: true})).toBeVisible();
    expect(state.requestedIps).toEqual(["1.1.1.1"]);
    expect(state.connected).toBe(false);
});

test("dashboard retains selected mode after failed update", async ({page}) => {
    const state = await intercept(page);
    state.failMode = true;
    await page.goto("/en/dashboard");
    const group = page.getByRole("group", {name: "Connection mode"});
    await group.getByRole("button", {name: "Developer"}).click();
    await expect(group.getByRole("alert")).toContainText("Could not change connection mode.");
    await expect(group.getByRole("button", {name: "Gaming"})).toHaveAttribute("aria-pressed", "true");
    expect(state.modeWrites).toEqual(["developer"]);
});

test("dashboard mode selector fits Persian mobile viewport", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.emulateMedia({reducedMotion: "reduce"});
    await intercept(page);
    await page.goto("/dashboard");
    const group = page.getByRole("group", {name: "حالت اتصال"});
    await expect(group.getByRole("button", {name: "بازی"})).toHaveAttribute("aria-pressed", "true");
    await expect(group.getByRole("button", {name: "پروکسی"})).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("dashboard authorizes a SOCKS5-only node and keeps PS5 instructions HTTP-specific", async ({page}) => {
    const state = await intercept(page, false);
    await page.route("**/api/v1/me/proxy/nodes", (route) => route.fulfill({json: [
        {id: "socks-only", host: "socks.example.invalid", publicIpv4: "8.8.8.8", socks5Ready: true, socks5Port: 1081, socksPort: 1080, httpsPort: 8443, region: "Frankfurt", online: true},
    ]}));
    await page.goto("/en/dashboard");
    await page.getByRole("group", {name: "Connection mode"}).getByRole("button", {name: "Proxy"}).click();
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    await page.getByRole("dialog").getByRole("button", {name: "Connect to current network"}).click();
    await expect(page.getByRole("button", {name: "Disconnect service"})).toBeVisible();
    expect(state.activationCount).toBe(1);
    for (const locale of ["en", "fa"]) {
        await page.setViewportSize({width: 390, height: 844});
        await page.emulateMedia({colorScheme: "dark"});
        await page.goto(`/${locale}/connection`);
        await page.locator("#proxy select").last().selectOption("plain");
        await expect(page.locator("#proxy dd").last()).toHaveText("1081");
        await expect(page.getByRole("heading", {name: /PS5/})).toHaveCount(0);
        await expect(page.locator(".wraplink-user-zone")).toHaveAttribute("dir", locale === "fa" ? "rtl" : "ltr");
    }
});

for (const locale of ["en", "fa"]) {
    for (const width of [390, 1440]) {
        test(`proxy layout ${locale} ${width}`, async ({page}) => {
            await page.setViewportSize({width, height: width === 390 ? 844 : 960});
            await page.emulateMedia({reducedMotion: "reduce"});
            const state = await intercept(page);
            state.mode = "proxy";
            await page.route("**/api/v1/me/proxy/nodes", route => route.fulfill({json: [
                {id:"north", region:"ca", online:true, host:"north.example.invalid", publicIpv4:"192.0.2.11", httpReady:true, httpPort:8080, socks5Ready:true, socks5Port:1081, socksPort:1080, httpsPort:8443},
                {id:"west", region:"eu", online:false, host:"west.example.invalid", publicIpv4:"192.0.2.12", httpReady:true, httpPort:8081},
            ]}));
            await page.goto(locale === "en" ? "/en/dashboard" : "/dashboard");
            await expect(page.locator("#proxy")).toContainText("192.0.2.11", {timeout: 20000});
            await expect(page.locator("#proxy option[value=west]")).toBeDisabled();
            await expect(page.locator("#proxy select").first()).toHaveValue("north");
            if (locale === "en") await expect(page.locator("#proxy")).toContainText("Canada");
            await page.evaluate(() => document.fonts.ready);
            await expect(page.locator("#proxy")).toBeInViewport({ratio: 1});
            if (process.env.CAPTURE) await page.locator("button:has(svg.lucide-power)").locator("../../..").screenshot({path:`/workspace/screens/${process.env.CAPTURE}-${locale}-${width}.png`,animations:"disabled"});
            await expect(page.locator(".wraplink-user-zone")).toHaveAttribute("dir", locale === "fa" ? "rtl" : "ltr");
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        });
    }
}

test("endpoint loading, retry and preferred server recovery", async ({page}) => {
    const state = await intercept(page);
    state.mode = "proxy";
    const hold = deferred();
    let fail = true;
    const nodes = ["first", "second"].map(id => ({
        id, region: "ca", online: true, httpReady: true, publicIpv4:"192.0.2.1", httpPort:8080,
    }));
    await page.route("**/api/v1/me/proxy/nodes", async route => {
        await hold.promise;
        return fail ? route.fulfill({status: 503}) : route.fulfill({json:nodes});
    });
    await page.goto("/en/dashboard");
    const panel = page.locator("#proxy");
    await expect(panel.getByRole("status")).toContainText("Loading");
    hold.release();
    await expect(panel.getByRole("alert")).toContainText("failed");
    fail = false;
    await panel.getByText("Retry").click();
    const server = panel.locator("select").first();
    await server.selectOption("second");
    nodes[1].httpReady = false;
    await page.reload();
    await expect(server).toHaveValue("first");
    await expect(panel.locator("option[value=second]")).toBeDisabled();
    nodes[1].httpReady = true;
    await page.reload();
    await expect(server).toHaveValue("second");
});

test("light theme supports keyboard access to the setup guide", async ({page}) => {
    await page.addInitScript(() => localStorage.setItem("wraplink-theme", "arctic-frost"));
    await page.setViewportSize({width: 360, height: 740});
    const state = await intercept(page);
    state.mode = "proxy";
    await page.goto("/en/dashboard");
    await expect(page.locator("#proxy select").first()).toHaveCSS("color-scheme", "light");
    for (const name of ["Setup Guide"]) {
        const trigger = page.getByRole("button", {name});
        await trigger.press("Enter");
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await expect(dialog).toBeInViewport({ratio: 1});
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
    }
});

for (const theme of themes) {
    test(`restores ${theme.name} on the connection card and dialogs`, async ({page}) => {
        const state = await intercept(page);
        state.mode = "proxy";
        await page.goto("/en/dashboard");
        await page.evaluate(id => localStorage.setItem("wraplink-theme", id), theme.id);
        await page.reload();
        await expect(page.locator("html")).toHaveAttribute("data-wraplink-theme", theme.id);
        const selected = page.getByRole("group", {name: "Connection mode"}).getByRole("button", {name: "Proxy"});
        const rgb = theme.accent.slice(1).match(/../g)!.map(pair => parseInt(pair, 16)).join(", ");
        await expect(selected).toHaveCSS("background-color", `rgb(${rgb})`);
        const surface = await page.locator("html").evaluate(el => getComputedStyle(el).getPropertyValue("--wl-surface").trim());
        const surfaceRgb = surface.slice(1).match(/../g)!.map(pair => parseInt(pair, 16)).join(", ");
        for (const name of ["Setup Guide"]) {
            await page.getByRole("button", {name}).click();
            await expect(page.getByRole("dialog")).toHaveCSS("background-color", `rgb(${surfaceRgb})`);
            await page.keyboard.press("Escape");
            await expect(page.getByRole("dialog")).toHaveCount(0);
        }
    });
}

test("V2Ray clipboard uses IP authorization for each listener", async ({page}) => {
    const state = await intercept(page);
    state.mode = "proxy";
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const host = "north.example.invalid";
    const publicIpv4 = "192.0.2.11";
    await page.route("**/api/v1/me/proxy/nodes", route => route.fulfill({json: [{
        id:"north", region:"ca", online:true, host, publicIpv4, httpReady:true, httpPort:8080,
        socks5Ready:true, socks5Port:1081, socksPort:1080, httpsPort:8443,
    }]}));
    await page.setViewportSize({width:390, height:844});
    await page.goto("/en/dashboard");
    for (const [mode, , address, port] of [
        ["http","http",publicIpv4,8080], ["plain","socks",publicIpv4,1081],
        ["tls","socks",host,1080], ["https","http",host,8443],
    ] as const) {
        await page.locator("#proxy select").last().selectOption(mode);
        await page.getByRole("button", {name:"Copy V2Ray config"}).click();
        await expect.poll(() => page.evaluate(async () =>
            JSON.parse(await navigator.clipboard.readText()).outbounds[0].settings
        )).toEqual({servers: [{address, port}]});
        const toggle = page.getByRole("button", {name: "Xray 26.12.22+"});
        await toggle.click();
        await page.getByRole("button", {name:"Copy Xray config"}).click();
        await expect.poll(() => page.evaluate(async () =>
            JSON.parse(await navigator.clipboard.readText()).outbounds[0].settings
        )).toEqual({address, port});
        await toggle.click();
        await expect(page.locator("#proxy input")).toHaveCount(0);
    }
});

test("shared panel keeps an active account across mode changes and navigation", async ({page}) => {
    const state = await intercept(page);
    let accessReads = 0;
    let disconnects = 0;
    page.on("request", request => {
        if (request.url().endsWith("/network/access")) accessReads++;
        if (request.method() === "DELETE" && request.url().endsWith("/network/entitlement")) disconnects++;
    });
    await page.route("**/api/v1/me/proxy/nodes", route => route.fulfill({json: [
        {id: "north", region: "ca", online: true, httpReady: true, publicIpv4: "192.0.2.11", httpPort: 8080},
    ]}));
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({width: 1440, height: 960});
    await page.goto("/en/dashboard");
    const panel = page.getByTestId("connection-panel");
    await expect(panel.getByText("WrapLink DNS")).toBeVisible();
    await expect(panel.getByText("198.51.100.53")).toBeVisible();
    await page.getByRole("link", {name: "Manage connection"}).click();
    await expect(page.getByRole("region", {name: "Session activity"})).toBeVisible();
    expect(accessReads).toBe(1);

    for (const mode of ["Gaming", "Developer", "Proxy"]) {
        const button = panel.getByRole("button", {name: mode, exact: true});
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
        await expect(panel.getByRole("heading", {name: "Connected", exact: true})).toBeVisible();
        if (mode === "Proxy") {
            await expect(panel.getByText("WrapLink Proxy")).toBeVisible();
            await expect(panel.getByText("192.0.2.11")).toBeVisible();
            await expect(page.getByText("Primary DNS")).toHaveCount(0);
            await expect(page.getByText("192.0.2.53")).toHaveCount(0);
        } else {
            await expect(panel.getByText("WrapLink DNS")).toBeVisible();
            await expect(page.locator("#proxy")).toHaveCount(0);
        }
        if (process.env.PANEL_SCREENSHOTS) {
            await page.evaluate(() => document.fonts.ready);
            await panel.screenshot({path: process.env.PANEL_SCREENSHOTS + "/" + mode + ".png", animations: "disabled"});
        }
        if (mode === "Gaming") {
            for (const [label, address] of [["Primary", "192.0.2.53"], ["Secondary", "198.51.100.53"]]) {
                await panel.getByRole("button", {name: "Copy " + label + " DNS"}).click();
                await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(address);
            }
            await panel.getByText("Setup Guide").click();
            await expect(panel.getByText(/choose manual DNS/)).toBeVisible();
            await panel.getByText("Setup Guide").click();
        }
    }
    expect(accessReads).toBe(3);
    expect(state.modeWrites).toEqual(["developer", "proxy"]);
    expect(disconnects).toBe(0);
    expect(state.activationCount).toBe(0);
});

test.describe("@mobile Mobile Safari", () => {
    test.use({isMobile: true, hasTouch: true, userAgent: devices["iPhone 13"].userAgent});
    test("iPhone viewport stacks the controls and recovers from status failure", async ({page}) => {
        await intercept(page);
        await page.setViewportSize({width: 375, height: 812});
        await page.route("**/api/v1/me/network/mode", route => route.fulfill({status: 503}), {times: 1});
        await page.goto("/en/connection");
        await expect(page.getByRole("alert").first()).toBeVisible();
        await page.getByRole("button", {name: /try again/i}).tap();
        const panel = page.getByTestId("connection-panel");
        const power = panel.getByRole("button", {name: "Disconnect service", exact: true});
        await expect(power).toBeVisible();
        const above = await power.boundingBox();
        const below = await panel.getByRole("group", {name: "Connection mode"}).boundingBox();
        expect(below!.y).toBeGreaterThan(above!.y + above!.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
        await panel.getByRole("button", {name: "Developer"}).tap();
        await expect(panel.getByRole("button", {name: "Developer"})).toHaveAttribute("aria-pressed", "true");
        await expect(panel.getByText("WrapLink DNS")).toBeVisible();
        await panel.getByRole("button", {name: "Proxy"}).tap();
        await expect(panel.getByText("WrapLink Proxy")).toBeVisible();
        await expect(panel.getByText("Primary DNS")).toHaveCount(0);
    });
});

test.describe("@mobile touch navigation", () => {
    test.use({hasTouch: true, isMobile: true, viewport: {width: 390, height: 844}});

    for (const prefix of ["", "/en"]) {
        test(`public drawer fits landscape and closes in ${prefix || "fa"}`, async ({page}) => {
            await page.setViewportSize({width: 690, height: 320});
            await page.route("**/api/v1/**", route => route.fulfill({json: {}}));
            await page.goto(prefix + "/auth/login");
            const open = page.locator('[aria-controls="public-menu"]');
            await open.tap();
            const drawer = page.locator("aside");
            await expect(drawer).toBeVisible();
            const register = drawer.locator('a[href$="/auth/register"]');
            await register.scrollIntoViewIfNeeded();
            await expect(register).toBeInViewport();
            await open.tap();
            await expect(drawer).toBeHidden();
        });

        test(`sidebar with blocked storage in ${prefix || "fa"}`, async ({page}) => {
            await intercept(page);
            await page.addInitScript(() => {
                Object.defineProperty(window, "localStorage", {
                    get() { throw new DOMException("Denied", "SecurityError"); },
                });
            });
            await page.goto(prefix + "/dashboard");
            const trigger = page.locator('[aria-controls="account-menu"]');
            await trigger.tap({timeout: 10000});
            const sidebar = page.locator("aside").first();
            await expect(sidebar).toBeInViewport();
            await sidebar.locator("button").first().tap();
            await expect(sidebar).not.toBeInViewport();
        });
    }

    for (const prefix of ["", "/en"]) {
        test(`quick links, admin navigation and desktop resize in ${prefix || "fa"}`, async ({page}) => {
            await page.setViewportSize({width: 414, height: 736});
            await intercept(page);
            await page.route("**/api/v1/admin/access/me", route =>
                route.fulfill({json: {permissions: ["domain_policies"]}}));
            await page.goto(prefix + "/dashboard");
            const drawer = page.locator("#account-menu");
            const toggle = page.locator('[aria-controls="account-menu"]');
            await page.locator('nav.fixed a[href$="/connection"]').tap();
            await expect(page).toHaveURL(new RegExp(prefix + "/connection$"));
            await toggle.tap();
            await drawer.locator('a[href$="/admin"]').tap();
            await expect(drawer).toBeHidden();
            const rail = page.locator(".opsRail");
            const menu = page.locator(".opsTop button").first();
            await menu.tap();
            await rail.getByRole("button", {name: /Network|شبکه/}).tap();
            await rail.locator('a[href$="/admin/domain-policies"]').tap();
            await expect(page).toHaveURL(new RegExp(prefix + "/admin/domain-policies$"));
            await expect(rail).toBeHidden();
            await menu.tap();
            await expect(rail).toBeVisible();
            await page.touchscreen.tap(prefix ? 380 : 30, 300);
            await expect(rail).toBeHidden();
            await page.setViewportSize({width: 1200, height: 800});
            await expect(rail).toBeVisible();
            await expect(rail.locator('[aria-current="page"]')).toHaveAttribute("href", /domain-policies$/);
            await page.setViewportSize({width: 414, height: 736});
            await expect(rail).toBeHidden();
        });
    }

    test("protocol dropdown and setup guide", async ({page}) => {
        await intercept(page, false);
        await page.route("**/api/v1/me/proxy/nodes", route => route.fulfill({json: [{
            id: "mobile", region: "ca", online: true, host: "mobile.example.invalid",
            publicIpv4: "192.0.2.11", httpReady: true, httpPort: 8080, httpsPort: 8443, socksPort: 1080,
        }]}));
        await page.addInitScript(() => {
            Object.defineProperty(window, "sessionStorage", {
                get() { throw new DOMException("Denied", "SecurityError"); },
            });
        });
        await page.goto("/en/connection");
        await page.getByRole("button", {name: "Proxy", exact: true}).tap();
        const protocol = page.getByRole("combobox", {name: "Protocol"});
        await protocol.selectOption("https");
        await expect(protocol).toHaveValue("https");
        await page.getByText("Setup Guide").tap();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", {name: "Close", exact: true}).first().tap();
        await expect(dialog).toBeHidden();
    });

    test("Google login can be retried after a cached page restore", async ({page}) => {
        await page.route("**/api/v1/**", route => route.fulfill({status: 401}));
        await page.route("**/api/v1/auth/google", route => route.fulfill({json: {enabled: true}}));
        await page.route("**/api/v1/auth/google/login", route => route.fulfill({
            json: {authorizationUrl: "#mock-provider"},
        }));
        await page.goto("/en/auth/login");
        const button = page.getByRole("button", {name: /Google/});
        await button.tap();
        await expect(page).toHaveURL(/#mock-provider$/);
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted: true})));
        await expect(button).toBeEnabled();
    });

    test("Google round trip restores the session when Web Locks are denied", async ({page, baseURL}) => {
        const state = await intercept(page);
        state.mode = "proxy";
        await page.addInitScript(() => {
            Object.defineProperty(navigator, "locks", {
                value: {request: async () => { throw new DOMException("Denied", "SecurityError"); }},
            });
        });
        await page.route("**/api/v1/auth/google", route => route.fulfill({json: {enabled: true}}));
        for (const endpoint of ["google/login", "google/callback", "refresh"]) {
            await page.route(`**/api/v1/auth/${endpoint}`, route => route.continue());
        }
        await page.route("https://accounts.google.com/mock", route => route.fulfill({
            contentType: "text/html",
            body: `<script>location.replace("${baseURL}/api/v1/auth/google/callback")</script>`,
        }));
        await page.goto("/en/auth/login?returnUrl=%2Fconnection");
        await page.getByRole("button", {name: /Google/}).tap();
        await expect(page).toHaveURL(/\/en\/connection$/, {timeout: 12000});
        await expect(page.locator("#proxy")).toBeVisible();
    });
});

test("Proxy startup reads each account resource once", async ({page}) => {
    const state = await intercept(page);
    state.mode = "proxy";
    const reads: string[] = [];
    page.on("request", request => {
        if (request.method() === "GET") reads.push(new URL(request.url()).pathname);
    });
    await page.goto("/en/dashboard");
    await expect(page.getByTestId("connection-panel").getByText("WrapLink Proxy")).toBeVisible();
    await expect(page.locator("#proxy")).toContainText("No server available");
    for (const resource of ["dashboard", "network/mode", "network/access", "network/entitlement", "proxy/nodes"]) {
        expect(reads.filter(path => path === "/api/v1/me/" + resource)).toHaveLength(1);
    }
});

test("focus refresh dismisses stale IP selection after external activation", async ({page}) => {
    const state = await intercept(page, false);
    await page.goto("/en/connection");
    await page.getByRole("button", {name: "Connect Now", exact: true}).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    state.connected = true;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Disconnect service", exact: true})).toBeVisible();
    expect(state.activationCount).toBe(0);
});

for (const [prefix, theme, width] of [["/en", "midnight-black", 1440], ["", "arctic-frost", 390]] as const) {
    test(`matching panels in all modes at ${width}px`, async ({page}) => {
        const state = await intercept(page);
        const hydrationErrors: string[] = [];
        page.on("pageerror", error => {
            if (/hydration|hydrating/i.test(error.message)) hydrationErrors.push(error.message);
        });
        await page.setViewportSize({width, height: 960});
        await page.emulateMedia({reducedMotion: "reduce"});
        await page.addInitScript(id => localStorage.setItem("wraplink-theme", id), theme);
        await page.route("**/api/v1/me/proxy/nodes", route => route.fulfill({json: [
            {id: "north", region: "ca", online: true, httpReady: true, publicIpv4: "192.0.2.11", httpPort: 8080},
        ]}));
        const panel = page.getByTestId("connection-panel");
        const layouts = new Map<string, unknown>();
        for (const route of ["dashboard", "connection"]) {
            state.mode = "gaming";
            await page.goto(prefix + "/" + route);
            await expect(page.locator("html")).toHaveAttribute("data-wraplink-theme", theme);
            await expect(page.locator(".connection-page")).toHaveAttribute("dir", prefix ? "ltr" : "rtl");
            for (const [mode, index] of [["Gaming", 1], ["Developer", 0], ["Proxy", 2]] as const) {
                const button = panel.locator("button[aria-pressed]").nth(index);
                await button.click();
                await expect(button).toHaveAttribute("aria-pressed", "true");
                await expect(panel).toContainText(mode === "Proxy" ? "192.0.2.11" : "198.51.100.53");
                await page.evaluate(() => document.fonts.ready);
                await page.mouse.move(0, 0);
                const layout = await panel.locator("button, select, h2").evaluateAll(elements => elements.map(el => {
                    const {x, y, width, height} = el.getBoundingClientRect();
                    const {color, backgroundColor, fontSize} = getComputedStyle(el);
                    return [x, y + scrollY, width, height, color, backgroundColor, fontSize];
                }));
                if (route === "dashboard") layouts.set(mode, layout);
                else expect(layout).toEqual(layouts.get(mode));
                if (process.env.COMPARE_PANELS) await panel.screenshot({
                    path: `${process.env.COMPARE_PANELS}/${width}-${mode}-${route}.png`, animations: "disabled",
                });
            }
        }
        expect(hydrationErrors).toEqual([]);
    });
}

for (const path of ["dashboard", "connection"]) {
    test(path + " refreshes measured bandwidth without navigation", async ({page}) => {
        const state = await intercept(page, path === "dashboard");
        state.mode = path === "dashboard" ? "gaming" : "developer";
        await page.goto("/en/" + path);
        await expect(page.getByText(/100 KB/).first()).toBeVisible();
        state.usedBytes = 3072;
        await expect(page.getByText(/97 KB/).first()).toBeVisible({timeout: 12000});
        state.unlimitedBandwidth = true;
        state.usedBytes = 4096;
        await expect(page.getByText(/4 KB/).first()).toBeVisible({timeout: 12000});
        await expect(page.getByText(/Unlimited/i).first()).toBeVisible();
    });
}

for (const route of ["dashboard", "connection"]) {
    test(`${route} waits for status and retries without activating the account`, async ({page}) => {
        const state = await intercept(page, false);
        const pending = deferred();
        await page.route("**/api/v1/me/network/mode", async request => {
            await pending.promise;
            await request.fulfill({status: 503});
        }, {times: 1});
        await page.goto("/en/" + route);
        const panel = page.getByTestId("connection-panel");
        try {
            await expect(page.locator(".connection-page > [role=status]")).toBeVisible();
            await expect(panel).toHaveCount(0);
        } finally {
            pending.release();
        }
        await expect(page.locator(".connection-page > [role=alert]")).toBeVisible();
        await page.getByRole("button", {name: "Try again", exact: true}).click();
        await expect(panel.getByRole("heading", {name: "Disconnected"})).toBeVisible();
        await expect(panel.getByRole("button", {name: "Copy Primary DNS"})).toBeDisabled();
        expect(state.activationCount).toBe(0);
    });
}

test.describe("@mobile public navigation before hydration", () => {
    test.use({javaScriptEnabled: false, isMobile: true, hasTouch: true, viewport: {width: 414, height: 736}});

    for (const prefix of ["", "/en"]) {
        test(`opens, closes and follows links without scripts in ${prefix || "fa"}`, async ({page}) => {
            await page.route("https://trustseal.enamad.ir/**", route => route.abort());
            await page.goto(prefix || "/");
            const toggle = page.locator('[aria-controls="public-menu"]');
            const drawer = page.locator("#public-menu");
            await expect(drawer).toBeHidden();
            await toggle.tap();
            await expect(drawer).toBeVisible();
            await toggle.tap();
            await expect(drawer).toBeHidden();
            await toggle.tap();
            await drawer.locator('a[href$="/about"]').tap();
            await expect(page).toHaveURL(new RegExp(prefix + "/about$"));
        });
    }
});

test("dashboard live session proxy lifecycle", async ({page}) => {
    const api = process.env.WRAPLINK_LAB_API;
    const port = Number(process.env.WRAPLINK_LAB_PORT);
    test.skip(!api || !port, "Run from Platform's isolated proxy lifecycle lab");
    test.setTimeout(90000);
    if (!api || !/^http:\/\/127\.0\.0\.1:\d+$/.test(api)) throw new Error("Expected loopback lab");
    const {createConnection} = await import("node:net");
    const {once} = (await import("node:events")).EventEmitter;
    const tunnel = async (expected: number, header = "") => {
        const socket = createConnection(port, "127.0.0.1");
        socket.setTimeout(30000, () => socket.destroy(new Error("proxy deadline")));
        await once(socket, "connect");
        socket.write("CONNECT origin.test:443 HTTP/1.1\r\nHost: origin.test:443\r\n" + header + "\r\n");
        let response = "";
        while (!response.includes("\r\n\r\n")) response += (await once(socket, "data"))[0].toString();
        expect(response.split(" ")[1]).toBe(String(expected));
        if (expected !== 200) socket.destroy();
        return socket;
    };
    const socksTunnel = async (expected: number, legacy = "") => {
        const socket = createConnection(Number(process.env.WRAPLINK_LAB_SOCKS), "127.0.0.1");
        socket.setTimeout(30000, () => socket.destroy(new Error("SOCKS deadline")));
        await once(socket, "connect");
        socket.write(Buffer.from([5, 1, legacy ? 2 : 0]));
        const [method] = await once(socket, "data");
        expect([...method]).toEqual([5, expected === 200 ? 0 : 255]);
        if (expected !== 200) socket.destroy();
        else {
            socket.write(Buffer.from([5, 1, 0, 1, 192, 0, 2, 1, 1, 187]));
            const [reply] = await once(socket, "data");
            expect(reply[1]).toBe(0);
        }
        return socket;
    };
    await intercept(page, false);
    for (const resource of ["auth/login", "auth/refresh", "me/", "me/network/entitlement**", "me/proxy/nodes", "me/network/mode"]) {
        await page.route("**/api/v1/" + resource, async route => {
            const url = new URL(route.request().url());
            const response = await route.fetch({url: api + url.pathname + url.search});
            await route.fulfill({response});
        });
    }
    await page.goto("/en/auth/login");
    await page.locator('input[type=email]').fill(process.env.WRAPLINK_TEST_LOGIN!);
    await page.locator('input[type=password]').fill(process.env.WRAPLINK_TEST_SECRET!);
    await page.locator("form button[type=submit]").click();
    await page.getByRole("group", {name: "Connection mode"}).getByRole("button", {name: "Proxy"}).click();
    for (const [protocol, open] of [["http",tunnel],["plain",socksTunnel]] as const) {
    await page.locator("#proxy select").first().selectOption(process.env.WRAPLINK_LAB_NODE!);
    await page.locator("#proxy select").last().selectOption(protocol);
        const power = page.getByRole("button", {name: "Connect Now", exact: true});
        await expect(power).toBeEnabled({timeout: 30000});
        const old = "Proxy-Authorization: Basic dTpw\r\n";
        await open(403);
        await open(403, old);
        await power.click();
        await page.getByRole("dialog").getByRole("button", {name: "Connect to current network"}).click();
        const disconnect = page.getByRole("button", {name: "Disconnect service"});
        await expect(disconnect).toBeVisible({timeout: 9000});
        await expect(page.locator("#proxy select").first()).toBeDisabled();
        await page.reload();
        await expect(disconnect).toBeVisible();
        await expect(page.locator("#proxy select").first()).toHaveValue(process.env.WRAPLINK_LAB_NODE!);
        await expect(page.locator("#proxy select").last()).toBeDisabled();
        await expect(page.locator("#proxy select").last()).toHaveValue(protocol);
        await (protocol === "http" ? socksTunnel : tunnel)(403);
        await open(403, old);
        const socket = await open(200);
        socket.write("wraplink");
        expect((await once(socket, "data"))[0].toString()).toBe("wraplink");
        const end = once(socket, "end");
        const start = Date.now();
        await disconnect.click();
        await expect(power).toBeEnabled();
        await open(403);
        await open(403, old);
        await end;
        expect(Date.now() - start).toBeLessThan(26000);
        console.log(protocol, "Dashboard disconnect closed the live tunnel in", Date.now() - start, "ms");
        socket.destroy();
    }
});

test("Proxy capabilities, acknowledgment failure, affinity and expiration", async ({page}) => {
    const state = await intercept(page, false);
    state.mode = "proxy";
    const http = {id:"http",region:"ca",publicIpv4:"192.0.2.10",online:true,httpPort:8080,httpReady:true};
    const socks = {id:"socks",region:"de",publicIpv4:"192.0.2.11",online:true,socks5Port:1081,socks5Ready:true};
    const both = {...http, id:"both", region:"fr", socks5Port:1081, socks5Ready:true};
    let nodes = [http, socks, both];
    await page.route("**/api/v1/me/proxy/nodes", route => route.fulfill({json:nodes}));
    let active = false;
    const pending = deferred();
    let fail = true;
    await page.route("**/api/v1/me/network/entitlement**", async route => {
        if (route.request().method() === "POST") {
            const query = new URL(route.request().url()).searchParams;
            expect(query.get("proxyNode")).toBe("both");
            expect(query.get("proxyProtocol")).toBe("plain");
            await pending.promise;
            if (fail) return route.fulfill({status:503,json:{code:"PROXY_UNAVAILABLE"}});
            active = true;
        }
        return active ? route.fulfill({json:{status:"active",clientIp,proxyNode:"both"}}) : route.fulfill({status:404,json:{}});
    });
    await page.goto("/en/dashboard");
    const panel = page.locator("#proxy");
    const node = panel.locator("select").first();
    const protocol = panel.locator("select").last();
    await expect(node).toHaveValue("http");
    await expect(protocol).toHaveValue("http");
    await expect(protocol.locator("option[value=plain]")).toBeDisabled();
    await node.selectOption("socks");
    await expect(protocol).toHaveValue("plain");
    await expect(protocol.locator("option[value=http]")).toBeDisabled();
    await node.selectOption("both");
    await protocol.selectOption("http");
    await protocol.selectOption("plain");
    await expect(node).toHaveValue("both");
    await expect(panel.locator("input")).toHaveCount(0);
    await expect(panel).not.toContainText(/generate|revoke credentials|username|password/i);
    await panel.getByText("Setup Guide").click();
    await expect(page.getByRole("dialog").locator("svg title")).toHaveCount(1);
    await page.keyboard.press("Escape");
    const connect = page.getByRole("button",{name:"Connect Now",exact:true});
    await connect.click();
    const confirm = page.getByRole("button",{name:"Connect to current network"});
    await confirm.click();
    await expect(page.getByText("Authorized public IP",{exact:true})).toHaveCount(0);
    pending.release();
    await expect(confirm).toBeEnabled();
    await expect(page.getByText("Authorized public IP",{exact:true})).toHaveCount(0);
    fail = false;
    await confirm.click();
    await expect(node).toBeDisabled();
    await page.evaluate(() => localStorage.setItem("wraplink.proxy.node","http"));
    await page.reload();
    await expect(node).toHaveValue("both");
    await expect(node).toBeDisabled();
    active = false;
    nodes = [];
    await page.reload();
    await expect(connect).toBeDisabled();
    await expect(panel.getByText("No server available for this protocol.")).toBeVisible();
    await expect(panel.getByRole("button",{name:"Copy V2Ray config"})).toBeDisabled();
});
