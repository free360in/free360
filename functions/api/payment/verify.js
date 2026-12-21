export async function onRequestPost({ request, env }) {
  try {
    if (
      !env.DB ||
      !env.RAZORPAY_KEY_ID ||
      !env.RAZORPAY_KEY_SECRET
    ) {
      return json({
        error: "Payment backend is not configured."
      }, 503);
    }

    const body = await request.json();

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
      typeof orderId !== "string" ||
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !orderId
    ) {
      return json({
        error: "Payment details are incomplete."
      }, 400);
    }

    if (!/^[a-f0-9]{64}$/i.test(razorpay_signature)) {
      return json({
        error: "Invalid payment signature."
      }, 400);
    }

    // Fetch order from D1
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
    `).bind(orderId).first();

    if (
      !record ||
      record.razorpay_order_id !== razorpay_order_id
    ) {
      return json({
        error: "Order not found."
      }, 404);
    }

    // Validate stored amounts
    const totalPaise = Number(record.subtotal_paise);
    const advancePaise = Number(record.advance_paise);
    const balancePaise = Number(record.balance_paise);

    if (
      !Number.isSafeInteger(totalPaise) ||
      !Number.isSafeInteger(advancePaise) ||
      !Number.isSafeInteger(balancePaise) ||
      totalPaise <= 0 ||
      advancePaise < 0 ||
      balancePaise < 0
    ) {
      return json({
        error: "Invalid order amount."
      }, 409);
    }

    const isFullPayment = record.payment_mode === "full";

    if (
      record.payment_mode !== "full" &&
      record.payment_mode !== "advance"
    ) {
      return json({
        error: "Invalid payment mode."
      }, 409);
    }

    const expectedAmount = isFullPayment
      ? totalPaise
      : advancePaise;

    if (
      expectedAmount <= 0 ||
      expectedAmount + balancePaise !== totalPaise
    ) {
      return json({
        error: "Order payment amounts do not match."
      }, 409);
    }

    // Verify Razorpay signature
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.RAZORPAY_KEY_SECRET),
      {
        name: "HMAC",
        hash: "SHA-256"
      },
      false,
      ["sign"]
    );

    const signed = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(
        `${razorpay_order_id}|${razorpay_payment_id}`
      )
    );

    const expectedSignature = [...new Uint8Array(signed)]
      .map(byte => byte.toString(16).padStart(2, "0"))
      .join("");

    if (
      !constantTimeEqual(
        expectedSignature,
        razorpay_signature.toLowerCase()
      )
    ) {
      return json({
        error: "Payment signature verification failed."
      }, 400);
    }

    // Verify payment directly with Razorpay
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
        }
      }
    );

    if (!paymentRes.ok) {
      return json({
        error: "Unable to verify payment with Razorpay."
      }, 502);
    }

    const payment = await paymentRes.json();

    // Verify actual captured payment
    if (
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured" ||
      payment.amount !== expectedAmount ||
      payment.currency !== "INR"
    ) {
      return json({
        error: "Payment details could not be verified."
      }, 409);
    }

    // Handle repeated verification safely
    if (record.payment_status === "paid") {
      if (record.razorpay_payment_id === razorpay_payment_id) {
        return json({
          success: true,
          orderId,
          paymentMode: record.payment_mode,
          totalPaise,
          paidPaise: payment.amount,
          balancePaise,
          message: "Payment is already verified."
        });
      }

      return json({
        error: "Order already has a different payment."
      }, 409);
    }

    // Confirm only an unpaid order
    const result = await env.DB.prepare(`
      UPDATE orders
      SET
        razorpay_payment_id = ?,
        payment_status = 'paid',
        order_status = 'confirmed'
      WHERE
        id = ?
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
      razorpay_order_id,
      totalPaise,
      advancePaise,
      balancePaise,
      record.payment_mode
    ).run();

    if (result.meta.changes !== 1) {
      const latest = await env.DB.prepare(`
        SELECT
          payment_status,
          razorpay_payment_id,
          payment_mode,
          subtotal_paise,
          advance_paise,
          balance_paise
        FROM orders
        WHERE id = ?
      `).bind(orderId).first();

      if (
        latest?.payment_status === "paid" &&
        latest?.razorpay_payment_id === razorpay_payment_id
      ) {
        const latestTotal = Number(latest.subtotal_paise);
        const latestBalance = Number(latest.balance_paise);

        return json({
          success: true,
          orderId,
          paymentMode: latest.payment_mode,
          totalPaise: latestTotal,
          paidPaise: payment.amount,
          balancePaise: latestBalance,
          message: "Payment is already verified."
        });
      }

      return json({
        error: "Order could not be safely confirmed."
      }, 409);
    }

    // Return verified payment summary
    return json({
      success: true,
      orderId,
      paymentMode: record.payment_mode,
      totalPaise,
      paidPaise: payment.amount,
      balancePaise,
      message: isFullPayment
        ? "Full payment verified. Your order is confirmed."
        : "Advance payment verified. Remaining balance is payable on delivery."
    });

  } catch (error) {
    return json({
      error: "Could not verify payment. Please contact support."
    }, 500);
  }
}


function constantTimeEqual(a, b) {
  if (
    typeof a !== "string" ||
    typeof b !== "string" ||
    a.length !== b.length
  ) {
    return false;
  }

  let result = 0;

  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
}


function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}
