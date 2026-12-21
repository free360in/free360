export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) {
      return json({
        error: "Order tracking is temporarily unavailable."
      }, 503);
    }

    const body = await request.json();

    const orderId = String(body?.orderId || "").trim();
    let phone = String(body?.phone || "").replace(/\D/g, "");

    // Normalize Indian mobile number
    if (phone.startsWith("91") && phone.length === 12) {
      phone = phone.slice(2);
    }

    // Validate input
    if (
      !orderId ||
      orderId.length > 80 ||
      !/^[a-f0-9-]+$/i.test(orderId)
    ) {
      return json({
        error: "Please enter a valid Order ID."
      }, 400);
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return json({
        error: "Please enter a valid registered mobile number."
      }, 400);
    }

    // Find order using Order ID
    const order = await env.DB.prepare(`
      SELECT
        id,
        phone,
        payment_status,
        order_status,
        payment_mode,
        subtotal_paise,
        advance_paise,
        balance_paise,
        created_at
      FROM orders
      WHERE id = ?
      LIMIT 1
    `).bind(orderId).first();

    // Do not reveal whether an Order ID exists
    if (!order || order.phone !== phone) {
      return json({
        error: "Order not found. Please check your Order ID and mobile number."
      }, 404);
    }

    const totalPaise = Number(order.subtotal_paise);
    const balancePaise = Number(order.balance_paise);

    if (
      !Number.isSafeInteger(totalPaise) ||
      !Number.isSafeInteger(balancePaise) ||
      totalPaise < 0 ||
      balancePaise < 0
    ) {
      return json({
        error: "Order information is temporarily unavailable."
      }, 500);
    }

    const isPaid = order.payment_status === "paid";

    const paidPaise = isPaid
      ? Number(order.advance_paise)
      : 0;

    if (!Number.isSafeInteger(paidPaise) || paidPaise < 0) {
      return json({
        error: "Order information is temporarily unavailable."
      }, 500);
    }

    return json({
      success: true,

      order: {
        orderId: order.id,
        orderStatus: order.order_status,
        paymentStatus: order.payment_status,
        paymentMode: order.payment_mode,

        totalPaise,
        paidPaise,
        balancePaise,

        createdAt: order.created_at
      }
    });

  } catch (error) {
    return json({
      error: "Unable to track your order right now."
    }, 500);
  }
}


function json(data, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      }
    }
  );
}
