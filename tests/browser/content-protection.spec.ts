import { expect, test } from "@playwright/test";

for (const locale of ["en", "fa"]) {
  test(
    "@mobile content policy controls and node status " + locale,
    async ({ page }) => {
      const fa = locale === "fa";
      if (fa) await page.setViewportSize({ width: 390, height: 844 });
      const state = {
        generation: 1,
        social_catalog: {
          version: 1,
          apps: [
            { id: "telegram", name: "Telegram" },
            { id: "signal", name: "Signal" },
          ],
        },
        settings: { enabled: false, modes: {} },
        source: "",
        approved_sources: ["fixture"],
        interval_minutes: 360,
        active_id: 1,
        snapshots: [
          { id: 1, domain_count: 2, created_at: "2026-01-01T00:00:00Z" },
        ],
        nodes: [
          {
            kind: "dns",
            id: "node-a",
            generation: 1,
            ready: true,
            blocked: 3,
            mapped: 2,
            seen_at: "2026-01-01T00:00:00Z",
          },
        ],
      };
      let sync = false;
      await page.route("**/api/v1/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/refresh"))
          return route.fulfill({ json: { accessToken: "fixture" } });
        if (path.endsWith("/admin/access/me"))
          return route.fulfill({ json: { permissions: ["domain_policies"] } });
        if (path.includes("/content-protection")) {
          if (route.request().method() !== "GET") {
            const body = route.request().postDataJSON();
            if (body.generation !== state.generation)
              return route.fulfill({ status: 409 });
            if (body.source) state.source = body.source;
            if (body.settings) state.settings = body.settings;
            if (path.endsWith("/sync")) sync = true;
            state.generation++;
          }
          return route.fulfill({ json: state });
        }
        return route.fulfill({
          json: { id: "test-admin", full_name: "Test Admin" },
        });
      });
      const theme = fa ? "arctic-frost" : "neon-purple";
      await page.addInitScript(
        (id) => localStorage.setItem("wraplink-theme", id),
        theme,
      );
      await page.goto("/" + locale + "/admin/network/content-protection");
      await expect(page.getByText(/node-a/)).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute(
        "data-wraplink-theme",
        theme,
      );
      await expect(page.locator("button[aria-pressed=true]").first()).toHaveCSS(
        "background-color",
        fa ? "rgb(0, 119, 255)" : "rgb(168, 85, 247)",
      );
      await page.getByText(fa ? "مدیریت منبع" : "Manage source").click();
      await expect(page.getByRole("combobox")).toHaveCSS(
        "color-scheme",
        fa ? "light" : "dark",
      );
      await page.getByRole("combobox").selectOption("fixture");
      await page.getByText(fa ? "ذخیره منبع" : "Save source").click();
      await page.getByText(fa ? "همگام‌سازی دستی" : "Sync now").click();
      await expect.poll(() => sync).toBe(true);
      await page
        .getByLabel(fa ? "فعال‌سازی محافظت" : "Enable protection")
        .check();
      await page
        .getByLabel(fa ? "محافظت در این حالت" : "Protect this mode")
        .check();
      await page.getByRole("searchbox").fill("tele");
      await expect(page.getByLabel("Signal", { exact: true })).toHaveCount(0);
      await page.getByLabel("Telegram", { exact: true }).check();
      await page
        .getByLabel(fa ? "دامنه‌های بزرگسالان" : "Adult domains")
        .check();
      await page
        .getByLabel(fa ? "دامنه‌های مسدود" : "Denylist")
        .fill("blocked.test");
      await page.getByText(fa ? "ذخیره سیاست" : "Save policy").click();
      await expect
        .poll(() => state.settings)
        .toMatchObject({
          enabled: true,
          modes: {
            developer: {
              social: ["telegram"],
              adult: true,
              deny: ["blocked.test"],
            },
          },
        });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    },
  );
}

test("network monitoring alone cannot open content controls", async ({
  page,
}) => {
  let requested = false;
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/refresh"))
      return route.fulfill({ json: { accessToken: "fixture" } });
    if (path.endsWith("/admin/access/me"))
      return route.fulfill({ json: { permissions: ["network_monitor"] } });
    if (path.includes("content-protection")) requested = true;
    return route.fulfill({ json: { id: "observer", full_name: "Observer" } });
  });
  await page.goto("/en/admin/network/content-protection");
  await expect(
    page.getByText("You do not have permission to access this section."),
  ).toBeVisible();
  expect(requested).toBe(false);
});
