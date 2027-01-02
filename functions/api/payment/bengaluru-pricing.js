// FREE360 Bangalore checkout pricing — pure server-side calculation.
// Prices and discounts are calculated in integer paise only.
// Product subtotal must come from the trusted server catalog, never the client.
export function isBengaluruAddress(customer) {
  const city = String(customer?.city || "").trim().toLowerCase().replace(/\s+/g, " ");
  const state = String(customer?.state || "").trim().toLowerCase();
  const pin = String(customer?.pincode || "").trim();
  // 560xxx PINs are the currently supported Bangalore postal zone.
  // Review the official deliverable PIN list before enabling outskirts.
  return ["bengaluru", "bangalore"].includes(city) &&
    ["karnataka", "ka"].includes(state) &&
    /^560\d{3}$/.test(pin);
}
export function priceForDelivery(subtotalPaise, customer, deliveryMode = "standard") {
  if (!Number.isSafeInteger(subtotalPaise) || subtotalPaise <= 0) {
    throw new Error("Invalid trusted subtotal");
  }
  if (!["standard", "pickup", "instant"].includes(deliveryMode)) {
    throw new Error("Invalid delivery mode");
  }
  const bengaluru = isBengaluruAddress(customer);
  if (!bengaluru && deliveryMode !== "standard") {
    throw new Error("Pickup and instant delivery require eligible Bengaluru address");
  }
  const localDiscountPercent = !bengaluru ? 0 : deliveryMode === "pickup" ? 20 : 7;
  const launchDiscountPercent = subtotalPaise >= 100000 ? 20 : 0;
  // Use the better offer; never stack launch and local discounts.
  const discountPercent = Math.max(localDiscountPercent, launchDiscountPercent);
  const discountPaise = Math.round(subtotalPaise * discountPercent / 100);
  const shippingPaise = bengaluru && deliveryMode === "instant" ? 10000 : 0;
  const totalPaise = subtotalPaise - discountPaise + shippingPaise;
  return { bengaluru, deliveryMode, discountPercent, discountPaise, launchDiscountPercent, localDiscountPercent,
    shippingPaise, subtotalPaise, totalPaise };
}
