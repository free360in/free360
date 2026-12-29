const encoder = new TextEncoder();
const decoder = new TextDecoder();
const context = encoder.encode("free360:mobile-otp:v1");

function encode(bytes) {
  return btoa(Array.from(bytes, b => String.fromCharCode(b)).join(""))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decode(value) {
  const base = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base), c => c.charCodeAt(0));
}

async function getKey(env) {
  if (typeof env.OTP_SECRET !== "string" || env.OTP_SECRET.length < 32) {
    throw new Error("OTP service unavailable.");
  }

  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode("free360:mobile-otp:key:" + env.OTP_SECRET)
  );

  return crypto.subtle.importKey(
    "raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]
  );
}

export async function createMobileChallenge(env, phone, purpose, reqId) {
  if (
    !/^[6-9]\d{9}$/.test(phone) ||
    !["signup", "login", "forgot_password"].includes(purpose) ||
    typeof reqId !== "string" ||
    !reqId ||
    reqId.length > 512
  ) {
    throw new Error("Invalid mobile challenge.");
  }

  const key = await getKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = encoder.encode(JSON.stringify({
    phone,
    purpose,
    reqId,
    expiresAt: Date.now() + 5 * 60 * 1000
  }));

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: context },
    key,
    payload
  );

  return encode(iv) + "." + encode(new Uint8Array(encrypted));
}

export async function readMobileChallenge(env, token) {
  try {
    if (
      typeof token !== "string" ||
      token.length > 4096 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
    ) {
      throw new Error();
    }

    const [ivPart, dataPart] = token.split(".");
    const iv = decode(ivPart);
    if (iv.length !== 12) throw new Error();

    const key = await getKey(env);
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: context },
      key,
      decode(dataPart)
    );

    const data = JSON.parse(decoder.decode(decrypted));

    if (
      !/^[6-9]\d{9}$/.test(data.phone) ||
      !["signup", "login", "forgot_password"].includes(data.purpose) ||
      typeof data.reqId !== "string" ||
      !data.reqId ||
      data.reqId.length > 512 ||
      !Number.isFinite(data.expiresAt) ||
      data.expiresAt <= Date.now()
    ) {
      throw new Error();
    }

    return data;
  } catch {
    throw new Error("Verification expired or invalid. Request a new code.");
  }
}
