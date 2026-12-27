# Crypto payments

Use the merged finance release through migration 147 and apply Backend migration 148 before enabling the optional payment method. There is no browser-side gateway key. The server controls availability and checks each invoice again before creation. Keep the platform runtime switch and the saved policy off pending review.

## Operator workflow

1. Configure the fiat catalog, method currencies, fixed prices or currency rates, tax rules and transaction fees in the existing financial screens. Set up the crypto method for the same selected fiat currency with a 1:1 unit mapping. Keep a working card catalog. Only one crypto billing currency is selected at a time.
2. Under Config → Crypto Payments, verify the server deployment and the USDT TRON network. The platform operator provisions the BTCPay origin, approved public receiving addresses, token, webhook secret and node separately. Test the connection. Enter the minimum and maximum in fiat minor units, expiry in minutes, required confirmations and reconciliation interval. Greenfield supplies the token quote. The finance screens govern fiat conversion and fee rules. Save only after reviewing the deployment checklist.
3. Under Orders → Crypto Transactions, filter by state or search by exact order, invoice, user, address, gateway reference or transaction hash. Expand the result for price, tax, fee, history and explorer links. Reconcile requests a fresh provider and blockchain check. It cannot mark a payment as paid by hand. Recheck unresolved payments before creating replacements. Escalate wrong networks, delayed transfers, overpayments and reorganizations.
4. Existing methods_view and methods_update grants control configuration. Existing receipts_view and receipts_decide control history and rechecks. Finance management retains its separate permissions. Disable checkout before maintenance and continue reconciliation on outstanding invoices.

## Customer workflow

Choose a single eligible plan and matching currency. Select crypto at checkout and review the invoice before sending. The QR encodes only the destination address. Enter the exact USDT amount and choose TRON (TRC20). Do not send on another network, repeat a transfer on delayed confirmation, or use an expired QR. Refreshing the same tab resumes the invoice for the unchanged basket. The order appears paid only after the backend records settlement. Retain the invoice ID for support.

Run the Playwright crypto and finance specs with local mocked endpoints. The tests exercise Chromium and mobile WebKit, persisted invoices, English and Persian controls, read-only permissions and confirmed reconciliation. No wallet access is required.
