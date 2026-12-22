// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// COMMON AUTHENTICATION & SECURITY UTILITIES
// ============================================

const encoder = new TextEncoder();

const PASSWORD_ITERATIONS = 600000;

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_EXPIRY_DAYS = 30;

// ============================================
// JSON RESPONSE
// ============================================

export function json(
  data,
  status = 200,
  headers = {}
) {

  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });

}

// ============================================
// RANDOM ID
// ============================================

export function generateId() {

  return crypto.randomUUID();

}

// ============================================
// HEX CONVERSION
// ============================================

function toHex(buffer) {

  return Array.from(new Uint8Array(buffer))
    .map(byte =>
      byte.toString(16).padStart(2, "0")
    )
    .join("");

}

function fromHex(hex) {

  if (!/^(?:[a-f0-9]{2})+$/i.test(hex)) {
    throw new Error("Invalid hex value");
  }

  return Uint8Array.from(
    hex.match(/.{2}/g),
    byte => parseInt(byte, 16)
  );

}

// ============================================
// SECURE RANDOM TOKEN
// ============================================

export function generateToken() {

  return toHex(
    crypto.getRandomValues(
      new Uint8Array(32)
    )
  );

}

// ============================================
// SHA-256 HASH
// ============================================

export async function hashToken(token) {

  const result = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(token)
  );

  return toHex(result);

}

// ============================================
// CONSTANT TIME COMPARISON
// ============================================

export function safeCompare(a, b) {

  if (
    typeof a !== "string" ||
    typeof b !== "string" ||
    a.length !== b.length
  ) {
    return false;
  }

  let result = 0;

  for (let i = 0; i < a.length; i++) {

    result |=
      a.charCodeAt(i) ^ b.charCodeAt(i);

  }

  return result === 0;

}

// ============================================
// EMAIL NORMALIZATION
// ============================================

export function normalizeEmail(email) {

  return String(email || "")
    .trim()
    .toLowerCase();

}

// ============================================
// EMAIL VALIDATION
// ============================================

export function isValidEmail(email) {

  return (
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );

}

// ============================================
// INDIAN MOBILE NUMBER
// ============================================

export function normalizePhone(phone) {

  let number = String(phone || "")
    .replace(/\D/g, "");

  if (
    number.length === 12 &&
    number.startsWith("91")
  ) {

    number = number.slice(2);

  }

  return number;

}

export function isValidPhone(phone) {

  return (
    typeof phone === "string" &&
    /^[6-9]\d{9}$/.test(phone)
  );

}

// ============================================
// PASSWORD VALIDATION
// MINIMUM 8 - MAXIMUM 128 CHARACTERS
// ============================================

export function isValidPassword(password) {

  return (
    typeof password === "string" &&
    password.length >= 8 &&
    password.length <= 128
  );

}

// ============================================
// PASSWORD KEY DERIVATION
// ============================================

async function derivePassword(
  password,
  salt,
  iterations
) {

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  return crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations
    },
    key,
    256
  );

}

// ============================================
// PASSWORD HASHING
// ============================================

export async function hashPassword(password) {

  if (!isValidPassword(password)) {

    throw new Error("Invalid password");

  }

  const salt = crypto.getRandomValues(
    new Uint8Array(16)
  );

  try {

    const hash = await derivePassword(
      password,
      salt,
      PASSWORD_ITERATIONS
    );

    return [
      "pbkdf2",
      PASSWORD_ITERATIONS,
      toHex(salt),
      toHex(hash)
    ].join("$");

  } catch (error) {

    console.error(
      "FREE360_PASSWORD_HASH_FAILED",
      error?.name || "UnknownError"
    );

    throw new Error("Password hashing failed");

  }

}

// ============================================
// PASSWORD VERIFICATION
// ============================================

export async function verifyPassword(
  password,
  storedHash
) {

  try {

    if (
      typeof password !== "string" ||
      password.length > 128 ||
      typeof storedHash !== "string"
    ) {

      return false;

    }

    const parts = storedHash.split("$");

    if (parts.length !== 4) {

      return false;

    }

    const [
      algorithm,
      iterations,
      salt,
      expectedHash
    ] = parts;

    const count = Number(iterations);

    if (
      algorithm !== "pbkdf2" ||
      count !== PASSWORD_ITERATIONS ||
      !/^[a-f0-9]{32}$/.test(salt) ||
      !/^[a-f0-9]{64}$/.test(expectedHash)
    ) {

      return false;

    }

    const calculatedHash =
      await derivePassword(
        password,
        fromHex(salt),
        count
      );

    return safeCompare(
      toHex(calculatedHash),
      expectedHash
    );

  } catch (error) {

    console.error(
      "FREE360_PASSWORD_VERIFY_FAILED",
      error?.name || "UnknownError"
    );

    return false;

  }

}

// ============================================
// SECURE SIX-DIGIT OTP
// ============================================

export function generateOTP() {

  const range = 1000000;

  const limit =
    Math.floor(4294967296 / range) * range;

  const random = new Uint32Array(1);

  do {

    crypto.getRandomValues(random);

  } while (random[0] >= limit);

  return String(random[0] % range)
    .padStart(6, "0");

}

// ============================================
// OTP HASHING USING HMAC
// ============================================

export async function hashOTP(
  env,
  destination,
  purpose,
  otp,
  challengeId
) {

  if (
    !env.OTP_SECRET ||
    env.OTP_SECRET.length < 32
  ) {

    throw new Error(
      "OTP security not configured"
    );

  }

  if (!challengeId) {

    throw new Error(
      "Missing OTP challenge ID"
    );

  }

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.OTP_SECRET),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const message = JSON.stringify([
    challengeId,
    destination,
    purpose,
    otp
  ]);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message)
  );

  return toHex(signature);

}

// ============================================
// OTP EXPIRY
// ============================================

export function getOTPExpiry() {

  return new Date(
    Date.now() +
    OTP_EXPIRY_MINUTES * 60 * 1000
  ).toISOString();

}

// ============================================
// SESSION EXPIRY
// ============================================

export function getSessionExpiry() {

  return new Date(
    Date.now() +
    SESSION_EXPIRY_DAYS * 86400000
  ).toISOString();

}

// ============================================
// CREATE SESSION COOKIE
// ============================================

export function createSessionCookie(token) {

  return [
    `__Host-free360_session=${token}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${SESSION_EXPIRY_DAYS * 86400}`
  ].join("; ");

}

// ============================================
// READ SESSION COOKIE
// ============================================

export function readSessionCookie(request) {

  const cookies =
    request.headers.get("Cookie") || "";

  for (const cookie of cookies.split(";")) {

    const value = cookie.trim();

    if (
      value.startsWith(
        "__Host-free360_session="
      )
    ) {

      const token = value.slice(
        "__Host-free360_session=".length
      );

      return /^[a-f0-9]{64}$/.test(token)
        ? token
        : null;

    }

  }

  return null;

}

// ============================================
// CLEAR SESSION COOKIE
// ============================================

export function clearSessionCookie() {

  return [
    "__Host-free360_session=",
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Max-Age=0"
  ].join("; ");

}

// ============================================
// SAME-ORIGIN REQUEST PROTECTION
// ============================================

export function isSameOrigin(request) {

  const origin =
    request.headers.get("Origin");

  return origin ===
    new URL(request.url).origin;

}

// ============================================
// RESEND EMAIL DELIVERY
// ============================================

export async function sendEmail(
  env,
  { to, subject, html, text }
) {

  if (!env.RESEND_API_KEY) {

    throw new Error(
      "Email service not configured"
    );

  }

  if (!isValidEmail(to)) {

    throw new Error(
      "Invalid email address"
    );

  }

  const response = await fetch(
    "https://api.resend.com/emails",
    {

      method: "POST",

      headers: {

        "Authorization":
          `Bearer ${env.RESEND_API_KEY}`,

        "Content-Type":
          "application/json"

      },

      body: JSON.stringify({

        from: "FREE360 <otp@free360.in>",

        to: [to],

        subject,

        html,

        text

      })

    }
  );

  if (!response.ok) {

    console.error(
      "FREE360_EMAIL_DELIVERY_FAILED",
      response.status
    );

    throw new Error(
      "Email delivery request failed"
    );

  }

  return response.json();

}

// ============================================
// FREE360 OTP EMAIL TEMPLATE
// ============================================

export async function sendOTPEmail(
  env,
  email,
  otp
) {

  if (!/^\d{6}$/.test(otp)) {

    throw new Error("Invalid OTP");

  }

  return sendEmail(env, {

    to: email,

    subject: "Your FREE360 Verification Code",

    text: `
Your FREE360 verification code is ${otp}.

This code expires in 5 minutes.

Do not share this code with anyone.

If you did not request this code,
you can ignore this email.

FREE360
STYLE YOUR DEVICE
    `.trim(),

    html: `
<div style="
  max-width:520px;
  margin:20px auto;
  font-family:Arial,sans-serif;
  border:1px solid #e5ebed;
  border-radius:16px;
  overflow:hidden;
">

  <div style="
    background:#073b4c;
    color:white;
    padding:28px;
    text-align:center;
  ">

    <h1 style="margin:0;">
      FREE<span style="color:#2dd4bf;">360</span>
    </h1>

    <p style="
      letter-spacing:3px;
      font-size:11px;
    ">
      STYLE YOUR DEVICE
    </p>

  </div>

  <div style="
    padding:30px;
    text-align:center;
  ">

    <h2 style="color:#073b4c;">
      Verify Your Account
    </h2>

    <p>Your verification code is:</p>

    <div style="
      background:#eef8f7;
      color:#073b4c;
      padding:20px;
      border-radius:12px;
      font-size:36px;
      font-weight:bold;
      letter-spacing:8px;
    ">
      ${otp}
    </div>

    <p>
      This code expires in 5 minutes.
    </p>

    <p style="
      color:#b42318;
      font-size:13px;
    ">
      Do not share this code with anyone.
    </p>

    <p style="
      color:#77838b;
      font-size:13px;
    ">
      If you did not request this code,
      you can safely ignore this email.
    </p>

  </div>

  <div style="
    background:#f5f8f8;
    padding:20px;
    text-align:center;
    font-size:12px;
    color:#77838b;
  ">

    FREE360 | free360.in

    <br>

    support@free360.in

  </div>

</div>
    `

  });

}
