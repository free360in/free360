const SMS_FLOW_URL =
  "https://control.msg91.com/api/v5/flow";

function clean(value, max = 500) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, max);
}

function normalizePhone(value) {
  let phone = String(value ?? "").replace(/\D/g, "");

  if (phone.length === 12 && phone.startsWith("91")) {
    phone = phone.slice(2);
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    return "";
  }

  return "91" + phone;
}

function statusLabel(status) {
  return clean(status || "updated", 80)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, character => character.toUpperCase());
}

function money(paise) {
  const value = Number(paise);

  if (!Number.isFinite(value) || value < 0) {
    return "INR 0.00";
  }

  return "INR " + (value / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function productSummary(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return "Product details unavailable";
  }

  return items
    .map(item => {
      const name = clean(item.product_name || "Product", 100);
      const quantity = Number(item.quantity || 1);
      return name + " x" + (Number.isInteger(quantity) && quantity > 0 ? quantity : 1);
    })
    .join(", ")
    .slice(0, 500);
}

function fullAddress(order) {
  return [
    order.house_flat,
    order.area,
    order.landmark,
    order.city,
    order.state,
    order.pincode
  ]
    .map(value => clean(value, 120))
    .filter(Boolean)
    .join(", ")
    .slice(0, 700);
}

async function readProviderResponse(response) {
  const text = await response.text();

  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    return {
      raw: text.slice(0, 500)
    };
  }
}

function providerFailed(data) {
  return (
    data?.hasError === true ||
    data?.status === "error" ||
    data?.success === false ||
    data?.type === "error"
  );
}

export async function sendMsg91SmsTemplate(
  env,
  {
    to,
    templateId,
    variables = []
  } = {}
) {
  if (
    !env?.MSG91_AUTH_KEY ||
    !templateId
  ) {
    return {
      sent: false,
      reason: "msg91_sms_not_configured"
    };
  }

  const normalizedTo = normalizePhone(to);

  if (!normalizedTo) {
    return {
      sent: false,
      reason: "invalid_recipient_phone"
    };
  }

  const recipient = {
    mobiles: normalizedTo
  };

  if (Array.isArray(variables)) {
    variables.forEach((value, index) => {
      recipient["VAR" + (index + 1)] = clean(value, 500);
    });
  }

  try {
    const response = await fetch(SMS_FLOW_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        authkey: env.MSG91_AUTH_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        template_id: templateId,
        short_url: "0",
        realTimeResponse: "1",
        recipients: [recipient]
      }),
      signal: AbortSignal.timeout(15000)
    });

    const data = await readProviderResponse(response);

    if (!response.ok || providerFailed(data)) {
      console.error(
        "FREE360_MSG91_SMS_SEND_ERROR",
        response.status
      );

      return {
        sent: false,
        reason: "msg91_sms_send_failed",
        status: response.status
      };
    }

    return {
      sent: true,
      recipient: normalizedTo
    };
  } catch {
    console.error(
      "FREE360_MSG91_SMS_SEND_NETWORK_ERROR"
    );

    return {
      sent: false,
      reason: "msg91_sms_send_network_error"
    };
  }
}

export async function sendMsg91AdminSmsAlert(
  env,
  { order, items } = {}
) {
  if (!order || !env?.MSG91_ADMIN_SMS_NUMBER) {
    return {
      sent: false,
      reason: "admin_sms_not_configured"
    };
  }

  return sendMsg91SmsTemplate(env, {
    to: env.MSG91_ADMIN_SMS_NUMBER,
    templateId: env.MSG91_ADMIN_SMS_TEMPLATE_ID,
    variables: [
      order.id,
      order.customer_name,
      "+" + normalizePhone(order.phone),
      productSummary(items),
      money(order.subtotal_paise),
      statusLabel(order.payment_status || order.payment_mode),
      fullAddress(order),
      "https://free360.in/dashboard.html"
    ]
  });
}

export async function sendMsg91CustomerSmsUpdate(
  env,
  { order, status, description } = {}
) {
  if (!order) {
    return {
      sent: false,
      reason: "missing_order"
    };
  }

  return sendMsg91SmsTemplate(env, {
    to: order.phone,
    templateId: env.MSG91_CUSTOMER_SMS_TEMPLATE_ID,
    variables: [
      order.customer_name,
      order.id,
      statusLabel(status || order.order_status),
      description || "Your FREE360 order has been updated.",
      "https://free360.in/track-order.html"
    ]
  });
}
