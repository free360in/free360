// FREE360 - ORDER DETAILS AND TRACKING API
// File: functions/api/auth/order-details.js
// Runtime testing pending.
// Invoice, COD collection and refund amounts
// require separate verified database records.

import {
  json,
  hashToken,
  readSessionCookie,
  clearSessionCookie
} from "./auth-utils.js";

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

  if (!sessionToken) return null;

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

  if (!user) return null;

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
    error: "Please log in to view order details."
  }, 401, {
    "Set-Cookie": clearSessionCookie()
  });
}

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
    refunded:
      order.payment_status === "refunded",
    partiallyRefunded:
      order.payment_status === "partially_refunded",
    codApplicable:
      order.payment_mode === "advance",
    codCollectionVerified: false,
    refundAmountPaise: null
  };
}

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
    totalPaise: quantity * unitPricePaise
  };
}

function buildTimeline(order, history) {
  const stages = [
    "awaiting_payment",
    "confirmed",
    "processing",
    "packed",
    "shipped",
    "out_for_delivery",
    "delivered"
  ];

  const terminalStatuses = [
    "cancelled",
    "returned",
    "refunded"
  ];

  const currentStatus = order.order_status;

  const isTerminal = terminalStatuses.includes(
    currentStatus
  );

  const currentIndex = stages.indexOf(
    currentStatus
  );

  const timeline = stages.map((status, index) => {
    const event = history.find(
      item => item.status === status
    );

    const current =
      currentStatus === status;

    const completed =
      Boolean(event) ||
      current ||
      (
        !isTerminal &&
        currentIndex >= 0 &&
        index < currentIndex
      );

    return {
      status,
      label: getOrderStatusLabel(status),
      completed,
      current,
      pending: !completed && !isTerminal,
      description: event?.description || null,
      completedAt: event?.created_at || null,
      inferred: completed && !event && !current
    };
  });

  if (isTerminal) {
    const event = history.find(
      item => item.status === currentStatus
    );

    timeline.push({
      status: currentStatus,
      label: getOrderStatusLabel(currentStatus),
      completed: true,
      current: true,
      pending: false,
      description: event?.description || null,
      completedAt: event?.created_at || null,
      inferred: false
    });
  }

  return timeline;
}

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

    const url = new URL(request.url);

    const orderId = String(
      url.searchParams.get("orderId") || ""
    ).trim();

    if (
      !orderId ||
      orderId.length > 80 ||
      !/^[a-zA-Z0-9-]+$/.test(orderId)
    ) {
      return json({
        success: false,
        error: "Please provide a valid Order ID."
      }, 400);
    }

    const bindings = sessionBindings(user);

    const results = await env.DB.batch([

      env.DB.prepare(`
        SELECT
          id,
          customer_name,
          email,
          phone,
          phone_model,
          address,
          house_flat,
          area,
          landmark,
          city,
          state,
          pincode,
          subtotal_paise,
          advance_paise,
          balance_paise,
          payment_mode,
          payment_status,
          order_status,
          created_at
        FROM orders
        WHERE id = ?
        AND user_id = ?
        AND ${SESSION_CHECK}
        LIMIT 1
      `).bind(
        orderId,
        user.id,
        ...bindings
      ),

      env.DB.prepare(`
        SELECT
          order_items.id,
          order_items.product_name,
          order_items.unit_price_paise,
          order_items.quantity
        FROM order_items
        INNER JOIN orders
          ON orders.id = order_items.order_id
        WHERE orders.id = ?
        AND orders.user_id = ?
        AND ${SESSION_CHECK}
        ORDER BY order_items.id ASC
      `).bind(
        orderId,
        user.id,
        ...bindings
      ),

      env.DB.prepare(`
        SELECT
          order_status_history.status,
          order_status_history.description,
          order_status_history.created_at
        FROM order_status_history
        INNER JOIN orders
          ON orders.id = order_status_history.order_id
        WHERE orders.id = ?
        AND orders.user_id = ?
        AND ${SESSION_CHECK}
        ORDER BY
          order_status_history.created_at DESC,
          order_status_history.id DESC
        LIMIT 100
      `).bind(
        orderId,
        user.id,
        ...bindings
      )

    ]);

    if (
      !await isSessionActive(env, user)
    ) {
      return unauthorized();
    }

    const order = results[0].results?.[0];

    if (!order) {
      return json({
        success: false,
        error: "Order not found."
      }, 404);
    }

    const items = (
      results[1].results || []
    ).map(formatItem);

    const history =
      results[2].results || [];

    const timeline = buildTimeline(
      order,
      history
    );

    return json({
      success: true,
      authenticated: true,

      order: {
        orderId: order.id,

        createdAt: order.created_at,

        orderStatus: order.order_status,

        orderStatusLabel:
          getOrderStatusLabel(
            order.order_status
          ),

        paymentStatus:
          order.payment_status,

        paymentStatusLabel:
          getPaymentStatusLabel(
            order.payment_status,
            order.payment_mode
          ),

        paymentMode:
          order.payment_mode,

        paymentModeLabel:
          getPaymentModeLabel(
            order.payment_mode
          ),

        customer: {
          fullName: order.customer_name,
          email: order.email,
          phone: order.phone,
          phoneModel: order.phone_model
        },

        deliveryAddress: {
          houseFlat: order.house_flat || "",
          area: order.area || "",
          landmark: order.landmark || "",
          city: order.city,
          state: order.state,
          pincode: order.pincode,
          fullAddress: order.address,
          country: "India"
        },

        paymentSummary:
          formatPayment(order),

        items,

        totalItems: items.reduce(
          (total, item) =>
            total + item.quantity,
          0
        ),

        tracking: {
          currentStatus:
            order.order_status,

          currentStatusLabel:
            getOrderStatusLabel(
              order.order_status
            ),

          timeline,

          history: history.map(event => ({
            status: event.status,

            label: getOrderStatusLabel(
              event.status
            ),

            description:
              event.description || null,

            createdAt: event.created_at
          }))
        },

        invoice: {
          available: false,
          downloadUrl: null
        }
      }
    });

  } catch {
    console.error(
      "FREE360_ORDER_DETAILS_ERROR"
    );

    return json({
      success: false,
      error:
        "Unable to retrieve order details. Please try again."
    }, 500);
  }
}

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
