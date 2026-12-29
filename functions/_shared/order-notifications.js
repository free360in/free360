import { sendEmail } from "../api/auth/auth-utils.js";

import {
  sendMsg91AdminOrderAlert,
  sendMsg91CustomerOrderUpdate,
  syncMsg91Contact
} from "./msg91-whatsapp.js";

import {
  sendMsg91AdminSmsAlert,
  sendMsg91CustomerSmsUpdate
} from "./msg91-sms.js";

const STATUS_NAMES = Object.freeze({
  awaiting_payment: "Awaiting Payment",
  confirmed: "Order Confirmed",
  processing: "Processing",
  packed: "Packed",
  shipped: "Shipped",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled"
});

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function statusLabel(status) {
  if (STATUS_NAMES[status]) {
    return STATUS_NAMES[status];
  }

  return String(status || "updated")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, character => character.toUpperCase());
}

function money(paise) {
  const value = Number(paise);

  if (!Number.isFinite(value) || value < 0) {
    return "Not available";
  }

  return "INR " + (value / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export async function sendOrderStatusNotification(
  env,
  { orderId, status, description }
) {
  if (!env?.DB || typeof orderId !== "string" || !orderId) {
    return {
      sent: false,
      reason: "invalid_request"
    };
  }

  const order = await env.DB.prepare([
    "SELECT",
    "  orders.id,",
    "  orders.customer_name,",
    "  orders.subtotal_paise,",
    "  orders.balance_paise,",
    "  orders.payment_mode,",
    "  orders.payment_status,",
    "  orders.order_status,",
    "  orders.user_id,",
    "  users.email AS account_email,",
    "  users.email_verified",
    "FROM orders",
    "LEFT JOIN users ON users.id = orders.user_id",
    "WHERE orders.id = ?",
    "LIMIT 1"
  ].join("\n")).bind(orderId).first();

  if (!order || !order.user_id) {
    return {
      sent: false,
      reason: "account_not_linked"
    };
  }

  const preference = await env.DB.prepare([
    "SELECT email_enabled",
    "FROM user_notification_preferences",
    "WHERE user_id = ?",
    "LIMIT 1"
  ].join("\n")).bind(order.user_id).first();

  if (
    Number(preference?.email_enabled) !== 1 ||
    Number(order.email_verified) !== 1 ||
    typeof order.account_email !== "string" ||
    !order.account_email
  ) {
    return {
      sent: false,
      reason: "email_not_enabled"
    };
  }

  if (!env.RESEND_API_KEY) {
    return {
      sent: false,
      reason: "email_provider_unavailable"
    };
  }

  const label = statusLabel(status);
  const safeName = escapeHtml(order.customer_name || "Customer");
  const safeOrderId = escapeHtml(order.id);
  const safeDescription = escapeHtml(
    description || "Your order status has been updated."
  );
  const total = escapeHtml(money(order.subtotal_paise));
  const balance = escapeHtml(money(order.balance_paise));

  const subject = "FREE360 Order Update — " + label;

  const html = [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"></head>",
    '<body style="margin:0;padding:24px;background:#f5f8f8;font-family:Arial,sans-serif;color:#17232b;">',
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5ebed;border-radius:16px;overflow:hidden;">',
    '<div style="background:#073b4c;color:#ffffff;padding:28px;text-align:center;">',
    '<div style="font-size:32px;font-weight:800;letter-spacing:-1px;">FREE<span style="color:#30d5c8;">360</span></div>',
    '<div style="font-size:10px;letter-spacing:3px;margin-top:8px;">STYLE YOUR DEVICE</div>',
    "</div>",
    '<div style="padding:30px 24px;">',
    "<p style=\"margin-top:0;color:#66757d;\">Hello " + safeName + ",</p>",
    '<h2 style="margin:0 0 14px;color:#073b4c;">' + escapeHtml(label) + "</h2>",
    '<p style="font-size:15px;line-height:1.7;color:#66757d;">' + safeDescription + "</p>",
    '<div style="margin:24px 0;padding:18px;border:1px solid #bde5df;border-radius:12px;background:#edf8f7;">',
    '<p style="margin:0 0 8px;font-size:13px;color:#66757d;">Order ID</p>',
    '<strong style="font-size:14px;color:#073b4c;word-break:break-all;">' + safeOrderId + "</strong>",
    '<p style="margin:18px 0 8px;font-size:13px;color:#66757d;">Order total</p>',
    '<strong style="font-size:18px;color:#073b4c;">' + total + "</strong>",
    '<p style="margin:18px 0 8px;font-size:13px;color:#66757d;">Balance due</p>',
    '<strong style="font-size:18px;color:#073b4c;">' + balance + "</strong>",
    "</div>",
    '<p style="font-size:14px;line-height:1.7;color:#66757d;">You can view the latest status from your FREE360 account dashboard.</p>',
    "</div>",
    '<div style="padding:20px;background:#f5f8f8;text-align:center;font-size:12px;color:#77838b;line-height:1.8;">',
    "<strong>FREE360</strong><br>free360.in<br>support@free360.in",
    "</div>",
    "</div>",
    "</body>",
    "</html>"
  ].join("");

  const text = [
    "FREE360 - STYLE YOUR DEVICE",
    "",
    "Hello " + (order.customer_name || "Customer") + ",",
    "",
    label,
    description || "Your order status has been updated.",
    "",
    "Order ID: " + order.id,
    "Order total: " + money(order.subtotal_paise),
    "Balance due: " + money(order.balance_paise),
    "",
    "View the latest status from your FREE360 account dashboard.",
    "",
    "FREE360",
    "free360.in",
    "support@free360.in"
  ].join("\n");

  await sendEmail(env, {
    to: order.account_email,
    subject,
    html,
    text
  });

  return {
    sent: true,
    channel: "email"
  };
}


export async function sendOrderWhatsAppNotification(
  env,
  { orderId, status, description } = {}
) {
  if (!env?.DB || typeof orderId !== "string" || !orderId) {
    return {
      sent: false,
      reason: "invalid_request"
    };
  }

  const order = await env.DB.prepare([
    "SELECT",
    "  orders.id,",
    "  orders.customer_name,",
    "  orders.email,",
    "  orders.phone,",
    "  orders.phone_model,",
    "  orders.house_flat,",
    "  orders.area,",
    "  orders.landmark,",
    "  orders.city,",
    "  orders.state,",
    "  orders.pincode,",
    "  orders.subtotal_paise,",
    "  orders.payment_mode,",
    "  orders.payment_status,",
    "  orders.order_status,",
    "  user_notification_preferences.sms_enabled,",
    "  user_notification_preferences.whatsapp_enabled",
    "FROM orders",
    "LEFT JOIN user_notification_preferences",
    "  ON user_notification_preferences.user_id = orders.user_id",
    "WHERE orders.id = ?",
    "LIMIT 1"
  ].join("\n")).bind(orderId).first();

  if (!order) {
    return {
      sent: false,
      reason: "order_not_found"
    };
  }

  const itemResult = await env.DB.prepare([
    "SELECT product_name, unit_price_paise, quantity",
    "FROM order_items",
    "WHERE order_id = ?",
    "ORDER BY id ASC"
  ].join("\n")).bind(orderId).all();

  const items = itemResult.results || [];
  const marketingOptIn =
    Number(order.whatsapp_enabled) === 1;

  const contact = await syncMsg91Contact(env, {
    name: order.customer_name,
    email: order.email,
    phone: order.phone,
    marketingOptIn,
    smsMarketingOptIn:
      Number(order.sms_enabled) === 1,
    order,
    items
  });

  const admin = await sendMsg91AdminOrderAlert(env, {
    order,
    items
  });

  const adminSms = await sendMsg91AdminSmsAlert(env, {
    order,
    items
  });

  let customer = {
    sent: false,
    reason: "customer_whatsapp_not_enabled"
  };

  if (
    marketingOptIn &&
    env.MSG91_CUSTOMER_ORDER_TEMPLATE_NAME
  ) {
    customer = await sendMsg91CustomerOrderUpdate(env, {
      order,
      status: status || order.order_status,
      description
    });
  }

  let customerSms = {
    sent: false,
    reason: "customer_sms_not_enabled"
  };

  if (
    Number(order.sms_enabled) === 1 &&
    env.MSG91_CUSTOMER_SMS_TEMPLATE_ID
  ) {
    customerSms = await sendMsg91CustomerSmsUpdate(env, {
      order,
      status: status || order.order_status,
      description
    });
  }

  return {
    sent: Boolean(
      admin.sent ||
      adminSms.sent ||
      customer.sent ||
      customerSms.sent
    ),
    contact,
    admin,
    adminSms,
    customer,
    customerSms
  };
}
