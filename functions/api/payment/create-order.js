import { priceForDelivery } from "./bengaluru-pricing.js";

import {
  hashToken,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "../auth/auth-utils.js";

// FREE360 — Mandatory Customer Authentication
// Complete checkout API
// Frontend login redirect and integration tests pending.
// Payment reconciliation and idempotency pending.

const SESSION_CHECK = `
  EXISTS (
    SELECT 1
    FROM user_sessions
    INNER JOIN users
      ON users.id = user_sessions.user_id
    WHERE user_sessions.id = ?
    AND user_sessions.user_id = ?
    AND user_sessions.token_hash = ?
    AND user_sessions.revoked_at IS NULL
    AND datetime(user_sessions.expires_at) > datetime('now')
    AND users.account_status = 'active'
  )
`;

const CATALOG = Object.freeze({
  "Lavender Flow Case": 49900,
  "Midnight Matte Case": 54900,
  "Ocean Wave Case": 49900,
  "Signature 360° Skin": 0,
  "Vivo V29 Mobile Case, Anti-Yellow Transparent Protective Case": 16900,
  "Vivo V29 Mobile Case, Elegant Look Protective Cover": 14900
});

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function unauthorized() {
  return json({
    success: false,
    authenticated: false,
    code: "LOGIN_REQUIRED",
    error: "Please log in to your FREE360 account before checkout."
  }, 401, {
    "Set-Cookie": clearSessionCookie()
  });
}

function badRequest(error) {
  return json({
    success: false,
    error
  }, 400);
}

async function getCustomerSession(request, env) {
  const token = readSessionCookie(request);

  if (!token) return null;

  const tokenHash = await hashToken(token);

  const session = await env.DB.prepare(`
    SELECT
      users.id AS user_id,
      user_sessions.id AS session_id
    FROM user_sessions
    INNER JOIN users
      ON users.id = user_sessions.user_id
    WHERE user_sessions.token_hash = ?
    AND user_sessions.revoked_at IS NULL
    AND datetime(user_sessions.expires_at) > datetime('now')
    AND users.account_status = 'active'
    LIMIT 1
  `).bind(tokenHash).first();

  if (!session) return null;

  return {
    userId: session.user_id,
    sessionId: session.session_id,
    tokenHash
  };
}

async function isSessionActive(env, session) {
  const active = await env.DB.prepare(`
    SELECT 1 AS active
    WHERE ${SESSION_CHECK}
  `).bind(
    session.sessionId,
    session.userId,
    session.tokenHash
  ).first();

  return Boolean(active);
}

export async function onRequestPost({ request, env }) {
  try {

    // BACKEND CONFIGURATION

    if (
      !env.DB ||
      !env.RAZORPAY_KEY_ID ||
      !env.RAZORPAY_KEY_SECRET
    ) {
      return json({
        success: false,
        error: "Payment backend is not configured yet."
      }, 503);
    }

    // SAME ORIGIN PROTECTION

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    // MANDATORY CUSTOMER LOGIN

    const session = await getCustomerSession(
      request,
      env
    );

    if (!session) {
      return unauthorized();
    }

    // REQUEST VALIDATION

    let body;

    try {
      body = await request.json();
    } catch {
      return badRequest("Invalid checkout request.");
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return badRequest("Invalid checkout request.");
    }

    const {
      customer,
      items,
      paymentOption,
      advance,
      deliveryMode = "standard"
    } = body;

    if (
      !customer ||
      typeof customer !== "object" ||
      Array.isArray(customer) ||
      !Array.isArray(items) ||
      items.length < 1 ||
      items.length > 4
    ) {
      return badRequest(
        "Missing or invalid checkout details."
      );
    }

    // CUSTOMER DETAILS

    const required = [
      "name",
      "email",
      "phone",
      "houseFlat",
      "area",
      "city",
      "state",
      "pincode"
    ];

    for (const key of required) {
      if (
        typeof customer[key] !== "string" ||
        !customer[key].trim()
      ) {
        return badRequest(`Please enter ${key}.`);
      }
    }

    if (
      customer.landmark != null &&
      typeof customer.landmark !== "string"
    ) {
      return badRequest("Invalid landmark.");
    }

    if (
      customer.phoneModel != null &&
      typeof customer.phoneModel !== "string"
    ) {
      return badRequest("Invalid phone model.");
    }

    const name = customer.name.trim();

    const email = customer.email
      .trim()
      .toLowerCase();

    let phone = customer.phone.replace(/\D/g, "");

    if (
      phone.length === 12 &&
      phone.startsWith("91")
    ) {
      phone = phone.slice(2);
    }

    const houseFlat = customer.houseFlat.trim();
    const area = customer.area.trim();
    const landmark = (customer.landmark || "").trim();
    const city = customer.city.trim();
    const state = customer.state.trim();
    const pincode = customer.pincode.trim();
    const phoneModel = (customer.phoneModel || "").trim();

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return badRequest(
        "Enter a valid email address."
      );
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return badRequest(
        "Enter a valid 10-digit Indian mobile number."
      );
    }

    if (!/^[1-9]\d{5}$/.test(pincode)) {
      return badRequest(
        "Enter a valid 6-digit PIN code."
      );
    }

    if (
      name.length > 80 ||
      email.length > 160 ||
      houseFlat.length > 140 ||
      area.length > 160 ||
      landmark.length > 140 ||
      city.length > 100 ||
      state.length > 80 ||
      phoneModel.length > 120
    ) {
      return badRequest(
        "One or more checkout fields are too long."
      );
    }

    const textFields = [
      name,
      email,
      houseFlat,
      area,
      landmark,
      city,
      state,
      phoneModel
    ];

    if (
      textFields.some(value =>
        /[\u0000-\u001F\u007F<>]/.test(value)
      )
    ) {
      return badRequest(
        "Invalid characters in checkout details."
      );
    }

    // SERVER-SIDE CART VALIDATION

    let subtotal = 0;

    const cleanItems = [];
    const seenItems = new Set();

    for (const item of items) {

      if (
        !item ||
        typeof item.name !== "string" ||
        !Object.hasOwn(CATALOG, item.name)
      ) {
        return badRequest("Invalid cart item.");
      }

      const unit = CATALOG[item.name];
      const qty = Number(item.qty);

      if (
        !Number.isInteger(qty) ||
        qty < 1 ||
        qty > 5 ||
        seenItems.has(item.name)
      ) {
        return badRequest("Invalid cart item.");
      }

      seenItems.add(item.name);

      subtotal += unit * qty;

      cleanItems.push({
        name: item.name,
        unit,
        qty
      });
    }

    if (subtotal <= 0) {
      return badRequest(
        "Add an eligible mobile case before checkout."
      );
    }

    // Existing complimentary skin rules preserved.
    // Final skin eligibility and device compatibility
    // validation remain pending.

    // Server-owned delivery discounts and flat delivery fee.
    // Fail closed on non-Bengaluru attempts to select special modes.
    let pricing;
    try {
      pricing = priceForDelivery(subtotal, { city, state, pincode }, deliveryMode);
    } catch {
      return badRequest("Invalid delivery option for this address.");
    }
    const chargeTotal = pricing.totalPaise;

    // PAYMENT OPTIONS

    const selectedOption = String(
      paymentOption ?? advance ?? ""
    );

    let paymentMode;
    let paymentAmountPaise;
    let balancePaise;

    if (selectedOption === "full") {

      paymentMode = "full";
      paymentAmountPaise = chargeTotal;
      balancePaise = 0;

    } else if (
      selectedOption === "30" ||
      selectedOption === "30.00"
    ) {

      paymentMode = "advance";
      paymentAmountPaise = 3000;
      balancePaise = chargeTotal - 3000;

    } else {

      return badRequest(
        "Please select a valid payment option."
      );
    }

    if (
      !Number.isSafeInteger(paymentAmountPaise) ||
      paymentAmountPaise <= 0 ||
      paymentAmountPaise > chargeTotal ||
      balancePaise < 0
    ) {
      return badRequest("Invalid payment amount.");
    }

    const fulfillmentLabel =
      deliveryMode === "pickup" ? "BENGALURU STORE PICKUP" :
      deliveryMode === "instant" ? "BENGALURU INSTANT DELIVERY (FLAT INR 100)" :
      "STANDARD HOME DELIVERY";

    const legacyAddress = [
      fulfillmentLabel,
      houseFlat,
      area,
      landmark
    ].filter(Boolean).join(", ");

    // RECHECK SESSION BEFORE PAYMENT CREATION

    if (!(await isSessionActive(env, session))) {
      return unauthorized();
    }

    // CREATE RAZORPAY ORDER

    const receipt = `f360_${crypto.randomUUID()
      .replace(/-/g, "")
      .slice(0, 20)}`;

    const auth = btoa(
      `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
    );

    const rp = await fetch(
      "https://api.razorpay.com/v1/orders",
      {
        method: "POST",
        headers: {
          "Authorization": `Basic ${auth}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          amount: paymentAmountPaise,
          currency: "INR",
          receipt,
          notes: {
            store: "FREE360",
            payment_mode: paymentMode,
            fulfillment: deliveryMode,
            discount_paise: String(pricing.discountPaise),
            shipping_paise: String(pricing.shippingPaise)
          }
        }),
        signal: AbortSignal.timeout(15000)
      }
    );

    let rpData;

    try {
      rpData = await rp.json();
    } catch {
      return json({
        success: false,
        error: "Invalid payment provider response."
      }, 502);
    }

    if (
      !rp.ok ||
      typeof rpData?.id !== "string" ||
      !/^order_[a-zA-Z0-9]+$/.test(rpData.id) ||
      Number(rpData.amount) !== paymentAmountPaise ||
      rpData.currency !== "INR"
    ) {

      console.error(
        "FREE360_PAYMENT_PROVIDER_ERROR",
        rp.status
      );

      return json({
        success: false,
        error: "Payment provider could not create the order."
      }, 502);
    }

    // AUTOMATIC CUSTOMER ACCOUNT LINKING

    const orderId = crypto.randomUUID();
    const userId = session.userId;

    // Account ownership is determined exclusively
    // by the authenticated server-side session.
    // Delivery contact details may differ from
    // the customer's verified account contacts.

    const orderValues = [
      orderId,
      name,
      email,
      phone,
      phoneModel || "Not provided",
      legacyAddress,
      city,
      state,
      pincode,
      chargeTotal,
      paymentAmountPaise,
      balancePaise,
      rpData.id,
      "created",
      "awaiting_payment",
      houseFlat,
      area,
      landmark,
      paymentMode,
      userId
    ];

    // The selected device is recorded for fulfilment. Compatibility still
    // needs to be confirmed separately.

    const placeholders = orderValues
      .map(() => "?")
      .join(", ");

    const insertOrder = env.DB.prepare(`
      INSERT INTO orders (
        id,
        customer_name,
        email,
        phone,
        phone_model,
        address,
        city,
        state,
        pincode,
        subtotal_paise,
        advance_paise,
        balance_paise,
        razorpay_order_id,
        payment_status,
        order_status,
        house_flat,
        area,
        landmark,
        payment_mode,
        user_id
      )
      SELECT ${placeholders}
      WHERE ${SESSION_CHECK}
    `).bind(
      ...orderValues,
      session.sessionId,
      session.userId,
      session.tokenHash
    );

    // SAVE ORDER ITEMS

    const statements = [insertOrder];

    for (const item of cleanItems) {

      statements.push(
        env.DB.prepare(`
          INSERT INTO order_items (
            order_id,
            product_name,
            unit_price_paise,
            quantity
          )
          SELECT ?, ?, ?, ?
          WHERE EXISTS (
            SELECT 1
            FROM orders
            WHERE id = ?
            AND user_id = ?
          )
        `).bind(
          orderId,
          item.name,
          item.unit,
          item.qty,
          orderId,
          userId
        )
      );
    }

    // AUTOMATIC ORDER TRACKING HISTORY

    statements.push(
      env.DB.prepare(`
        INSERT INTO order_status_history (
          id,
          order_id,
          status,
          description,
          created_at
        )
        SELECT ?, ?, ?, ?, ?
        WHERE EXISTS (
          SELECT 1
          FROM orders
          WHERE id = ?
          AND user_id = ?
        )
      `).bind(
        crypto.randomUUID(),
        orderId,
        "awaiting_payment",
        `Order created. ${fulfillmentLabel}. Base INR ${(subtotal / 100).toFixed(2)}; discount INR ${(pricing.discountPaise / 100).toFixed(2)}; delivery INR ${(pricing.shippingPaise / 100).toFixed(2)}; payable INR ${(chargeTotal / 100).toFixed(2)}. Awaiting payment.`,
        new Date().toISOString(),
        orderId,
        userId
      )
    );

    // ATOMIC DATABASE BATCH

    const results = await env.DB.batch(statements);

    if (
      Number(results[0]?.meta?.changes || 0) !== 1
    ) {
      return unauthorized();
    }

    if (
      results.length !== statements.length ||
      results.some(result =>
        result.success === false ||
        Number(result.meta?.changes || 0) !== 1
      )
    ) {

      console.error(
        "FREE360_ORDER_BATCH_INCOMPLETE"
      );

      return json({
        success: false,
        error: "Unable to complete order creation."
      }, 500);
    }

    // SUCCESS RESPONSE

    return json({
      success: true,
      authenticated: true,
      accountLinked: true,

      keyId: env.RAZORPAY_KEY_ID,
      razorpayOrderId: rpData.id,

      orderId,
      amount: paymentAmountPaise,
      currency: "INR",

      paymentMode,
      subtotal,
      totalPaise: chargeTotal,
      deliveryMode,
      bengaluruEligible: pricing.bengaluru,
      discountPercent: pricing.discountPercent,
      discountPaise: pricing.discountPaise,
      shippingPaise: pricing.shippingPaise,
      originalSubtotalPaise: subtotal,
      balancePaise,

      paymentStatus: "created",
      orderStatus: "awaiting_payment"

    }, 200);

  } catch {

    console.error(
      "FREE360_CREATE_ORDER_ERROR"
    );

    return json({
      success: false,
      error: "Unable to start checkout. Please try again."
    }, 500);
  }
}

// UNSUPPORTED HTTP METHODS

function methodNotAllowed() {
  return json({
    success: false,
    error: "Method not allowed."
  }, 405, {
    "Allow": "POST"
  });
}

export function onRequestGet() {
  return methodNotAllowed();
}

export function onRequestPut() {
  return methodNotAllowed();
}

export function onRequestPatch() {
  return methodNotAllowed();
}

export function onRequestDelete() {
  return methodNotAllowed();
}

export function onRequestOptions() {
  return methodNotAllowed();
}

export function onRequestHead() {
  return methodNotAllowed();
}

// END OF FREE360 AUTHENTICATED CHECKOUT API

