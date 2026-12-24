# Network administration

Baseline web 43f560a and backend 11f4896. Reviewed dns-control a2adeda, edge-agent 4b2017e, edge-proxy cd878a1, platform b8e6ab7 and route-discovery 44fec50. Keep pending accounting, proxy authentication, profile export and bandwidth work independent.

## Capability map and plan

Keep AdminLayoutGate and locale routes. Add permission-filtered links, then compose read-only summaries, separate inventory from overview and extend the existing policy and session views. Verify with browser fixtures and the existing suites. All paths below are relative to /api/v1/admin/network.

| Section | Reads and operations | Access |
| --- | --- | --- |
| Overview | dns-controls, agents, sessions, dns-queries, proxy/nodes, optional content-protection | network_monitor, domain_policies for protection |
| Config → Connection lifecycle | GET/PUT connection-lifecycle | lifecycle_manage (inherited from network_manage) |
| Config → Gaming DNS strategy | GET domains strategy/revision, PUT gaming-dns-strategy | domains_view; domains_save for changes |
| Infrastructure (Agents) | dns-controls, agents, route-agent-ips for agent route status, DELETE nodes/{type}/{id} | network_monitor; nodes_delete for changes |
| User IP reservations | GET ip-reservations by IP, email or user ID; DELETE ip-reservations/{id} after confirmation | network_monitor; ip_release for release |
| Public IP inventory | route-agent-ips, agents and TCP/UDP probes | network_monitor |
| Proxy | proxy/nodes, proxy/authorizations and proxy management actions | proxy_view; proxy_update and proxy_revoke for changes |
| Policies | domains list, PUT, DELETE, wildcard validation, route-agent-ips, proxy-blocked-networks GET/PUT | domain_policies |
| Sessions | sessions, POST disconnect with reason, disconnect-commands | network_monitor, network_manage for disconnect and status |
| Monitoring | dns-queries filters, policy links, clear-all, session byte counters, read-only usage/holds | network_monitor, network_manage to clear |
| Protection | content-protection settings, custom rules, source, sync, rollback, snapshots, node readiness | domain_policies |

Registration and heartbeats remain service-driven. Sessions are bounded to 500 most recent reports. Transport modes such as SNI cannot establish Gaming or Developer membership. No global daily byte buckets, SNI or Full Route free capacity counters or admin event stream are available. User-specific usage and events cannot substitute for them.

## Rollout and verification

Deploy Wraplink/backend#149 before the web client. Older servers silently ignore the optional protocol parameter. No migrations or new configuration are needed. Both localized and unprefixed network URLs continue to resolve. Public IP inventory is available at /admin/network/public-ip-inventory. Infrastructure remains at /admin/network/infrastructure for node health and offline removal. User IP reservations has its own Network page at /admin/network/ip-reservations. Connection lifecycle is in Config and retains its authorized URL /admin/network/connection-lifecycle. Gaming DNS strategy is also in Config at /admin/gaming-dns-strategy. Manage proxy nodes and authorizations only at /admin/network/proxy. The unified node-health table still includes proxy agents for monitoring and offline node removal.

Proxy usage is the reported count of recent online sessions. Free slots are the sum of nonnegative capacity less sessions on enabled, online proxy nodes. This is separate from route and SNI limits. The traffic bars compare uploaded and downloaded bytes from current sessions at refresh time. DNS totals cover retained reports. Protection readiness is the reported ready flag on each node.

Run the Playwright network, node-removal, proxy-blocked-networks and content-protection specs for the administration flow. Browser fixtures only run under tests. Production uses the existing authenticated API client.

## Gaming DNS strategy

Admin → Config → Gaming DNS strategy displays the backend strategy to domains_view users. Domain policies remains a separate Network page. Only domains_save users can submit a change. Selective is recommended. Hijack All sends unmatched names to dynamic TLS SNI and can disrupt UDP or non-TLS traffic. Explicit policies always win. The setting is independent of user connection modes, theme and locale.

Upgrade Web after migration 138, backend, edge agents and DNS Control. If the control is absent check permissions, the domains GET response and policy loading errors. A legacy backend omits gaming_dns_strategy and hides the form. Recheck the revision after saving and wait for agent heartbeats and DNS TTLs. Restore Selective before rolling back Web. See DNS Control docs/gaming-strategy.md for the PS5 checklist.
