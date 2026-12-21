export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = body || {};
    if (!env.DB || !env.RAZORPAY_KEY_SECRET || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !orderId) {
      return json({error:"Payment verification details are incomplete."},400);
    }
    const record = await env.DB.prepare("SELECT id,razorpay_order_id FROM orders WHERE id=?").bind(orderId).first();
    if (!record || record.razorpay_order_id !== razorpay_order_id) return json({error:"Order not found."},404);
    const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(env.RAZORPAY_KEY_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const signed = await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(`${razorpay_order_id}|${razorpay_payment_id}`));
    const expected = [...new Uint8Array(signed)].map(b=>b.toString(16).padStart(2,"0")).join("");
    if (!constantTimeEqual(expected,razorpay_signature)) return json({error:"Payment signature verification failed."},400);

    const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
    const paymentRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`,{headers:{"Authorization":`Basic ${auth}`}});
    const payment = await paymentRes.json();
    if (!paymentRes.ok || payment.order_id !== razorpay_order_id || payment.status !== "captured") {
      return json({error:"Payment is not yet confirmed. If money was deducted, contact support."},409);
    }
    await env.DB.prepare("UPDATE orders SET razorpay_payment_id=?,payment_status='paid',order_status='confirmed' WHERE id=?")
      .bind(razorpay_payment_id,orderId).run();
    return json({success:true,orderId, message:"Advance payment verified. Your order is confirmed."});
  } catch(e) { return json({error:"Could not verify payment. Please contact support before retrying."},500); }
}
function constantTimeEqual(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
