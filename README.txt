FREE360 WEBSITE - COMPLETE DESIGN + BACKEND INTEGRATION PACKAGE
===============================================================

WHAT IS INCLUDED
- Responsive FREE360 homepage with premium styling.
- Announcement bar and free 360-degree skin claim popup.
- Claim form backend endpoint with privacy consent and separate optional marketing consent.
- Phone brand/model finder (selection is currently a session-only guide; it does not guarantee compatibility).
- Shop by brand strip, product catalogue cards, category filters and cart drawer.
- Reviews layout clearly marked as sample placeholders. Replace with genuine customer reviews only.
- About, Contact (support email, orders email, WhatsApp Business) and Privacy Policy pages.
- Checkout form with phone model, delivery details and ₹30/₹50 advance + remaining COD display.
- Cloudflare Pages Functions for Razorpay order creation and payment verification.
- Cloudflare D1 schema for orders, order items and free-skin claims.
- wrangler.toml prefilled with the D1 database ID already supplied for the FREE360 project.

IMPORTANT STATUS
This is a complete implementation package for the agreed current scope, but it is NOT yet a live store and must not accept real customer payments yet.
Razorpay merchant onboarding/KYC and bank settlement approval cannot be completed by the website code. Since the user is under 18, a parent/guardian must own or supervise the business/payment account and complete any provider-required verification lawfully. Do not enter false age, identity, business or bank details.

PAYMENT GATEWAY STATUS
- Checkout integration code is present.
- Razorpay API credentials have NOT been configured.
- D1 migration has NOT been applied by this ZIP.
- Cloudflare Pages Functions have NOT been deployed.
- Test-mode end-to-end payment has NOT been run.
- Live mode is NOT enabled.

BEFORE ANY DEPLOYMENT
1. An adult account owner/guardian should review the business, payment and legal details.
2. Confirm the product catalogue, exact prices, phone compatibility, shipping charges, refund/return rules and advance-payment terms.
3. In Cloudflare Pages, bind the existing D1 database to the Pages project using binding name DB.
4. Apply the included migration to the existing database only after reviewing the SQL and confirming it has not already been applied:
   npx wrangler d1 migrations apply free360-orders --remote
5. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET as Cloudflare Pages environment variables/secrets. Never place the secret in frontend code, ZIP shared publicly, Git history or chat.
6. Use Razorpay TEST mode keys only for initial integration tests. Test successful payment, failure, dismissal, duplicate requests, and order status handling.
7. Deploy with Cloudflare Pages Functions support through Git integration or Wrangler. A simple static drag-and-drop upload will not build the functions folder.
8. Complete provider website review, merchant activation, payment method enablement and settlement checks before considering live payments.
9. Before public launch, add and test payment webhooks, idempotency/reconciliation, refund/cancellation process, authenticated admin order management, customer data access controls and operational monitoring.

PRODUCT CATALOGUE
The server-side allowlist in functions/api/payment/create-order.js currently includes only the three sample cases shown on the homepage and the free skin item. Synchronize the catalogue and server-side prices with the real products before orders are enabled. Do not rely on browser-side prices.

CLAIM FORM
Claim records are stored in the D1 skin_claims table. The form requires privacy consent; marketing consent is optional and separately stored. Add a clear retention/deletion process and an authenticated way for the business to handle customer requests before launch.

CONTACT
support@free360.in
orders@free360.in
WhatsApp Business: +91 86605 31550

SECURITY NOTES
- Never ask customers for OTPs, UPI PINs, card PINs or banking passwords.
- Never expose RAZORPAY_KEY_SECRET to browser code.
- Do not publish fake customer reviews or unverified product compatibility claims.
- Keep test and live environments separate.
