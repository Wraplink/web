import {expect, test} from "@playwright/test";

const endpoint = "**/api/v1/admin/network/proxy-blocked-networks";

test("admin edits Proxy CIDRs, sees validation and can clear the persisted list", async ({page}) => {
    let networks = ["203.0.113.8/32"];
    await page.route("**/api/v1/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/refresh")) return route.fulfill({json: {accessToken: "browser-test-token"}});
        if (path.endsWith("/admin/access/me")) return route.fulfill({json: {permissions: ["domain_policies"]}});
        if (path.endsWith("/me")) return route.fulfill({json: {id: "test-admin", full_name: "Test Admin"}});
        if (path.endsWith("/domains")) return route.fulfill({json: {domains: [], total: 0, revision: 1}});
        if (path.endsWith("/route-agent-ips")) return route.fulfill({json: {addresses: []}});
        return route.fulfill({json: {}});
    });
    await page.route(endpoint, (route) => {
        if (route.request().method() === "PUT") {
            const submitted: string[] = route.request().postDataJSON();
            if (submitted.includes("not-a-cidr")) return route.fulfill({status: 400, json: {error: "invalid network"}});
            networks = submitted;
        }
        return route.fulfill({json: networks});
    });

    await page.goto("/en/admin/domain-policies");
    const editor = page.getByLabel("Blocked IPv4 and IPv6 networks");
    const save = page.getByRole("button", {name: "Save restrictions"});
    await expect(editor).toHaveValue("203.0.113.8/32");
    await expect(save).toBeDisabled();
    await editor.fill("not-a-cidr");
    await save.click();
    await expect(page.getByText("Use up to 1024 valid CIDRs", {exact: false})).toBeVisible();
    await expect(editor).toHaveValue("not-a-cidr");
    await editor.fill("203.0.113.9/32\n\n2001:db8::8/128");
    await save.click();
    await expect(page.getByText("Proxy restrictions saved.")).toBeVisible();
    expect(networks).toEqual(["203.0.113.9/32", "2001:db8::8/128"]);

    await page.setViewportSize({width: 390, height: 844});
    await page.goto("/fa/admin/domain-policies");
    const persianEditor = page.getByLabel("شبکه‌های مسدودشدهٔ IPv4 و IPv6");
    await expect(page.getByRole("heading", {name: "محدودیت‌های مقصد پراکسی"})).toBeVisible();
    await expect(persianEditor).toHaveAttribute("dir", "ltr");
    await expect(persianEditor).toHaveValue("203.0.113.9/32\n2001:db8::8/128");
    await persianEditor.fill("");
    await page.getByRole("button", {name: "ذخیرهٔ محدودیت‌ها"}).click();
    await expect(page.getByText("محدودیت‌های پراکسی ذخیره شدند.")).toBeVisible();
    expect(networks).toEqual([]);
});
