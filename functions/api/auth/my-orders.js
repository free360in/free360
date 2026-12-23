Dono APIs review ho gayi hain. Ab implementation shuru karte hain.

File 1/2 — my-orders.js

Updates: Session security, customer order isolation, pagination, payment summary, secure error logging aur consistent API responses.

GitHub: [Edit my-orders.js](https://github.com/free360in/free360/edit/main/functions/api/auth/my-orders.js?utm_source=chatgpt.com)

Commit message: Improve customer order history API and session security

Purana complete code remove karke neeche wala code paste karo, commit karo aur deployment check karke D bhejo.

Note: COD collection aur refund ki actual amounts database mein verify hone tak unhe automatically assume nahi karenge. Existing payment fields compatible rakhe hain. Runtime testing abhi pending hai.

Complete replacement code

// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// MY ORDERS API
// ============================================

import {
  json,
  hashToken,
  readSessionCookie,
  clearSessionCookie
} from "./auth-utils.js";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

// ============================================
// SESSION SECURITY
// ============================================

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

async function getCustomer(request, env) {
  const sessionToken = readSessionCookie(request);

  if (!sessionToken) {
    return null;
  }

  const tokenHash = await hashToken(sessionToken);

  const user = await env.DB.prepare(`
    SELECT
      users.id,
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

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    sessionId: user.session_id,
    tokenHash
  };
}

function sessionBindings(user) {
  return [
    user.sessionId,
    user.id,
    user.tokenHash
  ];
}

async function isSessionActive(env, user) {
  const result = await env.DB.prepare(`
    SELECT 1 AS active
    WHERE ${SESSION_CHECK}
  `).bind(
    ...sessionBindings(user)
  ).first();

  return Boolean(result);
}

function unauthorized() {
  return json({
    success: false,
    authenticated: false,
    error: "Please log in to view your orders."
  }, 401, {
    "Set-Cookie": clearSessionCookie()
  });
}

// ============================================
// ORDER STATUS LABELS
// ============================================

function getOrderStatusLabel(status) {
  const labels = {
    awaiting_payment: "Awaiting Payment",
    confirmed: "Order Confirmed",
    processing: "Processing",
    packed: "Packed",
    shipped: "Shipped",
    out_for_delivery: "Out for Delivery",
    delivered: "Delivered",
    cancelled: "Cancelled",
    returned: "Returned",
    refunded: "Refunded"
  };

  return Object.hasOwn(labels, status)
    ? labels[status]
    : "Status Unavailable";
}

// ============================================
// PAYMENT STATUS LABELS
// ============================================

function getPaymentStatusLabel(status, mode) {
  if (status === "paid") {
    return mode === "advance"
      ? "Advance Payment Successful"
      : "Payment Successful";
  }

  const labels = {
    created: "Payment Pending",
    pending: "Payment Pending",
    failed: "Payment Failed",
    refunded: "Payment Refunded",
    partially_refunded: "Partially Refunded"
  };

  return Object.hasOwn(labels, status)
    ? labels[status]
    : "Payment Status Unavailable";
}

function getPaymentModeLabel(mode) {
  if (mode === "full") {
    return "Full Online Payment";
  }

  if (mode === "advance") {
    return "Advance + Cash on Delivery";
  }

  return "Payment Method Unavailable";
}

// ============================================
// PAYMENT SUMMARY
// ============================================

function formatPayment(order) {
  const totalPaise = Number(
    order.subtotal_paise || 0
  );

  const advancePaise = Number(
    order.advance_paise || 0
  );

  const balancePaise = Number(
    order.balance_paise || 0
  );

  const paymentSuccessful =
    order.payment_status === "paid";

  const refunded =
    order.payment_status === "refunded";

  const partiallyRefunded =
    order.payment_status === "partially_refunded";

  const onlinePaidPaise = paymentSuccessful
    ? advancePaise
    : null;

  return {
    currency: "INR",

    totalPaise,

    advancePaise,

    paidPaise: onlinePaidPaise,

    onlinePaidPaise,

    balancePaise,

    paymentSuccessful,

    refunded,

    partiallyRefunded,

    codApplicable:
      order.payment_mode === "advance",

    codCollectionVerified: false,

    refundAmountPaise: null
  };
}

// ============================================
// FORMAT ORDER ITEM
// ============================================

function formatItem(item) {
  const quantity = Number(item.quantity);

  const unitPricePaise = Number(
    item.unit_price_paise
  );

  return {
    id: item.id,

    productName: item.product_name,

    quantity,

    unitPricePaise,

    totalPaise:
      quantity * unitPricePaise
  };
}

// ============================================
// FORMAT ORDER
// ============================================

function formatOrder(order, items) {
  return {
    orderId: order.id,

    createdAt: order.created_at,

    orderStatus: order.order_status,

    orderStatusLabel:
      getOrderStatusLabel(order.order_status),

    paymentStatus: order.payment_status,

    paymentStatusLabel:
      getPaymentStatusLabel(
        order.payment_status,
        order.payment_mode
      ),

    paymentMode: order.payment_mode,

    paymentModeLabel:
      getPaymentModeLabel(order.payment_mode),

    paymentSummary:
      formatPayment(order),

    items,

    totalItems: items.reduce(
      (total, item) => total + item.quantity,
      0
    )
  };
}

// ============================================
// PAGINATION
// ============================================

function readPagination(request) {
  const url = new URL(request.url);

  const pageValue =
    url.searchParams.get("page") ?? "1";

  const limitValue =
    url.searchParams.get("limit") ??
    String(DEFAULT_LIMIT);

  if (
    !/^\d{1,5}$/.test(pageValue) ||
    !/^\d{1,3}$/.test(limitValue)
  ) {
    return null;
  }

  const page = Number(pageValue);

  const limit = Math.min(
    MAX_LIMIT,
    Number(limitValue)
  );

  if (page < 1 || limit < 1) {
    return null;
  }

  return {
    page,
    limit,
    offset: (page - 1) * limit
  };
}

function formatPagination(
  page,
  limit,
  totalOrders
) {
  const totalPages = Math.ceil(
    totalOrders / limit
  );

  return {
    page,

    limit,

    totalOrders,

    totalPages,

    hasNextPage:
      page < totalPages,

    hasPreviousPage:
      page > 1
  };
}

// ============================================
// GET CUSTOMER ORDERS
// ============================================

export async function onRequestGet({
  request,
  env
}) {
  try {
    if (!env.DB) {
      return json({
        success: false,
        error: "Order service unavailable."
      }, 503);
    }

    const user = await getCustomer(
      request,
      env
    );

    if (!user) {
      return unauthorized();
    }

    const pagination = readPagination(
      request
    );

    if (!pagination) {
      return json({
        success: false,
        error: "Invalid pagination settings."
      }, 400);
    }

    const {
      page,
      limit,
      offset
    } = pagination;

    const bindings = sessionBindings(user);

    // ========================================
    // RETRIEVE CUSTOMER ORDERS
    // ========================================

    const results = await env.DB.batch([

      env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM orders
        WHERE user_id = ?
        AND ${SESSION_CHECK}
      `).bind(
        user.id,
        ...bindings
      ),

      env.DB.prepare(`
        SELECT
          id,
          subtotal_paise,
          advance_paise,
          balance_paise,
          payment_mode,
          payment_status,
          order_status,
          created_at
        FROM orders
        WHERE user_id = ?
        AND ${SESSION_CHECK}
        ORDER BY created_at DESC, id DESC
        LIMIT ?
        OFFSET ?
      `).bind(
        user.id,
        ...bindings,
        limit,
        offset
      )

    ]);

    const totalOrders = Number(
      results[0].results?.[0]?.total || 0
    );

    const orders =
      results[1].results || [];

    // ========================================
    // EMPTY ORDER HISTORY
    // ========================================

    if (orders.length === 0) {

      if (
        !await isSessionActive(env, user)
      ) {
        return unauthorized();
      }

      return json({
        success: true,

        authenticated: true,

        orders: [],

        pagination: formatPagination(
          page,
          limit,
          totalOrders
        )
      });
    }

    // ========================================
    // RETRIEVE PURCHASED ITEMS
    // ========================================

    const orderIds = orders.map(
      order => order.id
    );

    const placeholders = orderIds
      .map(() => "?")
      .join(",");

    const itemResult = await env.DB.prepare(`
      SELECT
        order_items.id,
        order_items.order_id,
        order_items.product_name,
        order_items.unit_price_paise,
        order_items.quantity
      FROM order_items
      INNER JOIN orders
        ON orders.id = order_items.order_id
      WHERE orders.user_id = ?
      AND order_items.order_id IN (
        ${placeholders}
      )
      AND ${SESSION_CHECK}
      ORDER BY order_items.id ASC
    `).bind(
      user.id,
      ...orderIds,
      ...bindings
    ).all();

    // ========================================
    // GROUP ORDER ITEMS
    // ========================================

    const itemsByOrder = new Map();

    for (
      const item of itemResult.results || []
    ) {
      if (
        !itemsByOrder.has(item.order_id)
      ) {
        itemsByOrder.set(
          item.order_id,
          []
        );
      }

      itemsByOrder
        .get(item.order_id)
        .push(formatItem(item));
    }

    // ========================================
    // FINAL SESSION VALIDATION
    // ========================================

    if (
      !await isSessionActive(env, user)
    ) {
      return unauthorized();
    }

    // ========================================
    // FORMAT ORDER HISTORY
    // ========================================

    const formattedOrders = orders.map(
      order => formatOrder(
        order,
        itemsByOrder.get(order.id) || []
      )
    );

    // ========================================
    // SUCCESS RESPONSE
    // ========================================

    return json({
      success: true,

      authenticated: true,

      orders: formattedOrders,

      pagination: formatPagination(
        page,
        limit,
        totalOrders
      )
    });

  } catch {
    console.error(
      "FREE360_MY_ORDERS_ERROR"
    );

    return json({
      success: false,

      error:
        "Unable to retrieve orders. Please try again."
    }, 500);
  }
}

// ============================================
// UNSUPPORTED METHODS
// ============================================

function methodNotAllowed() {
  return json({
    success: false,
    error: "Method not allowed."
  }, 405, {
    "Allow": "GET"
  });
}

export function onRequestPost() {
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
