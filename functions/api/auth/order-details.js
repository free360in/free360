// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// ORDER DETAILS & TRACKING TIMELINE API
// File: functions/api/auth/order-details.js
// ============================================

import {
  json,
  hashToken,
  readSessionCookie,
  clearSessionCookie
} from "./auth-utils.js";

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

    error: "Please log in to view order details."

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

// ============================================
// TRACKING TIMELINE
// ============================================

function buildTimeline(order, history) {

  const stages = [

    {
      status: "confirmed",
      label: "Order Confirmed"
    },

    {
      status: "processing",
      label: "Processing"
    },

    {
      status: "packed",
      label: "Packed"
    },

    {
      status: "shipped",
      label: "Shipped"
    },

    {
      status: "out_for_delivery",
      label: "Out for Delivery"
    },

    {
      status: "delivered",
      label: "Delivered"
    }

  ];

  const terminalStatuses = [

    "cancelled",

    "returned",

    "refunded"

  ];

  const isTerminal = terminalStatuses.includes(
    order.order_status
  );

  const currentIndex = stages.findIndex(
    stage => stage.status === order.order_status
  );

  const timeline = stages.map((stage, index) => {

    const event = history.find(
      item => item.status === stage.status
    );

    const isCurrent =
      order.order_status === stage.status;

    const completed =
      Boolean(event) ||
      (
        !isTerminal &&
        currentIndex >= 0 &&
        index <= currentIndex
      );

    return {

      status: stage.status,

      label: stage.label,

      completed,

      current: isCurrent,

      pending: !completed && !isTerminal,

      description: event?.description || null,

      completedAt: event?.created_at || null

    };

  });

  if (isTerminal) {

    const event = history.find(
      item => item.status === order.order_status
    );

    timeline.push({

      status: order.order_status,

      label: getOrderStatusLabel(
        order.order_status
      ),

      completed: true,

      current: true,

      pending: false,

      description: event?.description || null,

      completedAt: event?.created_at || null

    });

  }

  return timeline;

}

// ============================================
// FORMAT ORDER ITEMS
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

    totalPaise: quantity * unitPricePaise

  };

}

// ============================================
// GET COMPLETE ORDER DETAILS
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

    // READ ORDER ID

    const url = new URL(request.url);

    const orderId = String(

      url.searchParams.get("orderId") || ""

    ).trim();

    // VALIDATE ORDER ID

    if (

      !orderId ||

      orderId.length > 80 ||

      !/^[a-zA-Z0-9-]+$/.test(orderId)

    ) {

      return json({

        error: "Please provide a valid Order ID."

      }, 400);

    }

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

    // ========================================
    // RETRIEVE ORDER DATA
    // ========================================

    const results = await env.DB.batch([

      // CUSTOMER ORDER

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

        AND ${sessionCheck}

        LIMIT 1

      `).bind(

        orderId,

        user.id,

        ...sessionBindings

      ),

      // ORDER ITEMS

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

        AND ${sessionCheck}

        ORDER BY order_items.id ASC

      `).bind(

        orderId,

        user.id,

        ...sessionBindings

      ),

      // ORDER STATUS HISTORY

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

        AND ${sessionCheck}

        ORDER BY

          order_status_history.created_at DESC,

          order_status_history.id DESC

        LIMIT 100

      `).bind(

        orderId,

        user.id,

        ...sessionBindings

      )

    ]);

    // ========================================
    // VALIDATE ORDER OWNERSHIP
    // ========================================

    const order = results[0].results?.[0];

    if (!order) {

      return json({

        success: false,

        error: "Order not found."

      }, 404);

    }

    // FORMAT PURCHASED PRODUCTS

    const items = (

      results[1].results || []

    ).map(formatItem);

    // ORDER HISTORY

    const history = results[2].results || [];

    // ========================================
    // PAYMENT SUMMARY
    // ========================================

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

    const paidPaise = paymentSuccessful

      ? advancePaise

      : null;

    // ========================================
    // BUILD TRACKING TIMELINE
    // ========================================

    const timeline = buildTimeline(

      order,

      history

    );

    // ========================================
    // SUCCESS RESPONSE
    // ========================================

    return json({

      success: true,

      order: {

        orderId: order.id,

        createdAt: order.created_at,

        orderStatus: order.order_status,

        orderStatusLabel:

          getOrderStatusLabel(
            order.order_status
          ),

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

        // CUSTOMER DETAILS

        customer: {

          fullName: order.customer_name,

          email: order.email,

          phone: order.phone,

          phoneModel: order.phone_model

        },

        // DELIVERY ADDRESS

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

        // PAYMENT SUMMARY

        paymentSummary: {

          currency: "INR",

          totalPaise,

          advancePaise,

          paidPaise,

          balancePaise,

          paymentSuccessful

        },

        // PURCHASED PRODUCTS

        items,

        totalItems: items.reduce(

          (total, item) =>
            total + item.quantity,

          0

        ),

        // ORDER TRACKING

        tracking: {

          currentStatus: order.order_status,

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

        // INVOICE STATUS

        invoice: {

          available: false,

          downloadUrl: null

        }

      }

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to retrieve order details. Please try again."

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
