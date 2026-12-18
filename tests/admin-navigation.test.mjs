import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  adminGroups,
  adminNavigation,
} from "../src/components/admin/adminNavigation.ts";

const all = adminGroups.flatMap((group) =>
  group.items.flatMap((item) => item.permissions),
);
function resolve(route, caps = all) {
  const url = new URL(route, "https://example.org");
  return adminNavigation(url.pathname, url.searchParams, caps);
}
test("every sidebar destination resolves to its ordered siblings in both route trees", () => {
  for (const group of adminGroups) {
    for (const item of group.items) {
      const path = item.href.split("?")[0];
      for (const prefix of ["", "/[locale]"])
        assert.ok(
          existsSync(
            "src/app" + prefix + "/(authenticated)" + path + "/page.tsx",
          ),
          path,
        );
      for (const locale of ["", "/en", "/fa"]) {
        const { active, current } = resolve(locale + item.href);
        assert.equal(current, item);
        assert.deepEqual(active.items, group.items);
        assert.equal(active.hasSubmenus, group.items.length > 1);
      }
    }
  }
});
test("nested pages select the longest segment match and ignore unrelated queries", () => {
  for (const path of [
    "users/42/edit",
    "plans/create",
    "network/infrastructure/42",
    "domain-policies/1/edit",
  ]) {
    assert.equal(
      resolve("/fa/admin/" + path + "/?page=2").current.path,
      path.split(/\/(?:42|1|create)/)[0],
    );
  }
  assert.equal(resolve("/admin/users-extra").active, undefined);
  assert.equal(
    resolve("/admin/mail/?unread=1&manage=1").current.path,
    "mail?manage=1",
  );
});
test("permissions preserve sidebar order and prevent restricted child fallback", () => {
  const paths = (route, caps) =>
    resolve(route, caps).active?.items.map((item) => item.path);
  assert.deepEqual(paths("/admin/network", ["network_monitor"]), [
    "network",
    "network/online-users",
    "network/dns-queries",
    "network/infrastructure",
  ]);
  assert.deepEqual(paths("/admin/domain-policies", ["domain_policies"]), [
    "domain-policies",
    "network/content-protection",
  ]);
  assert.equal(
    paths("/admin/network/content-protection/edit", ["network_monitor"]),
    undefined,
  );
  assert.deepEqual(paths("/admin/mail", ["mail_center"]), ["mail"]);
  for (const cap of ["mail_manage", "mail_center"])
    assert.equal(paths("/admin/mail?manage=1", [cap]), undefined);
});
