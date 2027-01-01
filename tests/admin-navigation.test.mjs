import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  adminGroups,
  adminNavigation,
} from "../src/components/admin/adminNavigation.ts";

const navigationCaps = adminGroups.flatMap((group) =>
  group.items.flatMap((item) => item.permissions),
);
function resolve(route, caps = navigationCaps) {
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
    "network/public-ip-inventory",
    "network/ip-reservations",
    "network/proxy",
  ]);
  assert.deepEqual(paths("/admin/network/connection-lifecycle", ["lifecycle_manage"]), [
    "network/connection-lifecycle",
  ]);
  assert.deepEqual(paths("/admin/network/connection-lifecycle", ["lifecycle_manage", "domains_view", "email_view", "methods_view", "discounts_view"]), [
    "network/connection-lifecycle",
    "gaming-dns-strategy",
    "edge-selection",
    "edge-failover",
    "cname-affinity",
    "email-notifications",
    "crypto-payments",
    "payment-methods",
    "discounts",
  ]);
  assert.equal(resolve("/admin/gaming-dns-strategy", ["domains_view"]).active.en, "Config");
  assert.equal(resolve("/fa/admin/gaming-dns-strategy", ["domains_save"]).active.en, "Config");
  assert.equal(resolve("/admin/gaming-dns-strategy", ["network_manage"]).active, undefined);
  assert(!paths("/admin/network", ["network_manage", "domain_policies"]).includes("network/connection-lifecycle"));
  assert(!paths("/admin/network", ["network_manage", "domain_policies"]).includes("gaming-dns-strategy"));
  assert.equal(
    paths("/admin/network/connection-lifecycle", ["network_monitor"]),
    undefined,
  );
  assert.equal(
    resolve("/fa/admin/network/connection-lifecycle", ["network_manage"]).current.path,
    "network/connection-lifecycle",
  );
  assert.deepEqual(paths("/admin/domain-policies", ["domain_policies"]), [
    "network/blocked",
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

import {
  all,
  resources,
  toggle,
  descriptions,
  assigned,
} from "../src/components/admin/permissionMatrix.ts";
import { effectiveGrants } from "../src/components/admin/adminNavigation.ts";
test("matrix covers unique assignable resources without access or accidental escalation", () => {
  assert.equal(all.length, 70);
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(new Set(all), new Set(Object.keys(descriptions)));
  assert(!all.includes("access"));
  for (const group of adminGroups)
    for (const item of group.items)
      if (item.path !== "access") assert(resources[item.path]);
  assert.deepEqual(toggle(toggle([], all), all), []);
  assert.deepEqual(
    toggle(["users", "plans_view"], ["plans_view", "plans_save"]),
    ["users", "plans_view", "plans_save"],
  );
  assert.deepEqual(
    assigned({
      sections: ["users"],
      paymentReview: true,
      discountAdmin: false,
    }),
    ["users", "payment_review"],
  );
  assert(effectiveGrants(["network_manage"]).has("proxy_revoke"));
  assert(!effectiveGrants(["proxy_update"]).has("proxy_revoke"));
  assert(!effectiveGrants(["tickets_view"]).has("tickets_reply"));
  assert(!resolve("/admin/network/online-users", ["proxy_view"]).active);
  assert(!resolve("/admin/network/public-ip-inventory", ["proxy_view"]).active);
  assert(!resolve("/admin/network/ip-reservations", ["proxy_view"]).active);
  assert(resolve("/fa/admin/network/ip-reservations", ["network_monitor"]).active);
  assert(resolve("/admin/network/ip-reservations", ["ip_release"]).active);
  assert(!effectiveGrants(["network_monitor"]).has("ip_release"));
  assert.deepEqual(resources["network/ip-reservations"], ["ip_release"]);
  assert(resolve("/fa/admin/network/public-ip-inventory", ["network_monitor"]).active);
  assert(resolve("/fa/admin/network/proxy", ["proxy_update"]).active);
  assert(!resolve("/admin/access", ["users"]).active);
  assert(resolve("/admin/dns/domains", ["domain_policies"]).active);
  assert(!resolve("/admin", []).active);
});
test("finance configuration follows sidebar order and each resource has a dedicated permission",()=>{
 const group=adminGroups.find(g=>g.en==="Config");
 const paths=group.items.map(i=>i.path);
 assert.deepEqual(paths.slice(paths.indexOf("currencies"),paths.indexOf("currencies")+3),["currencies","tax","transaction-fees"]);
 assert(resolve("/en/admin/currencies",["rates_manage","currencies_view"]).active);
 assert(!resolve("/en/admin/tax",["fees_manage"]).active);
 assert(!effectiveGrants(["payment_methods"]).has("currencies_manage"));
});

test("crypto configuration and reconciliation use separate grants",()=>{
 const config=adminGroups.find(group=>group.en==="Config");
 assert(config.items.some(item=>item.path==="crypto-payments"));
 for(const locale of ["en","fa"]){
  const settings="/"+locale+"/admin/crypto-payments";
  const history="/"+locale+"/admin/crypto-transactions";
  assert(resolve(settings,["methods_view"]).active);
  assert(!resolve(settings,["receipts_view"]).active);
  assert(resolve(history,["receipts_view"]).active);
  assert(!resolve(history,["methods_view"]).active);
 }
 assert(!effectiveGrants(["methods_view"]).has("methods_update"));
 assert(!effectiveGrants(["receipts_view"]).has("receipts_decide"));
});
test("independent finance roles do not flow from general administration", () => {
  assert(effectiveGrants(["rates_manage"]).has("currencies_view"));
  assert(!effectiveGrants(["rates_manage"]).has("currencies_manage"));
  assert(!effectiveGrants(["payment_methods"]).has("fees_manage"));
  assert(!effectiveGrants(["access"]).has("wallet_decide"));
  assert(!effectiveGrants(["receipts_view"]).has("receipts_decide"));
  assert(effectiveGrants(["discount_admin"]).has("discounts_create"));
  assert(!effectiveGrants(["discounts_email"]).has("discounts_create"));
});

test("factory reset is access-administrator only and appears last in Config", () => {
  const routes = ["/admin/factory-reset", "/fa/admin/factory-reset"];
  for (const route of routes) {
    assert.equal(resolve(route, ["access"]).current.path, "factory-reset");
    assert.equal(resolve(route, ["access"]).active.en, "Config");
    for (const cap of ["users", "network_manage", "payment_methods", "discount_admin", "email_settings"]) {
      assert.equal(resolve(route, [cap]).active, undefined);
    }
  }
  assert.equal(adminGroups.find((group) => group.en === "Config").items.at(-1).path, "factory-reset");
  assert.deepEqual(resources["factory-reset"], []);
});

test("edge configuration inherits domain permissions in both locales", () => {
  for (const path of ["edge-selection", "edge-failover", "cname-affinity"]) {
    for (const locale of ["en", "fa"]) {
      const url = "/" + locale + "/admin/" + path;
      for (const grant of ["domains_view", "domains_save"])
        assert.equal(resolve(url, [grant]).active.en, "Config");
      assert.equal(resolve(url, ["network_manage"]).active, undefined);
    }
  }
});
