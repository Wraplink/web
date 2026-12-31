import { test, expect, type Page } from "@playwright/test";
import { themes } from "../../src/lib/themes";

async function setup(page: Page) {
  let fail = false;
  const sessions = ["gaming", "developer", "proxy", "proxy"].map(
    (Mode, index) => ({
      Mode,
      ID: String(index),
      UserID: String(index),
      UploadBytes: 1200000,
      DownloadBytes: 4800000,
      LastReportAt: "2026-01-01T10:00:00Z",
      ConnectedAt: "2026-01-01T09:00:00Z",
    }),
  );
  const agents = Array.from({ length: 27 }, (_, i) => ({
    id: "edge-" + String(i).padStart(2, "0"),
    region: i % 2 ? "eu" : "us",
    online: i !== 0,
    lastSeenAt: new Date(1767225600000 + i * 1000).toISOString(),
    sniCapacity: 10,
    routeCapacity: 4,
  }));
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    const key = url.pathname.split("/").pop()!;
    const result: Record<string, unknown> = {
      refresh: { accessToken: "fixture" },
      me: url.pathname.includes("/access/")
        ? { permissions: ["network_monitor", "domain_policies"] }
        : { id: "admin", full_name: "Admin" },
      "dns-controls": { nodes: [] },
      agents: { agents },
      "route-agent-ips": { addresses: [] },
      sessions: { items: sessions },
      holds: {
        items: [
          {
            id: "id",
            node: "edge-held",
            subscriptionId: "subscription",
            reservedBytes: 512,
            expiresAt: "2026-01-01",
            unlimited: true,
          },
        ],
        next: "",
      },
      "dns-queries": { queries: [], total: 82 },
      "content-protection": {
        nodes: [],
        settings: { enabled: false, modes: {} },
        snapshots: [],
        approved_sources: [],
        generation: 1,
      },
      domains: { domains: [], revision: 2, total: 0 },
      nodes: [
        {
          id: "proxy-eu",
          region: "eu",
          online: true,
          disabled: false,
          capacity: 10,
          sessions: 2,
          uploadBytes: 1000,
          downloadBytes: 3000,
        },
      ],
      authorizations: { items: [] },
      "proxy-blocked-networks": [],
    };
    if (key === "agents" && fail)
      return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: result[key] ?? {} });
  });
  return () => {
    fail = true;
  };
}
for (const [locale, theme, width] of [
  ["en", "midnight-black", 1360],
  ["fa", "arctic-frost", 390],
  ["en", "arctic-frost", 768],
] as const) {
  test("@mobile network navigation " + width, async ({ page }, info) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(
      (id) => localStorage.setItem("wraplink-theme", id),
      theme,
    );
    const fail = await setup(page);
    await page.goto("/" + locale + "/admin/network");
    const center = page.locator(".network-center");
    const links = center.locator("nav").first().getByRole("link");
    await expect(links).toHaveCount(10);
    const destinations = (nodes: Element[]) =>
      nodes.map((node) => node.getAttribute("href"));
    await expect(page.locator(".opsSub")).toHaveCount(10);
    expect(await links.evaluateAll(destinations)).toEqual(
      await page.locator(".opsSub").evaluateAll(destinations),
    );
    await expect(
      center.getByText("27", { exact: false }).first(),
    ).toBeVisible();
    await expect(center.getByText("270", { exact: true })).toBeVisible();
    if (locale === "en")
      await expect(center.getByText(/2 used, 8 free/)).toBeVisible();
    await expect(center.locator("progress")).toHaveCount(5);
    await expect(page.locator("html")).toHaveAttribute(
      "data-wraplink-theme",
      theme,
    );
    expect(await center.evaluate((el) => getComputedStyle(el).direction)).toBe(
      locale === "fa" ? "rtl" : "ltr",
    );
    await page.screenshot({
      path: info.outputPath("overview-" + width + ".png"),
      fullPage: true,
    });
    for (const index of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
      const link = links.nth(index);
      const target = await link.evaluate((node) => (node as HTMLAnchorElement).pathname);
      await link.click();
      // A cold route can still be compiling while the previous navigation stays mounted.
      await expect(page).toHaveURL((url) => url.pathname === target, { timeout: 20000 });
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(center.locator("main")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (index === 2)
        await expect(center.getByText("edge-held")).toBeVisible();
      if (index === 3) {
        await expect(
          center.getByText("edge-00", { exact: true }),
        ).toBeVisible();
        await expect(
          center.getByRole("button", { name: "Remove", exact: true }),
        ).toHaveCount(0);
        if (width === 1360) {
          await center
            .getByRole("button", { name: "Next", exact: true })
            .first()
            .click();
          await expect(
            center.getByText("edge-26", { exact: true }),
          ).toBeVisible();
          await center
            .getByRole("combobox", { name: "Region", exact: true })
            .selectOption("eu");
          await center.getByLabel("Sort by").selectOption("last");
          await expect(center.locator("summary").first()).toHaveText("edge-25");
          await center.getByRole("searchbox").first().fill("edge-03");
          await center.locator("summary").first().click();
          await expect(center.locator("details[open]")).toContainText("SNI 10");
        }
      }
      if (index === 8 && width === 1360) {
        const request = page.waitForRequest((r) =>
          r.url().includes("protocol=udp"),
        );
        await center
          .getByRole("combobox", { name: "Protocol", exact: true })
          .selectOption("udp");
        await request;
      }
    }
    if (width === 1360) {
      await expect(center.getByText("270", { exact: true })).toBeVisible();
      fail();
      await center.getByRole("button", { name: "Refresh" }).click();
      await expect(center.getByRole("alert")).toBeVisible();
      await expect(center.getByText("270", { exact: true })).toHaveCount(0);
      await page.goBack();
      await expect(links.nth(9)).toHaveAttribute("aria-current", "page");
    }
  });
}

test("session polling distinguishes missing data, zero and live updates", async ({
  page,
}) => {
  await setup(page);
  await page.clock.install();
  let count = 0;
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/network/sessions?*", async (route) => {
    count++;
    if (count === 1) {
      await wait;
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({
      json: {
        items:
          count === 2
            ? []
            : [
                {
                  Mode: "proxy",
                  UserID: "one",
                  UploadBytes: 32,
                  DownloadBytes: 50,
                },
              ],
      },
    });
  });
  await page.goto("/en/admin/network");
  const main = page.locator(".network-center main");
  await expect(main.getByRole("status")).toBeVisible();
  release();
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(
    main.getByText("Active sessions").locator("../.."),
  ).toContainText("Unavailable");
  await main.getByRole("button", { name: "Refresh" }).click();
  await expect(
    main.getByText("Active sessions").locator("../.."),
  ).toContainText("0");
  await page.clock.fastForward(16000);
  await expect(
    main.getByText("Active sessions").locator("../.."),
  ).toContainText("1");
});

test("manager confirms disconnect and checks command", async ({ page }) => {
  await setup(page);
  await page.route("**/admin/access/me", (r) =>
    r.fulfill({ json: { permissions: ["network_monitor", "network_manage"] } }),
  );
  await page.route("**/network/sessions?*", (r) =>
    r.fulfill({
      json: {
        items: [
          {
            ID: "one",
            UserID: "u",
            Mode: "proxy",
            Protocol: "tcp",
            State: "online",
            UploadBytes: 40,
            DownloadBytes: 55,
            LastReportAt: "2026-01-01",
            ConnectedAt: "2026-01-01",
          },
        ],
      },
    }),
  );
  await page.route("**/sessions/one/disconnect", (r) =>
    r.fulfill({ json: { commandId: "a", status: "pending" } }),
  );
  await page.route("**/disconnect-commands/a", (r) =>
    r.fulfill({ json: { commandId: "a", status: "acknowledged" } }),
  );
  await page.goto("/en/admin/network/online-users");
  const button = page.getByRole("button", { name: "Disconnect", exact: true });
  await expect(button).toBeDisabled();
  await page.getByLabel("Disconnect reason").fill("maintenance");
  page.once("dialog", (dialog) => dialog.accept());
  await button.click();
  await expect(page.getByText("pending")).toBeVisible();
  await page.getByRole("button", { name: "Check result" }).click();
  await expect(page.getByText("acknowledged")).toBeVisible();
});

test("wildcard policy keeps its scope through create, edit and confirmed delete", async ({
  page,
}) => {
  await setup(page);
  let saved:
    { domain: string; mode: string; connection_modes: string[] } | undefined;
  await page.route("**/network/domains**", (route) => {
    const method = route.request().method();
    if (method === "PUT") saved = route.request().postDataJSON();
    if (method === "DELETE") saved = undefined;
    return route.fulfill({
      json: {
        domains: saved ? [saved] : [],
        revision: 3,
        total: saved ? 1 : 0,
      },
    });
  });
  await page.goto("/en/admin/domain-policies");
  const domain = page.locator("#policy-domain");
  await domain.fill("*.example.com");
  const form = page.locator("form").filter({ has: domain });
  await expect(form.locator("option[value=route]")).toBeDisabled();
  await form.getByLabel("Gaming").check();
  const save = form.getByRole("button", { name: "Save domain policy" });
  await save.click();
  const row = page.getByRole("row").filter({ hasText: "*.example.com" });
  await expect(row).toContainText("Gaming");
  await row.getByRole("button", { name: "Edit" }).click();
  await form.getByRole("combobox").selectOption("block");
  await save.click();
  await expect(row).toContainText("Block");
  expect(saved?.connection_modes).toEqual(["gaming"]);
  await row.getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete policy" })
    .click();
  await expect(row).toHaveCount(0);
});

test("@mobile admin menus follow the selected palette", async ({ page }) => {
  await setup(page);
  await page.addInitScript(() =>
    localStorage.setItem("wraplink-theme", "toxic-green"),
  );
  await page.goto("/fa/admin/network");
  const quick = page.locator(".opsQuick");
  const current = quick.locator("[aria-current]");
  const rail = page.locator(".opsRail");
  const selected = rail.locator("[aria-current]");
  const rgb = (hex: string) =>
    "rgb(" + hex.slice(1).match(/../g)!.map((pair) => parseInt(pair, 16)).join(", ") + ")";

  await expect(current).toBeVisible({ timeout: 30000 });
  await expect(current).toHaveCSS("border-bottom-color", rgb("#39FF14"));
  for (const theme of themes) {
    await page.evaluate((id) => {
      document.documentElement.dataset.wraplinkTheme = id;
    }, theme.id);
    await expect(current).toHaveCSS("border-bottom-color", rgb(theme.accent));
    await expect(quick).toHaveCSS("background-color", rgb(theme.background));
    await expect(selected).toHaveCSS("border-right-color", rgb(theme.accent));
    await expect(selected).toHaveCSS(
      "color",
      await current.evaluate((el) => getComputedStyle(el).color),
    );
    const surface = await rail.evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(page.locator(".opsTop")).toHaveCSS("background-color", surface);
  }
});

test("Gaming DNS strategy moved to Config and persists through refresh", async ({ page }) => {
  await setup(page);
  let strategy = "selective";
  await page.route("**/network/domains**", route => route.fulfill({
    json: { domains: [], total: 0, revision: 3, gaming_dns_strategy: strategy },
  }));
  await page.route("**/api/v1/admin/network/gaming-dns-strategy", route => {
    expect(route.request().method()).toBe("PUT");
    strategy = route.request().postDataJSON().strategy;
    return route.fulfill({ json: { gaming_dns_strategy: strategy } });
  });
  await page.goto("/en/admin/domain-policies");
  await expect(page.getByRole("heading", { name: "Domain resolution policies" })).toBeVisible();
  await expect(page.getByLabel("Selective Hijacking", { exact: false })).toHaveCount(0);
  await page.goto("/en/admin/gaming-dns-strategy");
  await expect(page.getByRole("navigation", { name: "Config", exact: true }).getByRole("link", { name: "Gaming DNS strategy" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByLabel("Selective Hijacking", { exact: false })).toBeChecked();
  await page.getByLabel("Hijack All", { exact: false }).check();
  await page.getByRole("button", { name: "Save strategy" }).click();
  await expect.poll(() => strategy).toBe("hijack_all");
  await page.reload();
  await expect(page.getByLabel("Hijack All", { exact: false })).toBeChecked();
});

test("public IP inventory and proxy administration are separate network pages", async ({ page }) => {
  await setup(page);
  await page.route("**/network/route-agent-ips", (route) =>
    route.fulfill({ json: { addresses: [
      { agentId: "edge-00", publicIp: "192.0.2.10", enabled: true, domain: "example.com", state: "active", lastSeenAt: null },
      { agentId: "edge-01", publicIp: "192.0.2.11", enabled: true, domain: "", state: "free", lastSeenAt: null },
    ] } }),
  );
  await page.goto("/en/admin/network/infrastructure");
  const main = page.locator(".network-center main");
  await expect(main.getByRole("heading", { name: "DNS controllers and Edge Agents" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Public IP inventory" })).toHaveCount(0);
  await expect(main.getByRole("heading", { name: "Proxy nodes" })).toHaveCount(0);
  await page.locator('.network-center nav a[href$="/admin/network/public-ip-inventory"]').click();
  await expect(main.getByRole("heading", { name: "Public IP inventory" })).toBeVisible();
  await expect(main.getByRole("row").filter({ hasText: "192.0.2.10" })).toContainText("example.com");
  await main.getByRole("searchbox").fill("192.0.2.11");
  await expect(main.getByRole("row").filter({ hasText: "192.0.2.10" })).toHaveCount(0);
  await expect(main.getByRole("row").filter({ hasText: "192.0.2.11" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Proxy nodes" })).toHaveCount(0);
  await page.locator('.network-center nav a[href$="/admin/network/proxy"]').click();
  await expect(main.getByRole("heading", { name: "Proxy nodes" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Public IP inventory" })).toHaveCount(0);
});

test("Config contains lifecycle and Gaming DNS strategy with synchronized menus and settings", async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  await setup(page);
  await page.route("**/admin/access/me", (route) =>
    route.fulfill({ json: { permissions: ["lifecycle_manage", "domains_view", "email_view"] } }),
  );
  let requests = 0;
  let settings = { enabled: true, minutes: 120 };
  await page.route("**/api/v1/admin/network/connection-lifecycle", (route) => {
    requests++;
    if (route.request().method() === "PUT") settings = route.request().postDataJSON();
    return route.fulfill({ json: settings });
  });
  await page.goto("/en/admin/network/infrastructure");
  const network = page.locator(".network-center");
  await expect(network.getByRole("heading", { name: "DNS controllers and Edge Agents" })).toBeVisible();
  await expect(network.getByRole("link", { name: "Connection lifecycle" })).toHaveCount(0);
  await expect(network.getByRole("link", { name: "Gaming DNS strategy" })).toHaveCount(0);
  await expect(network.getByRole("heading", { name: "Connection lifecycle" })).toHaveCount(0);
  expect(requests).toBe(0);
  const sidebar = page.getByRole("navigation", { name: "Administrator navigation" });
  await sidebar.getByRole("button", { name: "Config", exact: true }).click();
  await sidebar.getByRole("link", { name: "Connection lifecycle" }).click();
  const quick = page.getByRole("navigation", { name: "Config", exact: true });
  await expect(quick.getByRole("link", { name: "Connection lifecycle" })).toHaveAttribute("aria-current", "page");
  await expect(quick.getByRole("link")).toHaveCount(6);
  const configLinks = sidebar.getByRole("button", { name: "Config", exact: true }).locator("..").getByRole("link");
  const destinations = (links: Element[]) => links.map((link) => link.getAttribute("href"));
  expect(await configLinks.evaluateAll(destinations)).toEqual(await quick.getByRole("link").evaluateAll(destinations));
  await expect(quick.getByRole("link", { name: "Gaming DNS strategy" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Connection lifecycle" })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Inactive minutes" })).toHaveValue("120");
  await page.getByRole("spinbutton", { name: "Inactive minutes" }).fill("180");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Settings saved", { exact: true })).toBeVisible();
  expect(settings).toEqual({ enabled: true, minutes: 180 });
});

test("network monitor cannot open connection lifecycle settings without the manage grant", async ({ page }) => {
  await setup(page);
  let requests = 0;
  await page.route("**/api/v1/admin/network/connection-lifecycle", (route) => {
    requests++;
    return route.fulfill({ json: { enabled: true, minutes: 120 } });
  });
  await page.goto("/en/admin/network/connection-lifecycle");
  await expect(page.getByText("You do not have permission to access this section.")).toBeVisible();
  await expect(page.locator('a[href$="/admin/network/connection-lifecycle"]')).toHaveCount(0);
  expect(requests).toBe(0);
});

test("Gaming DNS strategy remains read-only for a domains viewer", async ({ page }) => {
  await setup(page);
  await page.route("**/admin/access/me", (route) =>
    route.fulfill({ json: { permissions: ["domains_view"] } }),
  );
  await page.route("**/network/domains**", (route) =>
    route.fulfill({ json: { domains: [], revision: 3, gaming_dns_strategy: "selective" } }),
  );
  await page.goto("/en/admin/gaming-dns-strategy");
  await expect(page.getByLabel("Selective Hijacking", { exact: false })).toBeChecked();
  await expect(page.getByLabel("Hijack All", { exact: false })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save strategy" })).toHaveCount(0);
});

for (const canRelease of [false, true]) {
  test("@mobile user IP reservations menu and " + (canRelease ? "release" : "read-only lookup"), async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await setup(page);
    await page.route("**/admin/access/me", (route) =>
      route.fulfill({ json: { permissions: [canRelease ? "ip_release" : "network_monitor"] } }),
    );
    let lookups = 0;
    let releases = 0;
    await page.route("**/api/v1/admin/network/ip-reservations**", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === "DELETE") {
        expect(url.pathname).toBe("/api/v1/admin/network/ip-reservations/reservation-1");
        releases++;
        return route.fulfill({ status: 204 });
      }
      expect(url.searchParams.get("query")).toBe("192.0.2.10");
      lookups++;
      return route.fulfill({ json: { reservation: releases ? null : {
        id: "reservation-1", userId: "user-1", email: "fixture@example.com",
        clientIp: "192.0.2.10", lastActivityAt: "2026-01-01T10:00:00Z",
      } } });
    });
    await page.goto("/en/admin/network/infrastructure");
    const center = page.locator(".network-center");
    const main = center.locator("main");
    await expect(main.getByRole("heading", { name: "DNS controllers and Edge Agents" })).toBeVisible();
    await expect(main.getByRole("heading", { name: "User IP reservations" })).toHaveCount(0);
    expect(lookups).toBe(0);
    const link = center.getByRole("link", { name: "User IP reservations" });
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(main.getByRole("heading", { name: "User IP reservations" })).toBeVisible();
    await main.getByRole("searchbox").fill("192.0.2.10");
    await main.getByRole("button", { name: "Search", exact: true }).click();
    await expect(main.getByText("fixture@example.com")).toBeVisible();
    expect(lookups).toBe(1);
    const release = main.getByRole("button", { name: "Release IP", exact: true });
    if (canRelease) {
      await release.click();
      await main.getByRole("button", { name: "Cancel", exact: true }).click();
      expect(releases).toBe(0);
      await release.click();
      await main.getByRole("button", { name: "Confirm release" }).click();
      await expect(main.getByRole("status")).toHaveText("IP reservation released.");
      expect(releases).toBe(1);
      await main.getByRole("button", { name: "Search", exact: true }).click();
      await expect(main.getByRole("status")).toHaveText("No active IP reservation found.");
    } else {
      await expect(release).toHaveCount(0);
      expect(releases).toBe(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("proxy-only administrator cannot open user IP reservations", async ({ page }) => {
  await setup(page);
  await page.route("**/admin/access/me", (route) =>
    route.fulfill({ json: { permissions: ["proxy_view"] } }),
  );
  await page.goto("/en/admin/network/ip-reservations");
  await expect(page.getByText("You do not have permission to access this section.")).toBeVisible();
  await expect(page.locator('a[href$="/admin/network/ip-reservations"]')).toHaveCount(0);
});

test("edge settings persist across Config pages and locales @mobile", async ({page}) => {
  await setup(page);
  let snapshot = {revision: 7, edge_settings_version: "a".repeat(64), edge_settings: {enabled:false,strategy:"session",automatic:true,timeout:30,cooldown:60,failures:1,recovery:1,attempts:5,draining:[]}};
  let writes = 0;
  let nativeDialogs = 0;
  await page.route("**/network/domains**", route => route.fulfill({json:snapshot}));
  await page.route("**/network/edge-settings", route => {
    writes++;
    const body = route.request().postDataJSON();
    expect(body.revision).toBeLessThanOrEqual(snapshot.revision);
    expect(body.edge_settings_version).toBe(snapshot.edge_settings_version);
    snapshot = {revision: snapshot.revision+1, edge_settings_version: String(writes).repeat(64), edge_settings: body.settings};
    return route.fulfill({json:snapshot});
  });
  page.on("dialog", dialog => { nativeDialogs++; void dialog.dismiss(); });
  await page.goto("/en/admin/edge-selection");
  await page.getByLabel("Use one edge").check();
  await page.getByLabel("Domain —").check();
  const save = page.getByRole("button",{name:"Save",exact:true});
  await save.click();
  const confirm = page.getByRole("dialog",{name:"Apply edge settings?"});
  await expect(confirm).toBeVisible();
  expect(writes).toBe(0);
  await expect(confirm).toContainText("Active clients may receive a different edge");
  await confirm.getByRole("button",{name:"Cancel",exact:true}).click();
  await expect(confirm).not.toBeVisible();
  expect(writes).toBe(0);
  await save.click();
  await expect(confirm).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(confirm).not.toBeVisible();
  expect(writes).toBe(0);
  // Runtime DNS policy advances while the admin is editing, but the settings token remains stable.
  snapshot = {...snapshot, revision: snapshot.revision + 10};
  await save.click();
  await confirm.getByRole("button",{name:"Apply changes",exact:true}).click();
  await expect(confirm).not.toBeVisible();
  expect(writes).toBe(1);
  await expect.poll(()=>snapshot.edge_settings.strategy).toBe("domain");
  await page.reload();
  await expect(page.getByLabel("Domain —")).toBeChecked();
  await page.setViewportSize({width:375,height:760});
  await page.goto("/fa/admin/edge-failover");
  const input = page.getByRole("spinbutton").first();
  await expect(input).toHaveValue("30");
  await input.fill("1");
  expect(await input.evaluate(el => (el as HTMLInputElement).validity.valid)).toBe(false);
  await input.fill("20");
  await page.getByRole("button",{name:"ذخیره",exact:true}).click();
  const persianConfirm = page.getByRole("dialog",{name:"تأیید تغییر تنظیمات نود"});
  await expect(persianConfirm).toBeVisible();
  await expect(persianConfirm).toHaveAttribute("dir","rtl");
  expect(writes).toBe(1);
  for (const theme of themes) {
    await page.evaluate(id=>{document.documentElement.dataset.wraplinkTheme=id},theme.id);
    await expect(persianConfirm).toBeVisible();
    expect(await persianConfirm.evaluate(el=>getComputedStyle(el).direction)).toBe("rtl");
    expect(await persianConfirm.evaluate(el=>getComputedStyle(el).getPropertyValue("--popover").trim() === getComputedStyle(el).getPropertyValue("--wl-surface").trim())).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await persianConfirm.getByRole("button",{name:"اعمال تغییرات",exact:true}).click();
  await expect(persianConfirm).not.toBeVisible();
  await expect.poll(()=>snapshot.edge_settings.timeout).toBe(20);
  expect(writes).toBe(2);
  expect(nativeDialogs).toBe(0);
});

test("edge settings respect view permissions and Config order", async ({page}) => {
  await setup(page);
  await page.route("**/admin/access/me", route => route.fulfill({json:{permissions:["domains_view"]}}));
  await page.route("**/network/domains**", route => route.fulfill({json:{revision:1,edge_settings:{enabled:true,strategy:"session",automatic:true,timeout:30,cooldown:60,failures:1,recovery:1,attempts:5,draining:[]}}}));
  await page.goto("/en/admin/edge-selection");
  await expect(page.getByLabel("Use one edge")).toBeDisabled();
  const quick=page.getByRole("navigation",{name:"Config",exact:true});
  await expect(quick.getByRole("link")).toHaveText(["Gaming DNS strategy","Edge selection strategy","Edge failover","CNAME-Aware Session Affinity"]);
  await quick.getByRole("link",{name:"Edge failover"}).click();
  await expect(page.getByLabel("Automatic failover")).toBeDisabled();
  await quick.getByRole("link",{name:"CNAME-Aware Session Affinity"}).click();
  await expect(page.getByLabel("Enable CNAME")).toBeDisabled();
  await expect(page.getByRole("button",{name:"Save",exact:true})).toHaveCount(0);
});

test("edge settings report the actual prerequisite and revision conflicts", async ({page}) => {
  await setup(page);
  const snapshot = {revision:7,edge_settings_version:"a".repeat(64),edge_settings:{enabled:false,strategy:"session",automatic:true,timeout:30,cooldown:60,failures:1,recovery:1,attempts:5,draining:[]}};
  await page.route("**/network/domains**", route => route.fulfill({json:snapshot}));
  let error = "shared allocations required";
  await page.route("**/network/edge-settings", route => route.fulfill({status:409,json:{error}}));
  await page.goto("/en/admin/edge-selection");
  await page.getByLabel("Use one edge").check();
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await page.getByRole("button",{name:"Apply changes",exact:true}).click();
  await expect(page.getByRole("status").filter({hasText:"shared allocations are disabled"})).toBeVisible();
  await expect(page.getByLabel("Use one edge")).toBeChecked();
  error = "reload settings";
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await page.getByRole("button",{name:"Apply changes",exact:true}).click();
  await expect(page.getByRole("status").filter({hasText:"settings changed"})).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Use one edge")).not.toBeChecked();
});

test("CNAME settings persist after reload @mobile", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({colorScheme:"dark"});
  await setup(page);
  let settings = {enabled:true,strategy:"session",automatic:true,timeout:30,cooldown:60,failures:1,recovery:1,attempts:5,draining:[]};
  const snapshot = () => ({revision:7, edge_settings:settings, edge_settings_version:"b".repeat(64)});
  await page.route("**/network/domains**", route => route.fulfill({json:snapshot()}));
  await page.route("**/network/edge-settings", route => {
    settings = route.request().postDataJSON().settings;
    return route.fulfill({json:snapshot()});
  });
  await page.goto("/en/admin/cname-affinity");
  await page.getByLabel("Enable CNAME").check();
  await page.getByLabel("Maximum chain depth").fill("4");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Apply changes",exact:true}).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await expect(page.getByLabel("Enable CNAME")).toBeChecked();
  await expect(page.getByLabel("Maximum chain depth")).toHaveValue("4");
  await page.goto("/fa/admin/cname-affinity");
  await expect(page.getByLabel("حداکثر عمق زنجیره")).toHaveValue("4");
});
