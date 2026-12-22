import { scrypt, timingSafeEqual } from "node:crypto";

// ============================================
// FREE360 - AUTHENTICATION UTILITIES
// PASSWORD VERIFICATION DIAGNOSTICS
// ============================================

const encoder = new TextEncoder();

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 5;
const SCRYPT_KEY_LENGTH = 32;
const SCRYPT_MAX_MEMORY = 32 * 1024 * 1024;

const PASSWORD_ITERATIONS = 600000;

// ============================================
// JSON RESPONSE
// ============================================

export function json(data, status = 200, headers = {}) {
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
// ID AND TOKEN UTILITIES
// ============================================

export function generateId() {
  return crypto.randomUUID();
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex) {
  if (
    typeof hex !== "string" ||
    !/^(?:[a-f0-9]{2})+$/i.test(hex)
  ) {
    throw new Error("Invalid hexadecimal value");
  }

  return Uint8Array.from(
    hex.match(/.{2}/g),
    byte => parseInt(byte, 16)
  );
}

export function generateToken() {
  return toHex(
    crypto.getRandomValues(new Uint8Array(32))
  );
}

export async function hashToken(token) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(token)
  );

  return toHex(digest);
}

export function safeCompare(a, b) {
  if (
    typeof a !== "string" ||
    typeof b !== "string"
  ) {
    return false;
  }

  const first = encoder.encode(a);
  const second = encoder.encode(b);

  if (first.length !== second.length) {
    return false;
  }

  return timingSafeEqual(first, second);
}

// ============================================
// EMAIL VALIDATION
// ============================================

export function normalizeEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

export function isValidEmail(email) {
  return (
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

// ============================================
// MOBILE NUMBER VALIDATION
// ============================================

export function normalizePhone(phone) {
  let value = String(phone || "")
    .replace(/\D/g, "");

  if (
    value.length === 12 &&
    value.startsWith("91")
  ) {
    value = value.slice(2);
  }

  return value;
}

export function isValidPhone(phone) {
  return (
    typeof phone === "string" &&
    /^[6-9]\d{9}$/.test(phone)
  );
}

// ============================================
// PASSWORD VALIDATION
// ============================================

export function isValidPassword(password) {
  return (
    typeof password === "string" &&
    password.length >= 8 &&
    password.length <= 128
  );
}

// ============================================
// SAFE INTERNAL PASSWORD DIAGNOSTICS
// ============================================

function passwordDiagnostic(code, algorithm = "unknown") {
  console.log(
    "FREE360_PASSWORD_DIAGNOSTIC",
    JSON.stringify({
      code,
      algorithm
    })
  );
}

// ============================================
// SCRYPT PASSWORD DERIVATION
// ============================================

function deriveScrypt(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      SCRYPT_KEY_LENGTH,
      {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: SCRYPT_MAX_MEMORY
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }

        try {
          resolve(derivedKey.toString("hex"));
        } catch (conversionError) {
          reject(conversionError);
        }
      }
    );
  });
}

// ============================================
// LEGACY PBKDF2 COMPATIBILITY
// ============================================

async function deriveLegacyPassword(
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

  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations
    },
    key,
    256
  );

  return toHex(derived);
}

// ============================================
// PASSWORD HASHING
// ============================================

export async function hashPassword(password) {
  if (!isValidPassword(password)) {
    passwordDiagnostic(
      "PASSWORD_INPUT_INVALID",
      "scrypt"
    );

    throw new Error("Invalid password");
  }

  const salt = crypto.getRandomValues(
    new Uint8Array(16)
  );

  try {
    const hash = await deriveScrypt(
      password,
      salt
    );

    if (!/^[a-f0-9]{64}$/i.test(hash)) {
      throw new Error("Invalid derived hash");
    }

    passwordDiagnostic(
      "PASSWORD_HASH_CREATED",
      "scrypt"
    );

    return [
      "scrypt",
      SCRYPT_N,
      SCRYPT_R,
      SCRYPT_P,
      toHex(salt),
      hash
    ].join("$");

  } catch {

    passwordDiagnostic(
      "SCRYPT_HASH_CREATION_FAILED",
      "scrypt"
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
  if (
    typeof password !== "string" ||
    password.length > 128
  ) {
    passwordDiagnostic(
      "PASSWORD_INPUT_INVALID"
    );

    return false;
  }

  if (
    typeof storedHash !== "string" ||
    !storedHash
  ) {
    passwordDiagnostic(
      "HASH_FORMAT_INVALID"
    );

    return false;
  }

  const parts = storedHash.split("$");

  // ==========================================
  // CURRENT SCRYPT PASSWORD FORMAT
  // ==========================================

  if (parts[0] === "scrypt") {

    if (parts.length !== 6) {

      passwordDiagnostic(
        "HASH_FORMAT_INVALID",
        "scrypt"
      );

      return false;
    }

    const [
      ,
      n,
      r,
      p,
      saltHex,
      expected
    ] = parts;

    // Validate scrypt security parameters

    if (
      n !== String(SCRYPT_N) ||
      r !== String(SCRYPT_R) ||
      p !== String(SCRYPT_P)
    ) {

      passwordDiagnostic(
        "SCRYPT_PARAMETERS_INVALID",
        "scrypt"
      );

      return false;
    }

    // Validate salt and hash format

    if (
      !/^[a-f0-9]{32}$/i.test(saltHex) ||
      !/^[a-f0-9]{64}$/i.test(expected)
    ) {

      passwordDiagnostic(
        "HASH_FORMAT_INVALID",
        "scrypt"
      );

      return false;
    }

    let actual;

    try {

      actual = await deriveScrypt(
        password,
        fromHex(saltHex)
      );

    } catch {

      passwordDiagnostic(
        "SCRYPT_RUNTIME_FAILED",
        "scrypt"
      );

      return false;
    }

    if (!/^[a-f0-9]{64}$/i.test(actual)) {

      passwordDiagnostic(
        "DERIVED_HASH_INVALID",
        "scrypt"
      );

      return false;
    }

    let matched;

    try {

      matched = safeCompare(
        actual,
        expected.toLowerCase()
      );

    } catch {

      passwordDiagnostic(
        "PASSWORD_COMPARISON_FAILED",
        "scrypt"
      );

      return false;
    }

    passwordDiagnostic(
      matched
        ? "PASSWORD_VERIFIED"
        : "PASSWORD_MISMATCH",
      "scrypt"
    );

    return matched;
  }

  // ==========================================
  // LEGACY PBKDF2 PASSWORD FORMAT
  // ==========================================

  if (parts[0] === "pbkdf2") {

    if (parts.length !== 4) {

      passwordDiagnostic(
        "HASH_FORMAT_INVALID",
        "pbkdf2"
      );

      return false;
    }

    const [
      ,
      count,
      saltHex,
      expected
    ] = parts;

    const iterations = Number(count);

    if (iterations !== PASSWORD_ITERATIONS) {

      passwordDiagnostic(
        "PBKDF2_PARAMETERS_INVALID",
        "pbkdf2"
      );

      return false;
    }

    if (
      !/^[a-f0-9]{32}$/i.test(saltHex) ||
      !/^[a-f0-9]{64}$/i.test(expected)
    ) {

      passwordDiagnostic(
        "HASH_FORMAT_INVALID",
        "pbkdf2"
      );

      return false;
    }

    let actual;

    try {

      actual = await deriveLegacyPassword(
        password,
        fromHex(saltHex),
        iterations
      );

    } catch {

      passwordDiagnostic(
        "PBKDF2_RUNTIME_FAILED",
        "pbkdf2"
      );

      return false;
    }

    let matched;

    try {

      matched = safeCompare(
        actual,
        expected.toLowerCase()
      );

    } catch {

      passwordDiagnostic(
        "PASSWORD_COMPARISON_FAILED",
        "pbkdf2"
      );

      return false;
    }

    passwordDiagnostic(
      matched
        ? "PASSWORD_VERIFIED"
        : "PASSWORD_MISMATCH",
      "pbkdf2"
    );

    return matched;
  }

  // Unknown password algorithm

  passwordDiagnostic(
    "PASSWORD_ALGORITHM_UNSUPPORTED"
  );

  return false;
}

// ============================================
// SECURE OTP GENERATION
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
// SECURE OTP HASHING
// ============================================

export async function hashOTP(
  env,
  destination,
  purpose,
  otp,
  challengeId
) {
  if (
    typeof env.OTP_SECRET !== "string" ||
    env.OTP_SECRET.length < 32
  ) {
    throw new Error(
      "OTP secret is not configured"
    );
  }

  if (!challengeId) {
    throw new Error(
      "OTP challenge ID is required"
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

  const payload = JSON.stringify([
    challengeId,
    destination,
    purpose,
    otp
  ]);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );

  return toHex(signature);
}

// ============================================
// AUTHENTICATION SETTINGS
// ============================================

export const OTP_EXPIRY_MINUTES = 5;

export const OTP_MAX_ATTEMPTS = 5;

export const SESSION_EXPIRY_DAYS = 30;

// ============================================
// EXPIRATION UTILITIES
// ============================================

export function getOTPExpiry() {
  return new Date(
    Date.now() +
    OTP_EXPIRY_MINUTES * 60 * 1000
  ).toISOString();
}

export function getSessionExpiry() {
  return new Date(
    Date.now() +
    SESSION_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
}

// ============================================
// SECURE SESSION COOKIES
// ============================================

const SESSION_COOKIE_NAME =
  "__Host-free360_session";

export function createSessionCookie(token) {
  return [
    `${SESSION_COOKIE_NAME}=${token}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${SESSION_EXPIRY_DAYS * 86400}`
  ].join("; ");
}

export function readSessionCookie(request) {
  const cookieHeader =
    request.headers.get("Cookie") || "";

  const prefix =
    `${SESSION_COOKIE_NAME}=`;

  const cookies = cookieHeader.split(";");

  for (const cookie of cookies) {
    const value = cookie.trim();

    if (value.startsWith(prefix)) {
      const token = value.slice(prefix.length);

      if (/^[a-f0-9]{64}$/.test(token)) {
        return token;
      }

      return null;
    }
  }

  return null;
}

export function clearSessionCookie() {
  return [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Max-Age=0"
  ].join("; ");
}

// ============================================
// SAME ORIGIN PROTECTION
// ============================================

export function isSameOrigin(request) {
  const origin = request.headers.get("Origin");

  if (!origin) {
    return false;
  }

  return origin === new URL(request.url).origin;
}

// ============================================
// RESEND EMAIL SERVICE
// ============================================

export async function sendEmail(
  env,
  { to, subject, html, text }
) {
  if (!env.RESEND_API_KEY) {
    throw new Error(
      "Email service is not configured"
    );
  }

  const email = normalizeEmail(to);

  if (!isValidEmail(email)) {
    throw new Error(
      "Invalid recipient email"
    );
  }

  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",

      headers: {
        Authorization:
          `Bearer ${env.RESEND_API_KEY}`,

        "Content-Type":
          "application/json"
      },

      body: JSON.stringify({
        from: "FREE360 <otp@free360.in>",
        to: [email],
        subject,
        html,
        text
      })
    }
  );

  if (!response.ok) {

    console.error(
      "FREE360_EMAIL_DELIVERY_FAILED",
      {
        status: response.status
      }
    );

    throw new Error(
      "Email delivery request failed"
    );
  }

  return response.json();
}

// ============================================
// FREE360 BRANDED OTP EMAIL
// ============================================

export async function sendOTPEmail(
  env,
  email,
  otp
) {
  if (
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp)
  ) {
    throw new Error("Invalid OTP");
  }

  const subject =
    "Your FREE360 Verification Code";

  const html = `
    <!DOCTYPE html>
    <html lang="en">

    <head>
      <meta charset="UTF-8">
      <meta
        name="viewport"
        content="width=device-width, initial-scale=1"
      >
    </head>

    <body style="
      margin:0;
      padding:24px;
      background:#f5f8f8;
      font-family:Arial,sans-serif;
      color:#17232b;
    ">

      <div style="
        max-width:520px;
        margin:0 auto;
        background:#ffffff;
        border:1px solid #e5ebed;
        border-radius:16px;
        overflow:hidden;
      ">

        <div style="
          background:#073b4c;
          color:#ffffff;
          padding:30px;
          text-align:center;
        ">

          <div style="
            font-size:32px;
            font-weight:800;
            letter-spacing:-1px;
          ">
            FREE<span style="
              color:#30d5c8;
            ">360</span>
          </div>

          <div style="
            font-size:10px;
            letter-spacing:3px;
            margin-top:8px;
          ">
            STYLE YOUR DEVICE
          </div>

        </div>

        <div style="
          padding:32px 24px;
          text-align:center;
        ">

          <h2 style="
            color:#073b4c;
            margin-top:0;
          ">
            Verify Your Account
          </h2>

          <p style="
            font-size:15px;
            line-height:1.7;
            color:#66757d;
          ">
            Use the verification code below
            to continue securely with FREE360.
          </p>

          <div style="
            background:#edf8f7;
            border:1px solid #bde5df;
            border-radius:12px;
            padding:24px 12px;
            margin:24px 0;
            font-size:34px;
            font-weight:800;
            letter-spacing:8px;
            color:#073b4c;
          ">
            ${otp}
          </div>

          <p style="
            font-size:14px;
            color:#66757d;
          ">
            This code expires in
            <strong>5 minutes.</strong>
          </p>

          <p style="
            font-size:13px;
            color:#66757d;
            line-height:1.7;
          ">
            Never share this verification code
            with anyone.
          </p>

          <p style="
            font-size:13px;
            color:#66757d;
            line-height:1.7;
          ">
            If you did not request this code,
            you can safely ignore this email.
          </p>

        </div>

        <div style="
          padding:22px;
          background:#f5f8f8;
          text-align:center;
          font-size:12px;
          color:#77838b;
          line-height:1.8;
        ">

          <strong>FREE360</strong>

          <br>

          free360.in

          <br>

          support@free360.in

        </div>

      </div>

    </body>
    </html>
  `;

  const text = [
    "FREE360 - STYLE YOUR DEVICE",
    "",
    `Your verification code is: ${otp}`,
    "",
    "This code expires in 5 minutes.",
    "Never share this code with anyone.",
    "",
    "If you did not request this code,",
    "you can safely ignore this email.",
    "",
    "FREE360",
    "free360.in",
    "support@free360.in"
  ].join("\n");

  return sendEmail(env, {
    to: email,
    subject,
    html,
    text
  });
}

// ============================================
// END OF FREE360 AUTHENTICATION UTILITIES
// ============================================
