import { test, expect } from "@playwright/test";
for (const [locale, width, theme] of [
  ["fa", 414, "arctic-frost"],
  ["en", 1360, "midnight-black"],
  ["en", 360, "arctic-frost"],
  ["fa", 1280, "midnight-black"],
] as const) {
  test("@mobile mail " + locale + width, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 736 });
    await page.addInitScript(
      (id) => localStorage.setItem("wraplink-theme", id),
      theme,
    );
    const accounts = ["sales", "support"].map((id) => ({
      id,
      address: id + "@example.test",
      canSend: true,
      enabled: true,
      quota: 1048576,
      grants: [],
      aliases: [],
    }));
    const messages = accounts.map((a) => ({
      Account: a.id,
      Folder: "INBOX",
      Address: a.address,
      Validity: 1,
      UID: 1,
      Date: new Date().toISOString(),
      From: "visitor@example.test",
      Subject: a.id + " request",
      Body: "Received",
      Cc: "",
      To: a.address,
    }));
    await page.route("**/api/v1/**", (r) => {
      const path = new URL(r.request().url()).pathname;
      const map: Record<string, unknown> = {
        refresh: { accessToken: "fixture" },
        me: path.includes("/access/")
          ? {
              permissions: [
                "mail_center",
                "mail_manage",
                "email_notifications",
              ],
            }
          : { id: "admin", full_name: "Admin" },
        accounts,
        manage: accounts,
        messages: { messages, unread: { sales: 1, support: 1 } },
        read: messages[1],
        domains: { configured: [], active: {} },
      };
      return r.fulfill({ json: map[path.split("/").pop()!] ?? {} });
    });
    await page.goto("/" + locale + "/admin/mail");
    const main = page.locator("main.wraplink-connection");
    await expect(main.getByText("support request")).toBeVisible({
      timeout: 30000,
    });
    expect(await main.evaluate((x) => getComputedStyle(x).direction)).toBe(
      locale === "fa" ? "rtl" : "ltr",
    );
    await expect(page.locator("html")).toHaveAttribute(
      "data-wraplink-theme",
      theme,
    );
    const bg = await main.evaluate((x) => getComputedStyle(x).backgroundColor);
    await page.evaluate(() => {
      document.documentElement.dataset.wraplinkTheme =
        document.documentElement.dataset.wraplinkTheme === "arctic-frost"
          ? "midnight-black"
          : "arctic-frost";
    });
    await expect
      .poll(() => main.evaluate((x) => getComputedStyle(x).backgroundColor))
      .not.toBe(bg);
    expect(
      await main.evaluate((x) => x.scrollWidth - x.clientWidth),
    ).toBeLessThanOrEqual(1);
    await main.getByText("support request").click();
    await main
      .getByRole("button", {
        name: locale === "fa" ? "پاسخ" : "Reply",
        exact: true,
      })
      .click();
    await expect(main.locator("select").first()).toHaveValue("support");
    await expect(main.locator("select").first()).toBeDisabled();
    expect(
      await main.evaluate((x) => x.scrollWidth - x.clientWidth),
    ).toBeLessThanOrEqual(1);
  });
}
