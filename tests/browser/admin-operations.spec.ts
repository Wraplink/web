import { test, expect } from "@playwright/test";
for (const [locale, width, theme] of [
  ["fa", 375, "arctic-frost"],
  ["en", 1280, "midnight-black"],
] as const) {
  test("@mobile operations " + locale, async ({ page }) => {
    test.setTimeout(100000);
    await page.setViewportSize({ width, height: 780 });
    await page.addInitScript(
      (id) => localStorage.setItem("wraplink-theme", id),
      theme,
    );
    const reads: Record<string, string> = {};
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/api/v1/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname;
      if (path.endsWith("/reads")) Object.assign(reads, req.postDataJSON());
      const json = path.endsWith("/refresh")
        ? { accessToken: "fixture" }
        : path.endsWith("/access/me")
          ? { permissions: ["support", "users", "orders", "domain_policies"] }
          : path.endsWith("/operations")
            ? {
                tickets: {
                  count: 4,
                  version: "v1",
                  oldest: new Date().toISOString(),
                },
                failed: { count: 0 },
                reads,
                users: { total: 453, daily: {} },
                orders: {
                  statuses: { confirmed: 8 },
                  active: 5,
                  expired: 3,
                  expiring: 2,
                  failed: 0,
                  plans: { Basic: 8 },
                  daily: {},
                  activations: {},
                },
                revenue: [
                  {
                    currency: "IRR",
                    total: "815000",
                    previous: "407500",
                    daily: {},
                  },
                ],
              }
            : path.endsWith("/me")
              ? { id: "admin", full_name: "Admin" }
              : {};
      await route.fulfill({ json });
    });
    await page.goto("/" + locale + "/admin");
    const home = page.locator(".opsHome");
    await expect(home.getByText("815,000", { exact: true })).toBeVisible({
      timeout: 60000,
    });
    await expect(
      home.locator(".opsTask[href*='support?status=open']").first(),
    ).toBeVisible();
    await expect(page.locator(".opsTop .opsBadge")).toHaveText("1");
    if (process.env.ADMIN_AXE_PATH) {
      await page.addScriptTag({ path: process.env.ADMIN_AXE_PATH });
      const violations = await page.evaluate(async () => {
        const result = await (
          window as unknown as {
            axe: {
              run: (selector: string) => Promise<{
                violations: {
                  id: string;
                  impact: string;
                  nodes: { target: string[]; failureSummary: string }[];
                }[];
              }>;
            };
          }
        ).axe.run(".opsShell");
        return result.violations
          .filter((v) => ["critical", "serious"].includes(v.impact))
          .map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]);
      });
      expect(violations).toEqual([]);
    }
    await page.locator(".opsTop button").nth(1).click();
    await page.locator(".opsPop button").first().click();
    await expect(page.locator(".opsTop .opsBadge")).toHaveCount(0);
    expect(reads).toEqual({ tickets: "v1" });
    await expect(home.locator(".opsTask b")).toHaveText("4");
    await page.keyboard.press("Escape");
    if (width < 900) await page.locator(".opsTop button").first().click();
    const rail = page.locator(".opsRail");
    await expect(rail.locator("[aria-current=page]")).toHaveCount(1);
    // Domain policy grants also authorize Gaming DNS strategy, now under Config.
    const config = rail.getByRole("button", { name: /Config|تنظیمات/ });
    await expect(config).toBeVisible();
    await config.click();
    const configLinks = config.locator("..").getByRole("link");
    await expect(configLinks).toHaveCount(4);
    await expect(configLinks.last()).toHaveAttribute("href", /\/admin\/cname-affinity$/);
    await expect(configLinks.first()).toHaveAttribute(
      "href",
      /\/admin\/gaming-dns-strategy$/,
    );
    await expect(config.locator("..").locator("a[href$='network/connection-lifecycle']")).toHaveCount(0);
    await config.click();
    await rail.getByRole("button", { name: /Network|شبکه/ }).click();
    await expect(rail.locator("a[href$='domain-policies']")).toBeVisible();
    await expect(rail.locator("a[href$='network/infrastructure']")).toHaveCount(
      0,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(await home.evaluate((el) => getComputedStyle(el).direction)).toBe(
      locale === "fa" ? "rtl" : "ltr",
    );
    expect(errors).toEqual([]);
  });
}

test("@mobile operations queue loading, empty, partial and retry", async ({
  page,
}) => {
  test.setTimeout(90000);
  let release!: () => void;
  const wait = new Promise<void>((done) => {
    release = done;
  });
  let state = "loading";
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/operations")) {
      if (url.searchParams.has("reportOnly"))
        return route.fulfill({ json: { activity: [] } });
      await wait;
      if (state === "failed") return route.fulfill({ status: 503, json: {} });
      return route.fulfill({
        json: {
          tickets: state === "partial" ? null : { count: 0, version: "0" },
          reads: {},
        },
      });
    }
    return route.fulfill({
      json: url.pathname.endsWith("/refresh")
        ? { accessToken: "fixture" }
        : url.pathname.endsWith("access/me")
          ? { permissions: ["support"] }
          : { id: "admin", full_name: "Admin" },
    });
  });
  await page.goto("/en/admin");
  const home = page.locator(".opsHome");
  await expect(home.getByRole("status")).toBeVisible({ timeout: 30000 });
  state = "empty";
  release();
  await expect(home.getByText("No pending items")).toBeVisible();
  await expect(home.getByText("Revenue", { exact: false })).toHaveCount(0);
  state = "partial";
  await home.getByRole("button", { name: "Refresh" }).click();
  await expect(home.getByRole("alert")).toContainText("Open support tickets");
  state = "failed";
  await home.getByRole("button", { name: "Retry" }).click();
  await expect.poll(() => page.locator(".opsLoading").count()).toBe(0);
  await expect(home.getByRole("alert")).toBeVisible();
  state = "empty";
  await home.getByRole("button", { name: "Retry" }).click();
  await expect(home.getByText("No pending items")).toBeVisible();
});

for (const locale of ["fa", "en"]) {
  test("@mobile filtered order bookmark " + locale, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url()),
        path = url.pathname;
      const json = path.endsWith("/refresh")
        ? { accessToken: "fixture" }
        : path.endsWith("/access/me")
          ? { permissions: ["orders"] }
          : path.endsWith("/orders")
            ? {
                orders:
                  url.searchParams.get("queue") === "failed"
                    ? [
                        {
                          id: "ord-3",
                          email: "user@example.test",
                          status: "pending_payment",
                          amountMinor: 420,
                          currency: "IRR",
                          createdAt: "2026-01-01",
                        },
                      ]
                    : [],
              }
            : path.endsWith("/operations")
              ? { reads: {}, failed: { count: 1, version: "test" } }
              : { id: "admin", full_name: "Admin" };
      return route.fulfill({ json });
    });
    await page.goto(
      (locale === "fa" ? "" : "/en") + "/admin/orders?queue=failed",
    );
    await expect(page.getByText("ord-3")).toBeVisible({ timeout: 30000 });
    await page.getByRole("link", { name: /All orders|همه سفارش‌ها/ }).click();
    await expect(
      page.getByText(/No matching orders|سفارشی یافت نشد/),
    ).toBeVisible();
  });
}
