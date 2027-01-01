# Admin operations

The authenticated layout uses AdminShell on admin routes. The account dashboard remains available from the sidebar. The compact desktop preference uses wl-admin-compact. Mobile uses a dismissible drawer. The active child follows the URL and the menu retains localized and existing unprefixed routes.

| Group | Destinations |
| --- | --- |
| Overview | Admin Home |
| Users | User management, permissions, authentication |
| Orders | Orders and payment reviews including wallet receipts |
| Plans | Plans and starter plans |
| Network | Overview, online users, DNS queries, agents, domain policies, content protection |
| Tickets | Support and contact messages |
| Mail | Inbox, accounts and domains |
| Config | Email notifications, payment methods and discounts |

Domain policy access remains independent of monitoring. Each child uses its own effective grant. Quick actions inherit destination permissions. Create user opens the existing registration flow with normal verification, captcha and terms. It grants no bypass. Mail management requires both mail_center and mail_manage.

## Data flow

Deploy Wraplink/backend PR 154 and migrations 134 and 135 first. The API origin is unchanged. No new browser secrets, SMTP settings or production variables are needed. Run the usual npm ci, npm run build and deployment process. Roll back Web before the API if necessary.

GET /api/v1/admin/access/operations serves the shell. The home page requests reportOnly=1 with inclusive from and to dates in Asia/Tehran. React Query shares the queue request, refreshes visible views every two minutes and supports manual retry. DNS and proxy health reuse the existing network endpoints. GET /api/v1/admin/mail/unread summarizes granted inboxes. The client never connects to mail protocols.

Each active queue has one notification. PUT /api/v1/admin/access/operations/reads saves the displayed versions for the current administrator. The bell counts unread categories. Menu badges continue counting outstanding items even after acknowledgment. Offline agents are high priority. Receipts, open tickets and failures require review. New and In Progress contact messages require attention regardless of age. Unread mail is informational. An unavailable source is distinct from an empty queue.

Snapshots include registered users, subscriptions active, expired or due within seven days, and network presence. The reporting range affects new users, order creation, activations, popular plans and revenue. Confirmed, active and expired orders count as successful. A pending order with a failed payment may appear in both metrics. Revenue sums successful subscription payments in minor units by currency and completion date, excluding wallet funding. Growth compares the preceding equivalent period when positive. Live bandwidth is session traffic, grouped by current user mode. It is not billed consumption. See Backend docs/admin-operations.md for exact definitions.

## Checks and troubleshooting

Run npm run build, npx tsc --noEmit and npx playwright test. Set ADMIN_AXE_PATH to a local axe-core/axe.min.js for additional serious and critical accessibility checks in admin-operations.spec.ts. Browser fixtures exercise the UI independently of the PostgreSQL and Docker tests. Use matching Playwright Chromium and WebKit binaries. If system Chrome crashes, install the matching headless shell and unset PLAYWRIGHT_CHROMIUM_EXECUTABLE.

On missing sections inspect /admin/access/me permissions. Check migrations 134 and 135 for read failures, mailbox grants and Dovecot TLS for mail, heartbeat freshness for agent counts and proxy enablement for missing nodes. Reopen the user dashboard to change the saved theme.

## Contact messages

Under Tickets → Contact messages, search across all messages or filter by status. The Action Center opens ?status=actionable. New and In Progress count toward Tickets alongside open support tickets for which the administrator has permission. Answered and Closed remain searchable and can be reopened. Historical messages default to New because prior responses cannot be inferred. Review this backlog after migration.

Select a status and save. This records the authenticated administrator and timestamp without sending email. The list shows the last change. Backend retains the transition history. PATCH /api/v1/admin/contact-messages/{id}/status requires the current message version and contact_messages permission. If another administrator saved first, the list refreshes and shows a conflict notice. Saving refreshes both queue counts and the message list. The notification read flag never changes message status. No new environment keys are required.

## Config → Edge selection strategy and Edge failover

These pages follow Gaming DNS strategy in both Config navigations. Use domains_view for read-only access and domains_save to update. The pages read the current revision and require confirmation. If the setting is unavailable, check backend migration 148, shared allocations and permissions. Refresh after another administrator saves.

Leave the common IPv4/IPv6 selector off until every DNS Control has upgraded. Session is recommended. Domain assigns by hostname, Client IP prefers a stable node after authorization, and Round robin rotates new sessions. Switching strategy changes the scope on the next synchronized lookup and may interrupt traffic. Existing sockets cannot migrate.

Edge failover sets automatic replacement, heartbeat timeout, missed windows, recovery reports, cooldown, maximum replacements per binding and comma-separated draining IDs. Use exact registered IDs. Missing replicas or exhausted limits fail closed. Draining preserves healthy assignments. A recovered agent accepts new sessions after recovery and never takes back a healthy replacement automatically.

## CNAME-Aware Session Affinity

In Admin → Config, open CNAME-Aware Session Affinity immediately after Edge
failover. Both locales use the same ordered navigation. Viewing requires
domain access and editing requires domains_save. Upgrade Backend and every
DNS controller before Web. Leave the feature off until approved. Enable
session selection first. A managed alias then receives its own edge answer
while direct canonical queries retain independent policy.

The proposed depth is 8 (1–16), maximum TTL 30 seconds (1–300), and diagnostics
are off. No relationships are stored. Confirm, wait for the server readback,
refresh and verify the values. On conflict reload before editing again.
Disable this feature before changing strategy or rolling back. Changes use
the existing policy refresh interval, without a restart or environment edit.
