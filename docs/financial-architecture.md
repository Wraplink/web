# Financial rollout plan

Merge Backend first, then Web, then Platform. Platform compose.yml runs migrate against services/backend/migrations before startup. Check the actual service checkout revisions. Never deploy from a stale copy.

Backend migrations 10 and 12 store plan prices, wallet balances and payments as bigint minor units with currency. Subscriptions snapshot prices for purchase and renewal. Keep historical values and codes untouched. wallet_card_handler assumes IRR. payment_method_settings uses card/isp/crypto, distinct from payment method identifiers. deposit_service settles development deposits. Review handlers decide manual receipts. No production gateway callback route was identified in httpserver. Confirm each provider contract before enabling it.

First add an opt-in currency catalog, exact arithmetic and immutable records. Then add validated rate history and fixed plan prices, followed by dated tax and fee rules. Feed the existing checkout_handler discount quote's payable amount into calculations. Grouped checkout locks subscriptions, rejects discounts and mixed currencies. Bind payment verification to immutable attempts before activation. Extend section_grants and existing HTTP routes before exposing admin controls and customer quotes. operation_reports already groups gross payments by currency and Tehran day. Reconcile tax separately before reporting revenue.

Web plan-format, Basket, Checkout, Orders and PaymentReview use IRR versus two decimals. AdminPlans defaults to IRR and Wallet uses an IRR constant. Replace formatting with exact localized minor-unit rendering, then integrate Config and customer selection after API verification. Test all migrations against PostgreSQL, replay callbacks and refunds, check authorization and exercise both locales before enabling anything. No jurisdiction inference from currency or IP. Legal rules require operator review.

The shared formatMinor helper accepts exact integer strings or safe integers. Existing responses still use JSON numbers. Unsafe numeric inputs render a dash because precision was already lost. Currency precision defaults to the browser’s ISO data unless supplied explicitly. Run Node 22 with --experimental-strip-types --test tests/*.test.mjs.

Users and Permissions lists six independent finance grants under the corresponding Config resources. Apply Backend migration 143 before assigning them. This grants no new rights to existing payment administrators.

Delegation of these six grants requires both access administration and payment review authority. Neither role alone implies any of the new grants.

## Administrator guide

Deploy Web only against Backend migrations through 147. Existing NEXT_PUBLIC_API_BASE_URL and BACKEND_INTERNAL_URL settings continue to select the API. Do not put bank credentials, payment keys or rate provider secrets in Web.

1. In Users → Permissions assign only the required grants. Currency managers and rate managers inherit currency viewing. A report viewer needs receipt decision authority as well to record a verified refund or settlement. Configuration and quick links share the admin navigation definitions.
2. In Config → Currencies load a currency into the form. Use the existing code and precision when editing. The stored monetary unit never changes. Add a new code with both localized names, symbol, ISO code, precision, increment and order. To retire it, disable it. Set one enabled base and one enabled default. IRR represents whole Rials. Toman is an optional presentation with ten Rials per Toman.
3. Map card to each supported currency. Set the bank unit scale, lower and upper limits. For a USD cents contract use USD, 2 decimals and divisor 1. For a whole Toman contract use IRR, payment code IRT, zero decimals and divisor 10. Only enable pairs actually supported by the destination account. Mapping a disabled processor does not enable it.
4. Save fixed prices by plan code or add a manual rate using target major units per source major unit. A blank effective time starts now. Hours are measured from the effective time. Use explicit UTC timestamps for scheduled changes. Fixed prices override conversion. A stale rate with no fixed price removes that option.
5. In Config → Tax save a global or jurisdiction-specific version. 750 basis points means 7.5%. Assign verified customer profiles or exemptions by user UUID. Inclusive pricing extracts existing tax. Tax on customer fees is additive. In Transaction Fees select order, net or gross basis and customer or merchant payer. Give all flat amounts and limits a currency. Blank currency and method select a global percentage rule. Effective periods are start inclusive and end exclusive. Use individual feature switches after testing each configuration.
6. Financial reports group original payments by currency, method, status and settlement currency. Enter both dates or neither. Record completed transfers only after bank reconciliation. Enter the numeric order number without WL-, the unique bank reference and minor-unit amounts. A blank provider cost means unknown. Settlement is net of actual bank deductions. Recording never initiates a payment or changes service access.

## Customer behavior and recovery

Guests retain currency on this device. Signed-in customers also have a server preference. Changing currency reloads available plans and clears the previous discount selection for revalidation. Renewals through the market use the same pricing as purchases. With all switches off the legacy wallet and card paths remain available. Configured checkout offers the existing reviewed card path only. Wallet top-ups retain their verified IRR convention.

The basket is repriced from plan codes. A signed-in quote shows tax and customer fees before confirmation. Confirming locks the selected transfer before revealing card details. A quote may expire before confirmation. Refresh it before sending money. Keep the checkout open until receipt upload. If the page is lost after a transfer, contact payment review with the bank reference instead of transferring again. Verify receipt totals in order history. Historical amounts never use current rates.

Run `npm run lint -- --max-warnings=0`, `npm run build`, `node --experimental-strip-types --test --test-concurrency=1 tests/*.test.mjs` and `npx playwright test tests/browser/finance.spec.ts`. If currency choices disappear, check method availability, destination cards, increments, source validity and configured limits. For a 403 verify the specific grant. For a 409 compare the quote, currency, expiry and recorded bank references before retrying. Revert Web before Backend and retain the additive database schema for outstanding receipts.

## Verification and administration

Backend 147 is required for account preferences. The signed-in preference takes precedence over a guest preference, then the active default is used. Home, pricing and market use the same catalog. Cart prices from browser storage are never authoritative. The review screen confirms the expected amount and currency against the transfer record. The payment operator remains responsible for confirming that the bank received the transfer.

For role checks use a viewer and a separately delegated reviewer. Verify that only the reviewer with financial report access can submit bank references. The browser suite covers Config ordering, light and dark skins, Persian reconciliation, record-only entries, guest preferences, confirmation and historical receipts. Its HTTP fixtures are separate from the real PostgreSQL handler tests in Backend CI.
