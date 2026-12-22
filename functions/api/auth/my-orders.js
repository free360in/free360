// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// MY ORDERS API
// File: functions/api/auth/my-orders.js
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
// CUSTOMER SESSION VALIDATION
// ============================================

async function getCustomer(request, env) {

  const sessionToken = readSessionCookie(request);

  if (!sessionToken) {
    return null;
  }

  const tokenHash = await hashToken(sessionToken);

  const user = await env.DB.prepare(`
    SELECT
      users.id,
      users.full_name,
      users.email,
      users.phone,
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
    ...user,
    tokenHash
  };

}

// ============================================
// UNAUTHORIZED RESPONSE
// ============================================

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

  return labels[status] || "Status Unavailable";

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

  return labels[status] || "Payment Status Unavailable";

}

// ============================================
// FORMAT ORDER ITEM
// ============================================

function formatItem(item) {

  return {

    id: item.id,

    productName: item.product_name,

    quantity: Number(item.quantity),

    unitPricePaise:
      Number(item.unit_price_paise),

    totalPaise:
      Number(item.unit_price_paise) *
      Number(item.quantity)

  };

}

// ============================================
// FORMAT CUSTOMER ORDER
// ============================================

function formatOrder(order, items) {

  const totalPaise =
    Number(order.subtotal_paise || 0);

  const advancePaise =
    Number(order.advance_paise || 0);

  const balancePaise =
    Number(order.balance_paise || 0);

  const paymentSuccessful =
    order.payment_status === "paid";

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

      order.payment_mode === "full"
        ? "Full Online Payment"
        : order.payment_mode === "advance"
          ? "Advance + Cash on Delivery"
          : "Payment Method Unavailable",

    paymentSummary: {

      currency: "INR",

      totalPaise,

      advancePaise,

      paidPaise:
        paymentSuccessful
          ? advancePaise
          : null,

      balancePaise,

      paymentSuccessful

    },

    items,

    totalItems: items.reduce(
      (total, item) => total + item.quantity,
      0
    )

  };

}

// ============================================
// GET CUSTOMER ORDER HISTORY
// ============================================

export async function onRequestGet({ request, env }) {

  try {

    // REQUIRED CONFIGURATION

    if (!env.DB) {

      return json({

        error: "Order service unavailable."

      }, 503);

    }

    // VALIDATE CUSTOMER SESSION

    const user = await getCustomer(request, env);

    if (!user) {

      return unauthorized();

    }

    // READ PAGINATION

    const url = new URL(request.url);

    const pageValue =
      url.searchParams.get("page") || "1";

    const limitValue =
      url.searchParams.get("limit") ||
      String(DEFAULT_LIMIT);

    if (
      !/^\d{1,5}$/.test(pageValue) ||
      !/^\d{1,3}$/.test(limitValue)
    ) {

      return json({

        error: "Invalid pagination settings."

      }, 400);

    }

    const page = Number(pageValue);

    const limit = Math.min(
      MAX_LIMIT,
      Number(limitValue)
    );

    if (page < 1 || limit < 1) {

      return json({

        error: "Invalid page or limit."

      }, 400);

    }

    const offset = (page - 1) * limit;

    // SESSION SECURITY CONDITION

    const sessionCheck = `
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

    const sessionBindings = [

      user.session_id,

      user.id,

      user.tokenHash

    ];

    // RETRIEVE CUSTOMER ORDERS

    const results = await env.DB.batch([

      // TOTAL ORDERS

      env.DB.prepare(`
        SELECT COUNT(*) AS total

        FROM orders

        WHERE user_id = ?

        AND ${sessionCheck}

      `).bind(

        user.id,

        ...sessionBindings

      ),

      // ORDER HISTORY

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

        AND ${sessionCheck}

        ORDER BY created_at DESC, id DESC

        LIMIT ?

        OFFSET ?

      `).bind(

        user.id,

        ...sessionBindings,

        limit,

        offset

      )

    ]);

    const totalOrders = Number(
      results[0].results?.[0]?.total || 0
    );

    const orders = results[1].results || [];

    // EMPTY ORDER HISTORY

    if (orders.length === 0) {

      return json({

        success: true,

        orders: [],

        pagination: {

          page,

          limit,

          totalOrders,

          totalPages:
            Math.ceil(totalOrders / limit),

          hasNextPage: false,

          hasPreviousPage: page > 1

        }

      });

    }

    // RETRIEVE ORDER ITEMS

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

      AND ${sessionCheck}

      ORDER BY order_items.id ASC

    `).bind(

      user.id,

      ...orderIds,

      ...sessionBindings

    ).all();

    // GROUP ITEMS BY ORDER

    const itemsByOrder = new Map();

    for (const item of itemResult.results || []) {

      if (!itemsByOrder.has(item.order_id)) {

        itemsByOrder.set(
          item.order_id,
          []
        );

      }

      itemsByOrder.get(item.order_id)
        .push(formatItem(item));

    }

    // RECHECK SESSION BEFORE RESPONSE

    const activeSession = await env.DB.prepare(`
      SELECT 1 AS active

      WHERE ${sessionCheck}

    `).bind(
      ...sessionBindings
    ).first();

    if (!activeSession) {

      return unauthorized();

    }

    // FORMAT ALL ORDERS

    const formattedOrders = orders.map(

      order => formatOrder(

        order,

        itemsByOrder.get(order.id) || []

      )

    );

    // PAGINATION SUMMARY

    const totalPages = Math.ceil(
      totalOrders / limit
    );

    // SUCCESS RESPONSE

    return json({

      success: true,

      orders: formattedOrders,

      pagination: {

        page,

        limit,

        totalOrders,

        totalPages,

        hasNextPage: page < totalPages,

        hasPreviousPage: page > 1

      }

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to retrieve orders. Please try again."

    }, 500);

  }

}

// ============================================
// BLOCK UNSUPPORTED POST REQUESTS
// ============================================

export function onRequestPost() {

  return json({

    error: "Method not allowed."

  }, 405, {

    "Allow": "GET"

  });

}
