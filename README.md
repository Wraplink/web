This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

### Cloudflare Turnstile CAPTCHA

Create a Managed widget in [Cloudflare Turnstile](https://dash.cloudflare.com/) and configure `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in your web build environment (`.env.local` for local development, or the Docker build argument in deployment). This is a **public** site key embedded at `next build` time; rebuild after changing it. The Go backend separately requires the **private** `TURNSTILE_SECRET_KEY` at runtime. Never put the secret in the Next.js environment or frontend Docker build arguments. Both keys must be configured together for production enforcement. See the [platform deployment guide](https://github.com/Wraplink/platform#cloudflare-turnstile-captcha).


## Office location map (OpenStreetMap)

The Contact Us page and footer use a lazy-loaded OpenStreetMap iframe with a localized external map link. No API key or additional npm package is needed. The map uses the standard OpenStreetMap style, not a custom dark tile theme. External service availability and usage policies apply; retain attribution and review [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

```dotenv
NEXT_PUBLIC_OFFICE_MAP_LATITUDE=
NEXT_PUBLIC_OFFICE_MAP_LONGITUDE=
NEXT_PUBLIC_OFFICE_MAP_ZOOM=17
```

Set latitude and longitude to the verified office coordinates in decimal degrees (latitude -85 to 85, longitude -180 to 180). Both are required to show the embed; blank or invalid coordinates hide the iframe and leave a localized address-search link. Zoom defaults to 17 and is clamped to 3–19. These are public build-time values, not secrets. No altitude is needed.

For local development set these in `.env.local` and restart the development server. For standalone Docker builds set them in the Compose `.env` and rebuild. For central production use the platform `.env` and the platform Compose build arguments; restarting an existing image alone will not update the map.

### Verification and troubleshooting

- Verify the marker against the actual office location and check both Contact Us and footer in Persian and English, on desktop and mobile.
- If the iframe is absent, check both coordinate values and rebuild the web image. Confirm the deployed image is the newly built one.
- If the iframe is blank or blocked, test `https://www.openstreetmap.org` from the affected visitor network and inspect browser console/network errors, including any CSP frame restrictions. The external link remains available but may also be inaccessible if OSM is blocked. Server-side outbound proxy settings do not proxy visitor iframe requests.
- Check attribution, keyboard navigation, and older mobile browsers before production rollout. Live access from Iran is not guaranteed. The embed sends requests to a third party from the visitor browser.
- To disable the embed, clear both coordinates and rebuild/recreate only the web service. No database migration is needed.

See the [platform deployment guide](https://github.com/Wraplink/platform#office-location-map-openstreetmap) for production configuration.

[Mail Center operator guide](docs/mail-center.md)

### Homepage trust certificates

The public homepage renders `TrustCertificates` after the shared footer. Add an entry in
`src/components/trust/certificates.ts` with a unique stable `id`, title and description
keys under `Trust` in both `src/messages/{fa,en}.json`, official HTTPS `logoUrl` and
`verificationUrl`, `enabled`, numeric `order` (lowest first), and a verification `mode`.
Use `code` only for issuers requiring that image attribute. Disabling every entry hides the section.

- `external` follows the issuer link directly. eNamad uses this mode so no script intercepts the issuer link.
- `dialog` shows instructions with an official new-tab link.
- `iframe` loads the official page on demand and keeps the external link visible.
  First check the issuer's terms, redirects, CSP frame-ancestors and X-Frame-Options
  from the registered domain. A cross-origin frame load event cannot confirm success.
  Switch back to dialog or external mode if blocked. Never proxy the page.

This repository sets no application CSP. If a hosting layer enforces one, allow
`https://trustseal.enamad.ir` in homepage `img-src` for the dynamic logo. No eNamad
`frame-src` permission is needed in external mode. Add only individual approved origins
to the relevant directives when onboarding issuers. Preserve the original URL, code,
origin referrer policy and direct browser request. Verify the live logo and link from
the registered site before release. Local tests simulate issuer failure.

Run `npx playwright test homepage trust` for homepage and certificate checks.

#### Verify eNamad from Iran

From a Linux checkout of this branch, run `bash scripts/check-enamad.sh` with Bash,
getent and curl. The script sends HTTPS GETs with the registered origin as Referer,
prints redirect and framing headers plus connection timings, and discards the bodies.
It is a diagnostic only. Neither rendering nor verification contacts eNamad from the
WrapLink server. The visitor's browser requests the official logo directly and opens
the original verification URL in a new tab. Both elements use referrerpolicy="origin".
The link carries the localized accessible name. Keep the empty image alt, supplied
code attribute, capitalization and query values in sync with the issuer snippet.

- Check for a successful image response with an image MIME type and a verification
  page with the correct business and domain. HTTP 200 alone cannot confirm validity.
- If DNS succeeds but TCP times out before TLS, compare networks. No HTTP headers
  have arrived, so this cannot establish a framing restriction or a geographic block.
- Check the final document for enforced CSP frame-ancestors and X-Frame-Options.
  DENY, SAMEORIGIN or a policy excluding WrapLink can prevent cross-origin embedding.
  Missing headers do not establish issuer consent. Keep external mode unless approved.
- On an authorized registered-domain preview, use browser Network tools to confirm
  the direct image URL, Referer https://wraplink.ir/, decoded logo and native new-tab
  navigation. Check desktop and mobile from Iran. Confirm issuer and payment provider
  acceptance separately. Never use a saved seal, reverse proxy or altered headers to
  work around framing restrictions.

### Admin navigation

Edit [adminGroups](src/components/admin/adminNavigation.ts) to change the sidebar and quick-access links together. Add an `item(path, icon, englishLabel, persianLabel, ...requiredCapabilities)` in display order. Paths are relative to `/admin`. Supply every required capability, including the base capability for a restricted view such as `mail?manage=1`. Admin Home uses dashboard_view, inherited from any active admin grant. Add the page in both authenticated route trees and enforce authorization on the server.

The resolver selects the longest matching path on a segment boundary, then the most specific matching query. Details, create and edit routes inherit the matching item. It checks permissions after matching so a denied route cannot inherit a broader grant. AdminShell renders the same filtered items in both locations. Groups with multiple configured destinations get a scrolling bar even when only one is authorized. NetworkFrame retains Network's query client and styling. Pages should not add another bar.

Run `node --experimental-strip-types --test tests/admin-navigation.test.mjs` on Node 22 and `npx playwright test network.spec.ts` to check routing, permissions, link order and mobile navigation.

### User permissions

Merge and release the [backend authorization update and migration 137](https://github.com/Wraplink/backend/blob/main/docs/admin-rbac.md) first. That document maps every sidebar resource to its operations. Release the administrator directory API (backend #157) before this web build. It extends the existing permissions endpoint without a migration. Roll back web first. No new deployment variables are required.

In Users → Permissions, search the paginated table to edit an administrator. Choose Add Administrator to search active verified accounts without grants by email, username (email local part) or display name. Select an account, choose its first permissions and confirm Save. This grants access to the authorized sections and dashboard. Revoke access removes all direct grants after confirmation and requires authority over every grant. Protected accounts, including your own, are excluded. The checkboxes show direct assignments. Inherited rows come from other grants such as the legacy section bundles. Remove the parent grant to remove inherited access. Mailbox permissions and feature availability still apply. Independent payment and discount roles limit which grants an access administrator may change.

Search in English, Persian or by key. Group and global selection include filtered rows. Reset restores the loaded assignment, Cancel closes the editor, and Save opens a confirmation of all direct changes. A concurrent edit rejects the entire save. Reload the account before retrying. Server authorization is checked on every request. The shell refreshes capabilities on navigation and window focus.

Keep [the ordered resource matrix](src/components/admin/permissionMatrix.ts), [navigation and inheritance](src/components/admin/adminNavigation.ts) and the backend catalog in sync. Update both authenticated route trees. The legacy DNS editor shares the domain policy gate. Proxy and blocked networks have dedicated routes for staff without broader network grants. Run the navigation test above and `npx playwright test admin-rbac.spec.ts network.spec.ts`.

## Lint and regression checks

Run these commands with the Node version and browser dependencies used in CI.

```sh
npm run lint -- --max-warnings=0
npx tsc --noEmit
node --experimental-strip-types --test --test-timeout=10000 tests/*.test.mjs
npm run build
npx playwright test --retries=0
```

The maintenance audit found 22 errors and 24 warnings. Most came from synchronous state changes in effects, missing dependencies and unused bindings. Initialize state during render or update it in event handlers. For asynchronous reads, pass a callback with complete dependencies to `useLatestLoad` and check `isCurrent()` before committing results. Manual refreshes use the current inputs even when an earlier mutation finishes late.

Basket consumers subscribe to storage through `useBasket` so hydration starts with a consistent snapshot. Time-based plan changes use a timer to keep rendering pure. Logos and receipt previews use Next Image with optimization disabled for local SVGs and browser object URLs. CI requires zero ESLint warnings.

## Gaming DNS strategy

See [Network administration](docs/network-center.md#gaming-dns-strategy) for controls, compatibility and rollout.

See the [financial architecture and rollout notes](docs/financial-architecture.md) for staging checks and limitations.

[Crypto checkout and administration](docs/crypto-payments.md)

## Network node controls

Admin → Network → Infrastructure displays health separately from administrative status. Proxy operators can use Network → Proxy. Open Disable to review current impact and enter a reason. Enable requests synchronization. The server remains authoritative on refresh. A pending acknowledgment can outlast the HTTP request. A missing replacement may interrupt service until capacity returns. The infrastructure action uses nodes_delete and the proxy action uses proxy_update. English and Persian use the current locale and theme. Deploy after Backend migration 152 and the network services.

## Centralized provisioning

See the [Platform operator guide](https://github.com/Wraplink/platform/blob/main/docs/node-provisioning.md) before installing or upgrading. Preserve existing IDs and environment files. Stage existing DNS identities on schema 152 before Backend migration 153. New registrations on the upgraded Backend remain disabled while heartbeats and configuration sync continue. Complete controlled validation from Platform, then explicitly enable in Network administration or the wizard. Never store real environment files, private keys or inventory in Git.
