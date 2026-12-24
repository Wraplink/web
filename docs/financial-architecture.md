# Financial rollout plan

Merge Backend first, then Web, then Platform. Platform compose.yml runs migrate against services/backend/migrations before startup. Check the actual service checkout revisions. Never deploy from a stale copy.

Backend migrations 10 and 12 store plan prices, wallet balances and payments as bigint minor units with currency. Subscriptions snapshot prices for purchase and renewal. Keep historical values and codes untouched. wallet_card_handler assumes IRR. payment_method_settings uses card/isp/crypto, distinct from payment method identifiers. deposit_service settles development deposits. Review handlers decide manual receipts. No production gateway callback route was identified in httpserver. Confirm each provider contract before enabling it.

First add an opt-in currency catalog, exact arithmetic and immutable records. Then add validated rate history and fixed plan prices, followed by dated tax and fee rules. Feed the existing checkout_handler discount quote's payable amount into calculations. Grouped checkout locks subscriptions, rejects discounts and mixed currencies. Bind payment verification to immutable attempts before activation. Extend section_grants and existing HTTP routes before exposing admin controls and customer quotes. operation_reports already groups gross payments by currency and Tehran day. Reconcile tax separately before reporting revenue.

Web plan-format, Basket, Checkout, Orders and PaymentReview use IRR versus two decimals. AdminPlans defaults to IRR and Wallet uses an IRR constant. Replace formatting with exact localized minor-unit rendering, then integrate Config and customer selection after API verification. Test all migrations against PostgreSQL, replay callbacks and refunds, check authorization and exercise both locales before enabling anything. No jurisdiction inference from currency or IP. Legal rules require operator review.

The shared formatMinor helper accepts exact integer strings or safe integers. Existing responses still use JSON numbers. Unsafe numeric inputs render a dash because precision was already lost. Currency precision defaults to the browser’s ISO data unless supplied explicitly. Run Node 22 with --experimental-strip-types --test tests/*.test.mjs. Currency selection, configuration and checkout quote integration remain unavailable.

Users and Permissions lists six independent finance grants under payment methods. Apply Backend migration 143 before assigning them. This grants no new rights to existing payment administrators.

Delegation of these six grants requires both access administration and payment review authority. Neither role alone implies any of the new grants.
