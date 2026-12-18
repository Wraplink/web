import { expect, test } from "@playwright/test";

test("offline edge removal shows the blocker and refreshes on retry", async ({page}) => {
  let attempts = 0;
  let refreshed = false;
  await page.route("**/api/v1/**", route => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path.endsWith("/refresh")) return json({accessToken:"fixture"});
    if (path.endsWith("/admin/access/me")) return json({permissions:["network_manage","network_monitor"]});
    if (path.endsWith("/dns-controls")) return json({nodes:[]});
    if (path.endsWith("/route-agent-ips")) return json({addresses:[]});
    if (path.endsWith("/agents")) {
      refreshed = attempts === 2;
      return json({agents:refreshed?[]:[{id:"edge-eu-02",region:"eu",online:false,status:"online",lastSeenAt:"2026-01-01T00:00:00Z"}]});
    }
    if (path.endsWith("/nodes/edge/edge-eu-02") && route.request().method()==="DELETE") {
      if (++attempts===1) return route.fulfill({status:409,json:{code:"active_sessions",error:"Disconnect active sessions first."}});
      return route.fulfill({status:204});
    }
    if (path.endsWith("/nodes")) return json([]);
    if (path.endsWith("/authorizations")) return json({items:[]});
    if (path.endsWith("/me")) return json({id:"test-admin",full_name:"Test Admin"});
    return json({id:"test-admin",full_name:"Test Admin"});
  });
  await page.goto("/en/admin/network");
  await page.locator('.network-center nav a[href$="/admin/network/infrastructure"]').click();
  const row=page.getByRole("row").filter({hasText:"edge-eu-02"});
  await row.getByRole("button",{name:"Remove"}).click();
  const dialog=page.getByRole("dialog");
  const confirm=dialog.getByRole("button",{name:"Remove node"});
  await confirm.click();
  await expect(dialog).toContainText("Disconnect active sessions first.");
  await confirm.click();
  await expect.poll(()=>refreshed).toBe(true);
  await expect(dialog).toHaveCount(0);
  await expect(row).toHaveCount(0);
});
