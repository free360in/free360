const SEGMENTO_CONTACTS_URL =
  "https://control.msg91.com/api/v5/segmento/api/v1/phonebooks";

const WHATSAPP_TEMPLATE_URL =
  "https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk";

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

function statusLabel(status) {
  return clean(status || "updated", 80)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, character => character.toUpperCase());
}

function productSummary(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return "Product details unavailable";
  }

  return items
    .map(item => {
      const name = clean(item.product_name || item.productName || "Product", 100);
      const quantity = Number(item.quantity || item.qty || 1);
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
    data?.success === false
  );
}

export async function syncMsg91Contact(
  env,
  {
    name,
    email,
    phone,
    marketingOptIn = false,
    smsMarketingOptIn = false,
    order = null,
    items = [],
    attributes = {}
  } = {}
) {
  if (
    !env?.MSG91_AUTH_KEY ||
    !env?.MSG91_SEGMENTO_PHONEBOOK_ID
  ) {
    return {
      synced: false,
      reason: "msg91_contact_sync_not_configured"
    };
  }

  const normalizedPhone = normalizePhone(phone);

  if (!normalizedPhone) {
    return {
      synced: false,
      reason: "invalid_phone"
    };
  }

  const input = {
    contact_id: normalizedPhone,
    phone: normalizedPhone,
    whatsapp_marketing_opt_in: marketingOptIn ? "yes" : "no",
    sms_marketing_opt_in: smsMarketingOptIn ? "yes" : "no"
  };

  const safeName = clean(name, 120);
  const safeEmail = clean(email, 180);

  if (safeName) input.name = safeName;
  if (safeEmail) input.email = safeEmail;

  if (order && typeof order === "object") {
    input.last_order_id = clean(order.id, 100);
    input.last_order_products = productSummary(items);
    input.last_order_total = money(order.subtotal_paise);
    input.last_order_status = clean(order.order_status || "confirmed", 80);
    input.last_order_payment_status = clean(order.payment_status || "paid", 80);
    input.last_order_at = new Date().toISOString();

    const address = fullAddress(order);
    if (address) input.last_order_address = address;

    const model = clean(order.phone_model, 120);
    if (model) input.last_order_phone_model = model;
  }

  if (attributes && typeof attributes === "object") {
    for (const [key, value] of Object.entries(attributes)) {
      const safeKey = clean(key, 80).replace(/[^a-zA-Z0-9_]/g, "_");
      const safeValue = clean(value, 500);

      if (safeKey && safeValue) {
        input[safeKey] = safeValue;
      }
    }
  }

  const url =
    SEGMENTO_CONTACTS_URL +
    "/" +
    encodeURIComponent(env.MSG91_SEGMENTO_PHONEBOOK_ID) +
    "/contacts";

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        accept: "application/json",
        authkey: env.MSG91_AUTH_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        fields: true,
        input
      }),
      signal: AbortSignal.timeout(15000)
    });

    const data = await readProviderResponse(response);

    if (!response.ok || providerFailed(data)) {
      console.error(
        "FREE360_MSG91_CONTACT_SYNC_ERROR",
        response.status
      );

      return {
        synced: false,
        reason: "msg91_contact_sync_failed",
        status: response.status
      };
    }

    return {
      synced: true,
      contactId: normalizedPhone
    };
  } catch {
    console.error(
      "FREE360_MSG91_CONTACT_SYNC_NETWORK_ERROR"
    );

    return {
      synced: false,
      reason: "msg91_contact_sync_network_error"
    };
  }
}

export async function sendMsg91WhatsAppTemplate(
  env,
  {
    to,
    templateName,
    languageCode,
    variables = []
  } = {}
) {
  if (
    !env?.MSG91_AUTH_KEY ||
    !env?.MSG91_WHATSAPP_INTEGRATED_NUMBER ||
    !templateName
  ) {
    return {
      sent: false,
      reason: "msg91_whatsapp_not_configured"
    };
  }

  const normalizedTo = normalizePhone(to);

  if (!normalizedTo) {
    return {
      sent: false,
      reason: "invalid_recipient_phone"
    };
  }

  const values = Array.isArray(variables)
    ? variables.map(value => clean(value, 1000))
    : [];

  const components = {};

  values.forEach((value, index) => {
    components["body_" + (index + 1)] = {
      type: "text",
      value
    };
  });

  try {
    const response = await fetch(WHATSAPP_TEMPLATE_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        authkey: env.MSG91_AUTH_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        integrated_number: env.MSG91_WHATSAPP_INTEGRATED_NUMBER,
        content_type: "template",
        payload: {
          type: "template",
          template: {
            name: templateName,
            language: {
              code: languageCode || env.MSG91_WHATSAPP_TEMPLATE_LANGUAGE || "en",
              policy: "deterministic"
            },
            to_and_components: [
              {
                to: [normalizedTo],
                components
              }
            ]
          }
        }
      }),
      signal: AbortSignal.timeout(15000)
    });

    const data = await readProviderResponse(response);

    if (!response.ok || providerFailed(data)) {
      console.error(
        "FREE360_MSG91_WHATSAPP_SEND_ERROR",
        response.status
      );

      return {
        sent: false,
        reason: "msg91_whatsapp_send_failed",
        status: response.status
      };
    }

    return {
      sent: true,
      recipient: normalizedTo
    };
  } catch {
    console.error(
      "FREE360_MSG91_WHATSAPP_SEND_NETWORK_ERROR"
    );

    return {
      sent: false,
      reason: "msg91_whatsapp_send_network_error"
    };
  }
}

export async function sendMsg91AdminOrderAlert(
  env,
  { order, items } = {}
) {
  if (!order || !env?.MSG91_ADMIN_WHATSAPP_NUMBER) {
    return {
      sent: false,
      reason: "admin_whatsapp_not_configured"
    };
  }

  return sendMsg91WhatsAppTemplate(env, {
    to: env.MSG91_ADMIN_WHATSAPP_NUMBER,
    templateName: env.MSG91_ADMIN_ORDER_TEMPLATE_NAME,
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

export async function sendMsg91CustomerOrderUpdate(
  env,
  { order, status, description } = {}
) {
  if (!order) {
    return {
      sent: false,
      reason: "missing_order"
    };
  }

  return sendMsg91WhatsAppTemplate(env, {
    to: order.phone,
    templateName: env.MSG91_CUSTOMER_ORDER_TEMPLATE_NAME,
    variables: [
      order.customer_name,
      order.id,
      statusLabel(status || order.order_status),
      description || "Your FREE360 order has been updated.",
      "https://free360.in/track-order.html"
    ]
  });
}
