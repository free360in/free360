export async function onRequestPost({ request, env }) {
  try {
    if (
      !env.DB ||
      !env.RAZORPAY_KEY_ID ||
      !env.RAZORPAY_KEY_SECRET
    ) {
      return json({ error: "Payment backend is not configured." }, 503);
    }

    const body = await request.json();

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderId
    } = body || {};

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature ||
      !orderId
    ) {
      return json({ error: "Payment details are incomplete." }, 400);
    }

    const record = await env.DB.prepare(`
      SELECT id, razorpay_order_id, advance_paise,
             payment_status, order_status, razorpay_payment_id
      FROM orders
      WHERE id = ?
    `).bind(orderId).first();

    if (!record || record.razorpay_order_id !== razorpay_order_id) {
      return json({ error: "Order not found." }, 404);
    }

    // Verify Razorpay signature
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.RAZORPAY_KEY_SECRET),
      { name: "HMAC", hash: "SHA-256" },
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

    const expected = [...new Uint8Array(signed)]
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");

    if (!constantTimeEqual(expected, razorpay_signature)) {
      return json({ error: "Payment signature verification failed." }, 400);
    }

    // Check payment directly with Razorpay
    const auth = btoa(
      `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
    );

    const paymentRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`,
      {
        headers: {
          Authorization: `Basic ${auth}`
        }
      }
    );

    const payment = await paymentRes.json();

    if (!paymentRes.ok) {
      return json({ error: "Unable to verify payment with Razorpay." }, 502);
    }

    // Verify order, status, amount and currency
    if (
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured" ||
      payment.amount !== record.advance_paise ||
      payment.currency !== "INR"
    ) {
      return json({
        error: "Payment details could not be verified."
      }, 409);
    }

    // Safe handling of repeated verification
    if (record.payment_status === "paid") {
      if (record.razorpay_payment_id === razorpay_payment_id) {
        return json({
          success: true,
          orderId,
          message: "Order is already confirmed."
        });
      }

      return json({ error: "Order already has a different payment." }, 409);
    }

    // Only update an unpaid order
    const result = await env.DB.prepare(`
      UPDATE orders
      SET razorpay_payment_id = ?,
          payment_status = 'paid',
          order_status = 'confirmed'
      WHERE id = ?
        AND razorpay_order_id = ?
        AND payment_status = 'created'
        AND order_status = 'awaiting_payment'
        AND razorpay_payment_id IS NULL
    `).bind(
      razorpay_payment_id,
      orderId,
      razorpay_order_id
    ).run();

    if (result.meta.changes !== 1) {
      const latest = await env.DB.prepare(`
        SELECT payment_status, razorpay_payment_id
        FROM orders WHERE id = ?
      `).bind(orderId).first();

      if (
        latest?.payment_status === "paid" &&
        latest?.razorpay_payment_id === razorpay_payment_id
      ) {
        return json({ success: true, orderId });
      }

      return json({ error: "Order could not be safely confirmed." }, 409);
    }

    return json({
      success: true,
      orderId,
      message: "Advance payment verified. Your order is confirmed."
    });

  } catch (e) {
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
  ) return false;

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
