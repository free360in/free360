import {
  hashToken,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "../auth/auth-utils.js";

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
    AND datetime(user_sessions.expires_at)
        > datetime('now')
    AND users.account_status = 'active'
  )
`;

async function getCustomerSession(
  request,
  env
) {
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
    AND datetime(user_sessions.expires_at)
        > datetime('now')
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

function unauthorized() {
  return json({
    success: false,
    authenticated: false,
    error: "Your session has expired. Please log in again."
  }, 401, {
    "Set-Cookie": clearSessionCookie()
  });
}

export async function onRequestPost({
  request,
  env
}) {
  try {
    if (
      !env.DB ||
      !env.RAZORPAY_KEY_ID ||
      !env.RAZORPAY_KEY_SECRET
    ) {
      return json({
        error: "Payment backend is not configured yet."
      }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    const sessionToken =
      readSessionCookie(request);

    const session =
      await getCustomerSession(request, env);

    if (sessionToken && !session) {
      return unauthorized();
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        error: "Invalid checkout request."
      }, 400);
    }

    const {
      customer,
      items,
      paymentOption,
      advance
    } = body || {};

    if (
      !customer ||
      typeof customer !== "object" ||
      Array.isArray(customer) ||
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 4
    ) {
      return json({
        error: "Missing or invalid checkout details."
      }, 400);
    }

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
        return json({
          error: `Please enter ${key}.`
        }, 400);
      }
    }

    const name = customer.name.trim();

    const email = customer.email
      .trim()
      .toLowerCase();

    let phone = customer.phone.replace(
      /\D/g,
      ""
    );

    if (
      phone.startsWith("91") &&
      phone.length === 12
    ) {
      phone = phone.slice(2);
    }

    const houseFlat =
      customer.houseFlat.trim();

    const area = customer.area.trim();

    const landmark = String(
      customer.landmark || ""
    ).trim();

    const city = customer.city.trim();

    const state = customer.state.trim();

    const pincode =
      customer.pincode.trim();

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return json({
        error: "Enter a valid email address."
      }, 400);
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return json({
        error: "Enter a valid 10-digit Indian mobile number."
      }, 400);
    }

    if (!/^[1-9]\d{5}$/.test(pincode)) {
      return json({
        error: "Enter a valid 6-digit PIN code."
      }, 400);
    }

    if (
      name.length > 80 ||
      email.length > 160 ||
      houseFlat.length > 140 ||
      area.length > 160 ||
      landmark.length > 140 ||
      city.length > 100 ||
      state.length > 80
    ) {
      return json({
        error: "One or more checkout fields are too long."
      }, 400);
    }

    const textFields = [
      name,
      email,
      houseFlat,
      area,
      landmark,
      city,
      state
    ];

    if (
      textFields.some(value =>
        /[\u0000-\u001F\u007F<>]/.test(value)
      )
    ) {
      return json({
        error: "Invalid characters in checkout details."
      }, 400);
    }

    const catalog = {
      "Lavender Flow Case": 49900,
      "Midnight Matte Case": 54900,
      "Ocean Wave Case": 49900,
      "Signature 360° Skin": 0
    };

    let subtotal = 0;

    const cleanItems = [];
    const seenItems = new Set();

    for (const item of items) {
      if (
        !item ||
        typeof item.name !== "string" ||
        !Object.hasOwn(catalog, item.name)
      ) {
        return json({
          error: "Invalid cart item."
        }, 400);
      }

      const unit = catalog[item.name];

      const qty = Number(item.qty);

      if (
        !Number.isInteger(qty) ||
        qty < 1 ||
        qty > 5 ||
        seenItems.has(item.name)
      ) {
        return json({
          error: "Invalid cart item."
        }, 400);
      }

      seenItems.add(item.name);

      subtotal += unit * qty;

      cleanItems.push({
        name: item.name,
        unit,
        qty
      });
    }

    if (subtotal < 1) {
      return json({
        error: "Add an eligible mobile case before checkout."
      }, 400);
    }

    let paymentMode;
    let paymentAmountPaise;
    let balancePaise;

    const selectedOption = String(
      paymentOption ?? advance ?? ""
    );

    if (selectedOption === "full") {
      paymentMode = "full";
      paymentAmountPaise = subtotal;
      balancePaise = 0;

    } else if (
      selectedOption === "30" ||
      selectedOption === "30.00"
    ) {
      paymentMode = "advance";
      paymentAmountPaise = 3000;
      balancePaise = subtotal - 3000;

    } else {
      return json({
        error: "Please select a valid payment option."
      }, 400);
    }

    if (
      !Number.isSafeInteger(paymentAmountPaise) ||
      paymentAmountPaise <= 0 ||
      paymentAmountPaise > subtotal ||
      balancePaise < 0
    ) {
      return json({
        error: "Invalid payment amount."
      }, 400);
    }

    const legacyAddress = [
      houseFlat,
      area,
      landmark
    ].filter(Boolean).join(", ");

    if (session) {
      const active = await env.DB.prepare(`
        SELECT 1 AS active
        WHERE ${SESSION_CHECK}
      `).bind(
        session.sessionId,
        session.userId,
        session.tokenHash
      ).first();

      if (!active) {
        return unauthorized();
      }
    }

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
            payment_mode: paymentMode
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
        error: "Payment provider could not create the order."
      }, 502);
    }

    const orderId = crypto.randomUUID();

    const userId =
      session?.userId || null;

    const orderValues = [
      orderId,
      name,
      email,
      phone,
      "Not provided",
      legacyAddress,
      city,
      state,
      pincode,
      subtotal,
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

    const orderColumns = `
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
    `;

    const placeholders =
      orderValues.map(() => "?").join(", ");

    let insertOrder;

    if (session) {
      insertOrder = env.DB.prepare(`
        INSERT INTO orders (
          ${orderColumns}
        )
        SELECT ${placeholders}
        WHERE ${SESSION_CHECK}
      `).bind(
        ...orderValues,
        session.sessionId,
        session.userId,
        session.tokenHash
      );

    } else {
      insertOrder = env.DB.prepare(`
        INSERT INTO orders (
          ${orderColumns}
        )
        VALUES (${placeholders})
      `).bind(
        ...orderValues
      );
    }

    const statements = [
      insertOrder
    ];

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
          )
        `).bind(
          orderId,
          item.name,
          item.unit,
          item.qty,
          orderId
        )
      );
    }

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
        )
      `).bind(
        crypto.randomUUID(),
        orderId,
        "awaiting_payment",
        "Order created. Awaiting payment.",
        new Date().toISOString(),
        orderId
      )
    );

    const results = await env.DB.batch(
      statements
    );

    if (
      Number(results[0]?.meta?.changes || 0) !== 1
    ) {
      if (session) {
        return unauthorized();
      }

      return json({
        error: "Unable to save your order."
      }, 500);
    }

    return json({
      success: true,

      keyId: env.RAZORPAY_KEY_ID,

      razorpayOrderId: rpData.id,

      amount: paymentAmountPaise,

      currency: "INR",

      orderId,

      paymentMode,

      subtotal,

      balancePaise,

      accountLinked: Boolean(userId),

      authenticated: Boolean(session)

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

function json(
  data,
  status = 200,
  headers = {}
) {
  return new Response(
    JSON.stringify(data),
    {
      status,

      headers: {
        "Content-Type":
          "application/json; charset=utf-8",

        "Cache-Control": "no-store",

        ...headers
      }
    }
  );
}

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
