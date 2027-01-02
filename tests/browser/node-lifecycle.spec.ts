import {expect, test} from "@playwright/test";

for (const locale of ["en","fa"]) {
  test(`@mobile ${locale} administrative status survives refresh and respects read-only access`, async ({page}) => {
    const fa = locale === "fa";
    let manage = true;
    let enabled = true;
    let validation = "legacy";
    let reason = "";
    await page.setViewportSize({width: 390, height: 844});
    await page.route("**/api/v1/**", route => {
      const path = new URL(route.request().url()).pathname;
      const json = (body: unknown) => route.fulfill({json: body});
      if (path.endsWith("/refresh")) return json({accessToken:"fixture"});
      if (path.endsWith("/admin/access/me")) return json({permissions:manage ? ["network_manage","network_monitor"] : ["network_monitor"]});
      if (path.endsWith("/dns-controls")) return json({nodes:[]});
      if (path.endsWith("/route-agent-ips")) return json({addresses:[]});
      if (path.endsWith("/agents")) return json({agents:[{id:"edge-42",sniCapacity:20,routeCapacity:12,region:"eu",online:true,status:"online",lastSeenAt:new Date().toISOString()}]});
      if (path.endsWith("/nodes/edge/edge-42/status")) {
        if (route.request().method() === "PUT") {
          expect(manage).toBe(true);
          ({enabled,reason} = route.request().postDataJSON());
        }
        return json({registered:true,healthy:true,online:true,validation,enabled,reason,eligible:enabled,sessions:7,routes:3,allocations:8,alternative:false,pending:!enabled});
      }
      return json({id:"test-admin",full_name:"Test Admin"});
    });
    await page.goto("/"+locale+"/admin/network/infrastructure");
    const row = page.getByRole("row").filter({hasText:"edge-42"});
    const disable = fa ? "غیرفعال‌سازی" : "Disable";
    const enable = fa ? "فعال‌سازی" : "Enable";
    await row.getByRole("button",{name:disable,exact:true}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("edge-42");
    await expect(dialog).toContainText(fa ? "نشست‌ها 7" : "Sessions 7");
    await expect(dialog).toContainText(fa ? "مسیرها 3" : "Routes 3");
    await expect(dialog).toContainText(fa ? "جایگزین آماده‌ای یافت نشد" : "No ready replacement found");
    await dialog.getByRole("textbox").fill("maintenance");
    await dialog.getByRole("button",{name:disable,exact:true}).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(row).toContainText("maintenance");
    await expect(row).toContainText(fa ? "آنلاین" : "Online");
    validation = "pending";
    await page.reload();
    await expect(row.getByRole("button",{name:enable,exact:true})).toBeDisabled();
    validation = "passed";
    await page.reload();
    await row.getByRole("button",{name:enable,exact:true}).click();
    await dialog.getByRole("button",{name:enable,exact:true}).click();
    await expect(dialog).toHaveCount(0);
    manage = false;
    await page.reload();
    await expect(row).toContainText(fa ? "قابل تخصیص" : "Eligible");
    await expect(row.getByRole("button",{name:disable})).toHaveCount(0);
  });
}
