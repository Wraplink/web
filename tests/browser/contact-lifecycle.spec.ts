import { test, expect } from "@playwright/test";
for (const locale of ["en", "fa"]) {
  test("@mobile contact lifecycle " + locale, async ({ page }) => {
    test.setTimeout(100000);
    const fa = locale === "fa";
    await page.setViewportSize({ width: fa ? 375 : 1280, height: 850 });
    await page.addInitScript(
      (theme) => localStorage.setItem("wraplink-theme", theme),
      fa ? "arctic-frost" : "midnight-black",
    );
    let status = "new",
      version = 0;
    const actionable = () => status === "new" || status === "in_progress";
    const changes: unknown[] = [];
    await page.route("**/api/v1/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname;
      const json = (body: unknown) => route.fulfill({ json: body });
      if (path.endsWith("/access/me"))
        return json({ permissions: ["support", "contact_messages"] });
      if (path.endsWith("/refresh")) return json({ accessToken: "fixture" });
      if (path.endsWith("/operations"))
        return json({
          reads: {},
          activity: [],
          tickets: { count: 2, version: "ticket" },
          contacts: {
            count: actionable() ? 1 : 0,
            version: "c" + version,
            oldest: "2025-01-01T00:00:00Z",
          },
        });
      if (path.endsWith("/contact-messages/abc/status")) {
        changes.push(req.postDataJSON());
        if (req.method() !== "PATCH" || req.postDataJSON().version !== version)
          return route.fulfill({ status: 409, json: {} });
        status = req.postDataJSON().status;
        version++;
        return json({ status, version });
      }
      if (path.endsWith("/contact-messages")) {
        const filter = url.searchParams.get("status");
        const match =
          !filter ||
          filter === status ||
          (filter === "actionable" && actionable());
        const messages = match
          ? [
              {
                id: "abc",
                subject: "Legacy contact",
                message: "Original body",
                email: "sender@example.test",
                name: "Sender",
                createdAt: "2025-01-01T00:00:00Z",
                status,
                version,
                changedAt: version ? "2026-01-01T00:00:00Z" : null,
                changedByName: version ? "Reviewer" : null,
              },
            ]
          : [];
        return json({ messages, total: messages.length, page: 1, limit: 20 });
      }
      return json({ id: "admin", full_name: "Admin" });
    });
    await page.goto("/" + locale + "/admin");
    const badge = page
      .locator(".opsRail nav button")
      .filter({ hasText: fa ? "تیکت‌ها" : "Tickets" })
      .locator(".opsBadge");
    await expect(badge).toHaveText("3", { timeout: 30000 });
    await page
      .locator('.opsTask[href*="contact-messages?status=actionable"]')
      .click();
    await expect(page.getByText("Original body")).toBeVisible({
      timeout: 30000,
    });
    const edit = async (value: string) => {
      await page.locator("article select").selectOption(value);
      await page.locator("article button").click();
    };
    await edit("in_progress");
    await expect(page.getByText("Reviewer")).toBeVisible();
    await expect(badge).toHaveText("3");
    await edit("answered");
    await expect(badge).toHaveText("2");
    await expect(page.locator("article")).toHaveCount(0);
    const filter = page.locator("select:not([name])");
    await filter.selectOption("");
    await edit("closed");
    await expect.poll(() => version).toBe(3);
    await expect(page.locator("article strong")).toHaveText(
      fa ? "بسته شده" : "Closed",
    );
    await edit("new");
    await expect(badge).toHaveText("3");
    await expect(page.locator("article strong")).toHaveText(
      fa ? "جدید" : "New",
    );
    expect(changes).toEqual(
      ["in_progress", "answered", "closed", "new"].map((status, version) => ({
        status,
        version,
      })),
    );
    version++;
    status = "answered";
    await edit("closed");
    await expect(page.getByRole("alert").filter({hasText:fa?"مدیر دیگری":"Another administrator"})).toBeVisible();
    await expect(page.locator("article strong")).toHaveText(
      fa ? "پاسخ داده شده" : "Answered",
    );
    await expect(badge).toHaveText("2");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
