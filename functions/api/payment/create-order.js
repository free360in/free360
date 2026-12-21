export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      return json({ error: "Payment backend is not configured yet." }, 503);
    }
    const body = await request.json();
    const { customer, items, advance } = body || {};
    if (!customer || !Array.isArray(items) || items.length === 0) return json({error:"Missing checkout details."},400);
    const required = ["name","email","phone","phoneModel","address","city","state","pincode"];
    for (const key of required) {
      if (typeof customer[key] !== "string" || !customer[key].trim()) return json({error:`Please enter ${key}.`},400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) return json({error:"Enter a valid email."},400);
    if (!/^[6-9]\d{9}$/.test(customer.phone.replace(/\D/g,""))) return json({error:"Enter a valid 10-digit Indian mobile number."},400);
    if (!/^\d{6}$/.test(customer.pincode)) return json({error:"Enter a valid 6-digit PIN code."},400);

    // Prices are authoritative on the server; never trust prices sent by the browser.
    const catalog = {
      "Lavender Flow Case": 49900,
      "Midnight Matte Case": 54900,
      "Ocean Wave Case": 49900,
      "Signature 360° Skin": 0
    };
    let subtotal = 0;
    const cleanItems = [];
    for (const item of items) {
      const unit = catalog[item.name];
      const qty = Number(item.qty);
      if (unit === undefined || !Number.isInteger(qty) || qty < 1 || qty > 5) return json({error:"Invalid cart item."},400);
      subtotal += unit * qty;
      cleanItems.push({name:item.name, unit, qty});
    }
    if (subtotal < 1) return json({error:"Add an eligible case to your bag before checkout."},400);
    const advancePaise = Number(advance) === 50 ? 5000 : Number(advance) === 30 ? 3000 : 0;
    if (!advancePaise || advancePaise >= subtotal) return json({error:"Choose a valid ₹30 or ₹50 advance amount."},400);

    const receipt = `f360_${crypto.randomUUID().replace(/-/g,"").slice(0,20)}`;
    const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
    const rp = await fetch("https://api.razorpay.com/v1/orders", {
      method:"POST",
      headers:{"Authorization":`Basic ${auth}`,"Content-Type":"application/json"},
      body:JSON.stringify({amount:advancePaise,currency:"INR",receipt,notes:{store:"FREE360"}})
    });
    const rpData = await rp.json();
    if (!rp.ok) return json({error:"Payment provider could not create the order.", detail: rpData.error?.description || "Please try again."},502);

    const orderId = crypto.randomUUID();
    await env.DB.prepare(`INSERT INTO orders
      (id,customer_name,email,phone,phone_model,address,city,state,pincode,subtotal_paise,advance_paise,balance_paise,razorpay_order_id,payment_status,order_status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(orderId,customer.name.trim(),customer.email.trim(),customer.phone.replace(/\D/g,""),customer.phoneModel.trim(),customer.address.trim(),customer.city.trim(),customer.state.trim(),customer.pincode,subtotal,advancePaise,subtotal-advancePaise,rpData.id,"created","awaiting_payment").run();
    for (const item of cleanItems) {
      await env.DB.prepare("INSERT INTO order_items (order_id,product_name,unit_price_paise,quantity) VALUES(?,?,?,?)")
        .bind(orderId,item.name,item.unit,item.qty).run();
    }
    return json({keyId:env.RAZORPAY_KEY_ID, razorpayOrderId:rpData.id, amount:advancePaise, currency:"INR", orderId},200);
  } catch (e) {
    return json({error:"Unable to start checkout. Please try again."},500);
  }
}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
