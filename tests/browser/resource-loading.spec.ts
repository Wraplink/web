import { test, expect } from "@playwright/test";

test("@mobile ticket search ignores late responses and preserves viewer permissions", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ticket = {
    id: "item",
    ticketNumber: 42,
    subject: "Current request",
    status: "open",
    updatedAt: "2026-01-01T00:00:00Z",
  };
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path.endsWith("/refresh")) return json({ accessToken: "fixture" });
    if (path.endsWith("/admin/access/me"))
      return json({ permissions: ["tickets_view"] });
    if (path.endsWith("/tickets/item")) return json({ ticket, messages: [] });
    if (path.endsWith("/tickets")) {
      const q = url.searchParams.get("search");
      if (q === "slow") {
        await pending;
        return json({ tickets: [{ ...ticket, subject: "Obsolete request" }] });
      }
      return json({ tickets: q === "latest" ? [ticket] : [] });
    }
    return json({ id: "viewer", full_name: "Viewer" });
  });
  await page.goto("/en/admin/support");
  const search = page.getByLabel("Search tickets");
  const slow = page.waitForRequest((r) => r.url().includes("search=slow"));
  await search.fill("slow");
  await slow;
  await search.fill("latest");
  const result = page.getByRole("button", { name: /Current request/ });
  await expect(result).toBeVisible();
  const finished = page.waitForResponse((r) => r.url().includes("search=slow"));
  release();
  await (await finished).finished();
  await result.click();
  await expect(page.getByRole("heading", { name: /TKT-42/ })).toBeVisible();
  await expect(page.getByText("Obsolete request")).toHaveCount(0);
  await expect(page.getByLabel("Reply")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "resolved", exact: true }),
  ).toHaveCount(0);
});

test("@mobile email verification scrubs the URL and submits the token once", async ({
  page,
}) => {
  let calls = 0;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/v1/auth/verify-email", async (route) => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({ token: "test-token" });
    await pending;
    await route.fulfill({ json: {} });
  });
  await page.goto("/en/auth/verify-email?token=test-token");
  await expect(page).toHaveURL(/\/auth\/verify-email$/);
  await expect(
    page.getByRole("heading", { name: "Verifying your email" }),
  ).toBeVisible();
  release();
  await expect(
    page.getByRole("heading", { name: "Email verified!" }),
  ).toBeVisible();
  expect(calls).toBe(1);
});

test("@mobile basket hydrates and tracks quantity changes at 414px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 414, height: 736 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "wraplink_basket",
      JSON.stringify([
        {
          id: "trial",
          name: "Saved plan",
          quantity: 1,
          price: 100,
          category: "Plans",
        },
      ]),
    );
  });
  await page.route("**/api/v1/**", (route) =>
    route.fulfill({
      json: new URL(route.request().url()).pathname.endsWith("/plans")
        ? {
            plans: [
              {
                code: "trial",
                name: "Verified plan",
                priceMinor: 500,
                currency: "USD",
              },
            ],
          }
        : {},
    }),
  );
  await page.goto("/en/basket");
  await expect(page.getByText("Verified plan", { exact: true })).toBeVisible();
  const quantity = page.locator("button:has(svg.lucide-minus) + span");
  await expect(quantity).toHaveText("1");
  await page.locator("button:has(svg.lucide-plus)").click();
  await expect(quantity).toHaveText("2");
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("wraplink_basket")!)[0].quantity,
    ),
  ).toBe(2);
});
