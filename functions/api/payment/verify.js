import {
  isSameOrigin
} from "../auth/auth-utils.js";

import {
  sendOrderStatusNotification,
  sendOrderWhatsAppNotification
} from "../../_shared/order-notifications.js";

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
        success: false,
        error: "Payment backend is not configured."
      }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        success: false,
        error: "Invalid payment verification request."
      }, 400);
    }

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderId
    } = body || {};

    if (
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string" ||
      typeof razorpay_signature !== "string" ||
      typeof orderId !== "string"
    ) {
      return json({
        success: false,
        error: "Payment details are incomplete."
      }, 400);
    }

    if (
      !/^order_[a-zA-Z0-9]{1,80}$/.test(
        razorpay_order_id
      ) ||
      !/^pay_[a-zA-Z0-9]{1,80}$/.test(
        razorpay_payment_id
      ) ||
      !/^[a-zA-Z0-9-]{1,80}$/.test(
        orderId
      ) ||
      !/^[a-f0-9]{64}$/i.test(
        razorpay_signature
      )
    ) {
      return json({
        success: false,
        error: "Invalid payment details."
      }, 400);
    }

    const record = await env.DB.prepare(`
      SELECT
        id,
        razorpay_order_id,
        advance_paise,
        balance_paise,
        subtotal_paise,
        payment_mode,
        payment_status,
        order_status,
        razorpay_payment_id
      FROM orders
      WHERE id = ?
      LIMIT 1
    `).bind(
      orderId
    ).first();

    if (
      !record ||
      record.razorpay_order_id !==
        razorpay_order_id
    ) {
      return json({
        success: false,
        error: "Order not found."
      }, 404);
    }

    const totalPaise = Number(
      record.subtotal_paise
    );

    const advancePaise = Number(
      record.advance_paise
    );

    const balancePaise = Number(
      record.balance_paise
    );

    if (
      !Number.isSafeInteger(totalPaise) ||
      !Number.isSafeInteger(advancePaise) ||
      !Number.isSafeInteger(balancePaise) ||
      totalPaise <= 0 ||
      advancePaise <= 0 ||
      balancePaise < 0 ||
      advancePaise + balancePaise !== totalPaise
    ) {
      return json({
        success: false,
        error: "Invalid order amount."
      }, 409);
    }

    const isFullPayment =
      record.payment_mode === "full";

    if (
      record.payment_mode !== "full" &&
      record.payment_mode !== "advance"
    ) {
      return json({
        success: false,
        error: "Invalid payment mode."
      }, 409);
    }

    if (
      isFullPayment &&
      (
        advancePaise !== totalPaise ||
        balancePaise !== 0
      )
    ) {
      return json({
        success: false,
        error: "Full payment amounts do not match."
      }, 409);
    }

    const expectedAmount =
      isFullPayment
        ? totalPaise
        : advancePaise;

    // VERIFY RAZORPAY SIGNATURE

    const key = await crypto.subtle.importKey(
      "raw",

      new TextEncoder().encode(
        env.RAZORPAY_KEY_SECRET
      ),

      {
        name: "HMAC",
        hash: "SHA-256"
      },

      false,

      ["verify"]
    );

    const signatureBytes = new Uint8Array(
      razorpay_signature
        .match(/.{2}/g)
        .map(value => parseInt(value, 16))
    );

    const signatureValid =
      await crypto.subtle.verify(
        "HMAC",

        key,

        signatureBytes,

        new TextEncoder().encode(
          `${record.razorpay_order_id}|${razorpay_payment_id}`
        )
      );

    if (!signatureValid) {
      return json({
        success: false,
        error: "Payment signature verification failed."
      }, 400);
    }

    // VERIFY CAPTURED PAYMENT WITH RAZORPAY

    const auth = btoa(
      `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
    );

    const paymentRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(
        razorpay_payment_id
      )}`,

      {
        method: "GET",

        headers: {
          Authorization: `Basic ${auth}`
        },

        signal: AbortSignal.timeout(15000)
      }
    );

    if (!paymentRes.ok) {
      console.error(
        "FREE360_PAYMENT_LOOKUP_ERROR",
        paymentRes.status
      );

      return json({
        success: false,
        error: "Unable to verify payment with Razorpay."
      }, 502);
    }

    let payment;

    try {
      payment = await paymentRes.json();
    } catch {
      return json({
        success: false,
        error: "Invalid payment provider response."
      }, 502);
    }

    if (
      payment?.id !== razorpay_payment_id ||
      payment.order_id !==
        record.razorpay_order_id ||
      payment.status !== "captured" ||
      payment.amount !== expectedAmount ||
      payment.currency !== "INR"
    ) {
      return json({
        success: false,
        error: "Payment details could not be verified."
      }, 409);
    }

    // REPEATED PAYMENT VERIFICATION

    if (record.payment_status === "paid") {
      if (
        record.razorpay_payment_id ===
        razorpay_payment_id
      ) {
        return paymentSuccess({
          orderId,
          paymentMode: record.payment_mode,
          totalPaise,
          paidPaise: payment.amount,
          balancePaise,
          orderStatus: record.order_status,
          alreadyVerified: true
        });
      }

      return json({
        success: false,
        error: "Order already has a different payment."
      }, 409);
    }

    // CONFIRM ORDER AND CREATE TRACKING HISTORY

    const historyId = crypto.randomUUID();

    const confirmedAt =
      new Date().toISOString();

    const description = isFullPayment
      ? "Full payment verified. Order confirmed."
      : "Advance payment verified. Order confirmed.";

    const results = await env.DB.batch([

      env.DB.prepare(`
        UPDATE orders
        SET
          razorpay_payment_id = ?,
          payment_status = 'paid',
          order_status = 'confirmed'
        WHERE id = ?
        AND razorpay_order_id = ?
        AND payment_status = 'created'
        AND order_status = 'awaiting_payment'
        AND razorpay_payment_id IS NULL
        AND subtotal_paise = ?
        AND advance_paise = ?
        AND balance_paise = ?
        AND payment_mode = ?
      `).bind(
        razorpay_payment_id,
        orderId,
        record.razorpay_order_id,
        totalPaise,
        advancePaise,
        balancePaise,
        record.payment_mode
      ),

      env.DB.prepare(`
        INSERT INTO order_status_history (
          id,
          order_id,
          status,
          description,
          created_at
        )
        SELECT ?, ?, ?, ?, ?
        WHERE changes() = 1
        AND EXISTS (
          SELECT 1
          FROM orders
          WHERE id = ?
          AND razorpay_payment_id = ?
          AND payment_status = 'paid'
          AND order_status = 'confirmed'
        )
      `).bind(
        historyId,
        orderId,
        "confirmed",
        description,
        confirmedAt,
        orderId,
        razorpay_payment_id
      )

    ]);

    const orderUpdated = Number(
      results[0]?.meta?.changes || 0
    );

    // HANDLE CONCURRENT VERIFICATION

    if (orderUpdated !== 1) {
      const latest = await env.DB.prepare(`
        SELECT
          payment_status,
          razorpay_payment_id,
          payment_mode,
          subtotal_paise,
          advance_paise,
          balance_paise,
          order_status
        FROM orders
        WHERE id = ?
        LIMIT 1
      `).bind(
        orderId
      ).first();

      if (
        latest?.payment_status === "paid" &&
        latest.razorpay_payment_id ===
          razorpay_payment_id &&
        latest.payment_mode ===
          record.payment_mode &&
        Number(latest.subtotal_paise) ===
          totalPaise &&
        Number(latest.advance_paise) ===
          advancePaise &&
        Number(latest.balance_paise) ===
          balancePaise
      ) {
        return paymentSuccess({
          orderId,
          paymentMode: latest.payment_mode,
          totalPaise,
          paidPaise: payment.amount,
          balancePaise,
          orderStatus: latest.order_status,
          alreadyVerified: true
        });
      }

      return json({
        success: false,
        error: "Order could not be safely confirmed."
      }, 409);
    }

    const historyCreated = Number(
      results[1]?.meta?.changes || 0
    ) === 1;

    if (!historyCreated) {
      console.error(
        "FREE360_CONFIRMATION_HISTORY_MISSING"
      );
    }

    if (historyCreated) {
      try {
        await sendOrderStatusNotification(env, {
          orderId,
          status: "confirmed",
          description
        });
      } catch {
        console.error(
          "FREE360_ORDER_STATUS_NOTIFICATION_ERROR"
        );
      }

      try {
        await sendOrderWhatsAppNotification(env, {
          orderId,
          status: "confirmed",
          description
        });
      } catch {
        console.error(
          "FREE360_ORDER_WHATSAPP_NOTIFICATION_ERROR"
        );
      }
    }

    return paymentSuccess({
      orderId,
      paymentMode: record.payment_mode,
      totalPaise,
      paidPaise: payment.amount,
      balancePaise,
      orderStatus: "confirmed",
      alreadyVerified: false,
      historyCreated
    });

  } catch {
    console.error(
      "FREE360_PAYMENT_VERIFICATION_ERROR"
    );

    return json({
      success: false,
      error: "Could not verify payment. Please contact support."
    }, 500);
  }
}

// SUCCESS RESPONSE

function paymentSuccess({
  orderId,
  paymentMode,
  totalPaise,
  paidPaise,
  balancePaise,
  orderStatus,
  alreadyVerified,
  historyCreated
}) {
  return json({
    success: true,

    orderId,

    paymentMode,

    paymentStatus: "paid",

    orderStatus,

    totalPaise,

    paidPaise,

    balancePaise,

    currency: "INR",

    alreadyVerified,

    trackingHistoryCreated:
      historyCreated ?? null,

    message: alreadyVerified

      ? "Payment is already verified."

      : paymentMode === "full"

        ? "Full payment verified. Your order is confirmed."

        : "Advance payment verified. Remaining balance is payable on delivery."

  });
}

// JSON RESPONSE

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

// BLOCK UNSUPPORTED METHODS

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
