export async function onRequestPost({ request, env }) {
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

    const body = await request.json();

    const {
      customer,
      items,
      paymentOption,
      advance
    } = body || {};

    if (
      !customer ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return json({
        error: "Missing checkout details."
      }, 400);
    }

    // CUSTOMER VALIDATION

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
    const email = customer.email.trim().toLowerCase();

    let phone = customer.phone.replace(/\D/g, "");

    if (phone.startsWith("91") && phone.length === 12) {
      phone = phone.slice(2);
    }

    const houseFlat = customer.houseFlat.trim();
    const area = customer.area.trim();
    const landmark = String(customer.landmark || "").trim();
    const city = customer.city.trim();
    const state = customer.state.trim();
    const pincode = customer.pincode.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({
        error: "Enter a valid email address."
      }, 400);
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return json({
        error: "Enter a valid 10-digit Indian mobile number."
      }, 400);
    }

    if (!/^\d{6}$/.test(pincode)) {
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

    // SERVER-SIDE PRODUCT CATALOG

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
      if (!item || typeof item.name !== "string") {
        return json({
          error: "Invalid cart item."
        }, 400);
      }

      const unit = catalog[item.name];
      const qty = Number(item.qty);

      if (
        unit === undefined ||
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

    // PAYMENT CALCULATION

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
      paymentAmountPaise <= 0 ||
      paymentAmountPaise > subtotal ||
      balancePaise < 0
    ) {
      return json({
        error: "Invalid payment amount."
      }, 400);
    }

    // LEGACY DATABASE FIELDS

    const legacyAddress = [
      houseFlat,
      area,
      landmark
    ].filter(Boolean).join(", ");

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
            payment_mode: paymentMode
          }
        })
      }
    );

    const rpData = await rp.json();

    if (!rp.ok) {
      return json({
        error: "Payment provider could not create the order.",
        detail:
          rpData.error?.description ||
          "Please try again."
      }, 502);
    }

    // SAVE ORDER IN D1

    const orderId = crypto.randomUUID();

    await env.DB.prepare(`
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
        payment_mode
      )
      VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `)
      .bind(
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
        paymentMode
      )
      .run();

    // SAVE ORDER ITEMS

    for (const item of cleanItems) {
      await env.DB.prepare(`
        INSERT INTO order_items (
          order_id,
          product_name,
          unit_price_paise,
          quantity
        )
        VALUES (?, ?, ?, ?)
      `)
        .bind(
          orderId,
          item.name,
          item.unit,
          item.qty
        )
        .run();
    }

    return json({
      keyId: env.RAZORPAY_KEY_ID,
      razorpayOrderId: rpData.id,
      amount: paymentAmountPaise,
      currency: "INR",
      orderId,
      paymentMode,
      subtotal,
      balancePaise
    }, 200);

  } catch (error) {

    return json({
      error: "Unable to start checkout. Please try again."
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
