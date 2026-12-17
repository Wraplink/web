import { test, expect } from "@playwright/test";
const admins = ["mina", "sara"].map((name, i) => ({
  id: "12345678-1234-4123-8123-00000000000" + i,
  name,
  email: name + "@example.test",
}));
const account = {
  id: "support",
  name: "Support",
  address: "support@example.test",
  aliases: ["help@example.test"],
  signature: "سلام\nSupport",
  quota: 5242880,
  enabled: true,
  forward: "team@example.test",
  grants: admins.map(({ id, name, email }, i) => ({
    user: id,
    name,
    email,
    send: i === 1,
  })),
};
for (const [locale, width, theme] of [
  ["en", 1360, "midnight-black"],
  ["fa", 390, "arctic-frost"],
  ["en", 360, "arctic-frost"],
  ["fa", 1200, "midnight-black"],
] as const) {
  test("@mobile mailbox editor " + locale + width, async ({ page }) => {
    test.setTimeout(90000);
    const fa = locale === "fa",
      t = (en: string, ir: string) => (fa ? ir : en);
    await page.setViewportSize({ width, height: 736 });
    await page.addInitScript(
      (id) => localStorage.setItem("wraplink-theme", id),
      theme,
    );
    const saves: Record<string, unknown>[] = [];
    await page.route("**/api/v1/**", async (r) => {
      const req = r.request(),
        path = new URL(req.url()).pathname,
        key = path.split("/").pop()!;
      if (key === "manage" && req.method() === "POST") {
        saves.push(req.postDataJSON());
        if (saves.length === 1)
          return r.fulfill({
            status: 400,
            json: { code: "alias_unavailable" },
          });
        return r.fulfill({ json: { id: "new" } });
      }
      if (key === "administrators")
        return r.fulfill({
          json: admins.filter((a) =>
            a.email.includes(req.postDataJSON().search),
          ),
        });
      const data: Record<string, unknown> = {
        refresh: { accessToken: "fixture" },
        me: path.includes("/access/")
          ? { permissions: ["mail_center", "mail_manage"] }
          : { id: "admin", full_name: "Admin" },
        accounts: [],
        messages: { messages: [], unread: {} },
        manage: [
          account,
          {
            ...account,
            id: "team",
            address: account.forward,
            forward: "",
            aliases: [],
            grants: [],
          },
        ],
        usage: { support: { bytes: 1048576, unread: 0 } },
        domains: {
          configured: ["example.test", "second.test"],
          active: { "example.test": true, "second.test": true },
        },
      };
      return r.fulfill({ json: data[key] ?? {} });
    });
    await page.goto("/" + locale + "/admin/mail");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    await button(t("Accounts", "حساب‌ها")).click({ timeout: 30000 });
    await button(t("Add account", "افزودن حساب")).click();
    const dialog = page.getByRole("dialog"),
      local = dialog.locator("#mail-local"),
      quota = dialog.locator("#mail-quota"),
      alias = dialog.locator("#alias-entry"),
      save = button(t("Save", "ذخیره"));
    await expect(dialog).toHaveAttribute("dir", fa ? "rtl" : "ltr");
    await expect(page.locator("html")).toHaveAttribute(
      "data-wraplink-theme",
      theme,
    );
    await expect(quota).toHaveValue("1");
    expect(
      await dialog.evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThanOrEqual(1);
    expect((await dialog.boundingBox())!.width).toBeGreaterThan(
      width < 600 ? width - 12 : 740,
    );
    await local.fill("support");
    await save.click();
    await expect(local).toHaveAttribute("aria-invalid", "true");
    await local.fill("sales");
    await dialog.locator("select").first().selectOption("second.test");
    await quota.fill("0");
    await save.click();
    await expect(quota).toHaveAttribute("aria-invalid", "true");
    await quota.fill("1.5");
    await dialog.locator("select").nth(1).selectOption("MiB");
    await expect(quota).toHaveValue("1536");
    await alias.fill("help@example.test");
    await alias.press("Enter");
    await expect(alias).toHaveAttribute("aria-invalid", "true");
    await alias.fill("new@example.test");
    await alias.press("Enter");
    await alias.fill("NEW@example.test");
    await alias.press("Enter");
    await expect(alias).toHaveAttribute("aria-invalid", "true");
    await alias.fill("");
    const search = dialog.locator('input[type="search"]');
    for (const a of admins) {
      await search.fill(a.name);
      await dialog.getByRole("button", { name: new RegExp(a.email) }).click();
      await expect(
        dialog.getByRole("button", { name: new RegExp(a.email) }),
      ).toHaveCount(1);
    }
    await dialog.getByRole("checkbox", { name: /sara@/ }).check();
    await dialog.locator("textarea").fill("درود");
    await expect(save).toBeInViewport();
    page.once("dialog", (d) => d.dismiss());
    await button(t("Cancel", "انصراف")).click();
    await expect(dialog).toBeVisible();
    await save.click();
    await expect(alias).toHaveAttribute("aria-invalid", "true");
    await expect(dialog.locator("textarea")).toHaveValue("درود");
    await save.click();
    await expect(dialog).toHaveCount(0);
    expect(saves).toHaveLength(2);
    expect(saves[1]).toMatchObject({
      address: "sales@second.test",
      quota: 1610612736,
      signature: "درود",
      aliases: ["new@example.test"],
      grants: admins.map((a, i) => ({ user: a.id, send: i === 1 })),
    });
    await button(t("Edit", "ویرایش")).click();
    await expect(local).toHaveAttribute("readonly", "");
    await expect(dialog.getByRole("progressbar")).toBeVisible();
    await expect(dialog.locator("textarea")).toHaveValue(account.signature);
    await save.click();
    await expect(dialog).toHaveCount(0);
    expect(saves[2]).toEqual({
      ...account,
      rotate: false,
      grants: account.grants.map(({ user, send }) => ({ user, send })),
    });
  });
}
