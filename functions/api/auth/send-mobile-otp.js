import { json, isSameOrigin } from "./auth-utils.js";
import { createMobileChallenge } from "../../../lib/mobile-otp-security.js";

const WIDGET_ID = "366c766c7153393035393232";
const encoder = new TextEncoder();

async function reserveLimit(env, scope, value, max, seconds) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.OTP_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`free360:mobile-send:${scope}:${value}`)
  );

  const hash = Array.from(
    new Uint8Array(signature),
    byte => byte.toString(16).padStart(2, "0")
  ).join("");

  const result = await env.DB.prepare(`
    INSERT INTO mobile_otp_rate_limits
      (key_hash, window_start, hits)
    VALUES (?, unixepoch('now'), 1)
    ON CONFLICT(key_hash) DO UPDATE SET
      hits = CASE
        WHEN window_start <= unixepoch('now') - ?
        THEN 1 ELSE hits + 1 END,
      window_start = CASE
        WHEN window_start <= unixepoch('now') - ?
        THEN unixepoch('now') ELSE window_start END
    WHERE window_start <= unixepoch('now') - ?
       OR hits < ?
  `).bind(hash, seconds, seconds, seconds, max).run();

  return result.meta.changes === 1;
}

export async function onRequestPost({ request, env }) {
  try {
    if (
      !env.DB ||
      !env.MSG91_AUTH_KEY ||
      !env.TURNSTILE_SECRET_KEY ||
      typeof env.OTP_SECRET !== "string" ||
      env.OTP_SECRET.length < 32
    ) {
      return json({
        success: false,
        error: "Mobile verification is unavailable."
      }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    const ip = request.headers.get("CF-Connecting-IP");

    if (!ip || ip.length > 64) {
      return json({
        success: false,
        error: "Verification unavailable."
      }, 503);
    }

    let body;
    try {
      const raw = await request.text();
      if (raw.length > 8192) throw new Error();
      body = JSON.parse(raw);
    } catch {
      return json({
        success: false,
        error: "Invalid request."
      }, 400);
    }

    const phone = String(body?.phone || "").trim();
    const purpose = body?.purpose;
    const captchaToken = body?.captchaToken;

    if (
      !/^[6-9]\d{9}$/.test(phone) ||
      !["signup", "login", "forgot_password"].includes(purpose) ||
      typeof captchaToken !== "string" ||
      !captchaToken ||
      captchaToken.length > 2048
    ) {
      return json({
        success: false,
        error: "Invalid mobile verification request."
      }, 400);
    }

    if (!await reserveLimit(env, "ip", ip, 20, 600)) {
      return json({
        success: false,
        error: "Too many requests. Try again later."
      }, 429);
    }

    const captchaResponse = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY,
          response: captchaToken,
          remoteip: ip
        }),
        signal: AbortSignal.timeout(10000)
      }
    );

    const captcha = await captchaResponse.json();

    if (
      !captchaResponse.ok ||
      captcha.success !== true ||
      captcha.hostname !== new URL(request.url).hostname ||
      captcha.action !== "mobile_otp"
    ) {
      return json({
        success: false,
        error: "Please complete the security check again."
      }, 403);
    }

    if (
      !await reserveLimit(env, "phone", phone, 3, 600) ||
      !await reserveLimit(env, "daily", "all", 80, 86400)
    ) {
      return json({
        success: false,
        error: "OTP limit reached. Try again later."
      }, 429);
    }

    const response = await fetch(
      "https://api.msg91.com/api/v5/widget/sendOtp",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "authkey": env.MSG91_AUTH_KEY
        },
        body: JSON.stringify({
          widgetId: WIDGET_ID,
          identifier: "91" + phone
        }),
        signal: AbortSignal.timeout(10000)
      }
    );

    const result = await response.json();

    if (
      !response.ok ||
      result.type !== "success" ||
      typeof result.message !== "string" ||
      !result.message ||
      result.message.length > 512
    ) {
      return json({
        success: false,
        error: "Unable to send OTP."
      }, 502);
    }

    const challenge = await createMobileChallenge(
      env, phone, purpose, result.message
    );

    return json({
      success: true,
      challenge,
      message: "OTP sent."
    }, 200, {
      "Cache-Control": "no-store"
    });

  } catch {
    return json({
      success: false,
      error: "Mobile verification is unavailable."
    }, 503);
  }
}

export function onRequestGet() {
  return json({
    success: false,
    error: "Method not allowed."
  }, 405, {
    "Allow": "POST"
  });
}
