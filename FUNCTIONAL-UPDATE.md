# FREE360 functional update

This ZIP contains the updated source from the supplied project archive. The homepage design was deferred. The source adds a My Account link and a saved-address selector needed by the checkout flow.

## What changed

- Fixed a script syntax error that prevented the storefront and cart from running. Checkout now checks the customer session and returns the signed-in customer to their cart and delivery form.
- Connected the dashboard to change email, delete account, saved addresses and saved devices. Account deletion requires the current password and explicit confirmation. Past orders are retained and detached from the deleted account.
- Added missing checkout and order-history schema for fresh databases. Checkout now stores the selected phone model as a customer preference. Actual case compatibility still depends on a verified product-to-model catalog.
- Connected payment capture to the order status timeline. The existing Checkout callback and a new signed Razorpay webhook use the same confirmation path. Repeated messages for the same captured payment keep a single confirmation history entry.

## Local verification

- Mobile Chromium covered cart add, open and quantity changes, email sign-in and checkout return, saved-address selection and dashboard rendering.
- A fresh SQLite database applied all seven migrations. API checks covered order ownership, both payment modes and webhook retries, order tracking, address changes, saved devices, email change and deletion of a disposable account.
- The API tests used simulated Razorpay and Resend responses. Cloudflare Preview and the provider dashboards remain the next integration checks.

## Preview configuration

1. Use a Cloudflare Pages preview and a separate D1 test database. A fresh test database can apply migrations 0001 through 0007 in order. Checkout and account functions require the D1 binding named `DB`.
2. Before applying migration 0006 to an existing database, compare the existing orders columns and tracking table with that migration. The supplied code already referenced columns that were absent from the ZIP's migrations. An existing database may have them through earlier manual SQL. Apply only the missing columns and prepare a compatible migration for that database history.
3. Use Razorpay Test Mode with `RAZORPAY_KEY_ID` and encrypted `RAZORPAY_KEY_SECRET`. Configure the preview webhook at `/api/payment/webhook` for `payment.captured` and set the matching encrypted `RAZORPAY_WEBHOOK_SECRET`. Delivery and signature verification should be checked in the provider dashboard.
4. Configure `RESEND_API_KEY` and `OTP_SECRET` as encrypted secrets for email OTP. The existing email provider uses the verified sender `otp@free360.in`.
5. Check both payment options, callback and webhook confirmation, order history, tracking, address selection, email change and account deletion with a dedicated test account before opening the live checkout.

## Remaining launch work

- Mobile number change and public mobile OTP signup require the production OTP provider setup and end-to-end verification. Existing mobile password login is still available.
- Social sign-ins and outbound order status notifications still need implementation and provider configuration. The current order timeline updates for checkout and confirmed payment. Shipping milestones need a fulfillment source.
- Existing production D1 schema verification, Cloudflare Preview, real Razorpay Test Mode, a full security review, live payment configuration and launch are pending.
