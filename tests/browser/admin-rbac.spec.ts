import { test, expect } from "@playwright/test";
const userId = "00000000-0000-4000-8000-000000000137";
test("@mobile admin matrix confirms direct changes and protects inherited grants", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("wraplink-theme", "neon-purple"),
  );
  let saved: unknown;
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    if (route.request().method() === "PUT" && path.endsWith("/permissions")) {
      saved = route.request().postDataJSON();
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({
      json: path.endsWith("/refresh")
        ? { accessToken: "fixture" }
        : path.endsWith("/access/me")
          ? { permissions: ["access"] }
          : path.endsWith("/permissions")
            ? {
                users: [
                  {
                    userId,
                    email: "scope@example.invalid",
                    sections: ["plans_save"],
                  },
                ],
              }
            : { id: "admin", full_name: "Admin" },
    });
  });
  await page.goto("/en/admin/access");
  await page.getByLabel("Existing administrators").selectOption(userId);
  await expect(
    page
      .getByText("scope@example.invalid", { exact: true })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search permissions" });
  await expect(search).toHaveCSS("background-color", "rgb(20, 11, 45)");
  await expect(page.locator("main footer")).toHaveCSS("color", "rgb(248, 250, 252)");
  await search.fill("plans_view");
  await expect(
    page
      .getByText("Inherited", { exact: true })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await search.fill("tickets_reply");
  await page.getByRole("checkbox", { name: /Reply to tickets/ }).check();
  await expect(
    page.getByRole("checkbox", { name: /Select all/ }),
  ).toHaveJSProperty("indeterminate", true);
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("checkbox", { name: /Reply to tickets/ }).check();
  await page.getByRole("button", { name: /Save \(1\)/ }).click();
  await expect(page.getByRole("dialog")).toHaveCSS("background-color", "rgb(38, 20, 65)");
  expect(saved).toBeUndefined();
  await page.getByRole("button", { name: "Confirm changes" }).click();
  await expect(page.getByText("Permissions saved.")).toBeVisible();
  expect(saved).toEqual({
    expected: ["plans_save"],
    assigned: ["plans_save", "tickets_reply"],
  });
});
test("viewer cannot open permission administration", async ({ page }) => {
  await page.route("**/api/v1/**", (r) =>
    r.fulfill({
      json: r.request().url().endsWith("/refresh")
        ? { accessToken: "fixture" }
        : { id: "viewer", permissions: ["tickets_view"] },
    }),
  );
  await page.goto("/en/admin/access");
  await expect(
    page.getByText("You do not have permission to access this section."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Load account" })).toHaveCount(
    0,
  );
});

test("@mobile Persian permission matrix stays within the viewport and supports bulk reset", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() =>
    localStorage.setItem("wraplink-theme", "arctic-frost"),
  );
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json: path.endsWith("/refresh")
        ? { accessToken: "fixture" }
        : path.endsWith("/access/me")
          ? { permissions: ["access"] }
          : path.endsWith("/permissions")
            ? {
                users: [
                  {
                    userId,
                    email: "scope@example.invalid",
                    sections: ["tickets_view"],
                  },
                ],
              }
            : { id: "admin", full_name: "Admin" },
    });
  });
  await page.goto("/fa/admin/access");
  await page.getByLabel("مدیران فعلی").selectOption(userId);
  const all = page.getByRole("checkbox", { name: /انتخاب همه/ });
  await expect(all).toHaveJSProperty("indeterminate", true);
  await expect(page.getByRole("searchbox")).toHaveCSS("background-color", "rgb(234, 244, 255)");
  await expect(page.locator("main details").first()).toHaveCSS("color", "rgb(20, 35, 56)");
  await all.check();
  await expect(all).toBeChecked();
  await page.getByRole("button", { name: "بازنشانی" }).click();
  await expect(all).toHaveJSProperty("indeterminate", true);
  await expect(page.locator("main[dir=rtl]").last()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});
