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
                hasMore: false,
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
  await page
    .getByRole("button", { name: "Edit scope@example.invalid" })
    .click();
  await expect(
    page
      .getByText("scope@example.invalid", { exact: true })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search permissions" });
  await expect(search).toHaveCSS("background-color", "rgb(20, 11, 45)");
  await expect(page.locator("main footer")).toHaveCSS(
    "color",
    "rgb(248, 250, 252)",
  );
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
  await expect(page.getByRole("dialog")).toHaveCSS(
    "background-color",
    "rgb(38, 20, 65)",
  );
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
  await expect(
    page.getByRole("button", { name: "Add Administrator" }),
  ).toHaveCount(0);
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
                hasMore: false,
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
  await page
    .getByRole("button", { name: "ویرایش scope@example.invalid" })
    .click();
  const all = page.getByRole("checkbox", { name: /انتخاب همه/ });
  await expect(all).toHaveJSProperty("indeterminate", true);
  await expect(page.getByRole("searchbox")).toHaveCSS(
    "background-color",
    "rgb(234, 244, 255)",
  );
  await expect(page.locator("main details").first()).toHaveCSS(
    "color",
    "rgb(20, 35, 56)",
  );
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

test("@mobile promote, edit and revoke an administrator with confirmation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 414, height: 736 });
  await page.addInitScript(() =>
    localStorage.setItem("wraplink-theme", "titanium"),
  );
  const email = "staff@example.invalid";
  const writes: unknown[] = [];
  let sections: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    const send = (json: unknown) => route.fulfill({ json });
    if (url.pathname.endsWith("/refresh"))
      return send({ accessToken: "fixture" });
    if (url.pathname.endsWith("/access/me"))
      return send({ permissions: ["access"] });
    if (!url.pathname.endsWith("/permissions"))
      return send({ id: "owner", full_name: "Owner" });
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      writes.push(body);
      sections = body.assigned;
      return route.fulfill({ status: 204 });
    }
    const params = url.searchParams;
    const row = { userId, email, name: "Taylor Morgan", sections };
    if (params.get("userId") === userId) return send({ users: [row] });
    const eligible = params.get("scope") === "eligible";
    const matches = (email + " " + row.name).includes(
      params.get("search") ?? "",
    );
    const page1 = params.get("page") === "1";
    if (eligible && !params.get("search") && page1)
      return send({
        users: [{ ...row, email: "other@example.invalid", userId: "other" }],
        hasMore: true,
      });
    return send({
      users: matches && eligible === (sections.length === 0) ? [row] : [],
      hasMore: false,
    });
  });
  await page.goto("/en/admin/access");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Add Administrator");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCSS("background-color", "rgb(37, 49, 62)");
  await dialog.getByRole("button", { name: "Next" }).click();
  await expect(dialog.getByText(email)).toBeVisible();
  await dialog.getByRole("searchbox").fill("Morgan");
  await click("Select " + email);
  const choose = async (key: string, label: RegExp, n: number) => {
    await page.getByRole("searchbox", { name: "Search permissions" }).fill(key);
    await page.getByRole("checkbox", { name: label }).check();
    await click("Save (1)");
    expect(writes).toHaveLength(n);
    await click("Confirm changes");
    await expect(page.getByText("Permissions saved.")).toBeVisible();
  };
  await choose("tickets_reply", /Reply to tickets/, 0);
  await page
    .getByRole("searchbox", { name: "Search administrators" })
    .fill("staff");
  await click("Edit " + email);
  await choose("plans_view", /View plan catalog/, 1);
  await click("Edit " + email);
  await click("Revoke access");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(writes).toHaveLength(2);
  await click("Revoke access");
  await click("Confirm revocation");
  await expect(page.getByText("Administrative access revoked.")).toBeVisible();
  await expect(page.getByText("No matching accounts")).toBeVisible();
  expect(writes).toEqual([
    { expected: [], assigned: ["tickets_reply"] },
    { expected: ["tickets_reply"], assigned: ["tickets_reply", "plans_view"] },
    { expected: ["tickets_reply", "plans_view"], assigned: [] },
  ]);
});
