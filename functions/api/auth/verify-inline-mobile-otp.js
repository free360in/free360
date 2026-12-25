import { json, isSameOrigin } from "./auth-utils.js";
import { readMobileChallenge } from "../../../lib/mobile-otp-security.js";
import { onRequestPost as verifyAccessToken } from "./verify-mobile-otp.js";

const WIDGET_ID = "366c766c7153393035393232";

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    if (!env.DB || !env.MSG91_AUTH_KEY || !env.OTP_SECRET) {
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

    const otp = String(body?.otp || "").trim();

    if (!/^\d{4}$/.test(otp)) {
      return json({
        success: false,
        error: "Enter the four-digit OTP."
      }, 400);
    }

    let challenge;
    try {
      challenge = await readMobileChallenge(env, body?.challenge);
    } catch {
      return json({
        success: false,
        error: "Verification expired. Request a new OTP."
      }, 400);
    }

    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip || ip.length > 64) {
      return json({
        success: false,
        error: "Verification unavailable."
      }, 503);
    }

    const encoder = new TextEncoder();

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
      encoder.encode("free360:inline-mobile-verify:" + ip)
    );

    const keyHash = Array.from(
      new Uint8Array(signature),
      byte => byte.toString(16).padStart(2, "0")
    ).join("");

    const limit = await env.DB.prepare(`
      INSERT INTO mobile_otp_rate_limits
        (key_hash, window_start, hits)
      VALUES (?, unixepoch('now'), 1)
      ON CONFLICT(key_hash) DO UPDATE SET
        hits = CASE
          WHEN window_start <= unixepoch('now') - 600
          THEN 1 ELSE hits + 1 END,
        window_start = CASE
          WHEN window_start <= unixepoch('now') - 600
          THEN unixepoch('now') ELSE window_start END
      WHERE window_start <= unixepoch('now') - 600
         OR hits < 30
    `).bind(keyHash).run();

    if (limit.meta.changes !== 1) {
      return json({
        success: false,
        error: "Too many attempts. Try again later."
      }, 429);
    }

    const response = await fetch(
      "https://api.msg91.com/api/v5/widget/verifyOtp",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authkey: env.MSG91_AUTH_KEY
        },
        body: JSON.stringify({
          widgetId: WIDGET_ID,
          reqId: challenge.reqId,
          otp
        }),
        signal: AbortSignal.timeout(10000)
      }
    );

    const result = await response.json();

    if (
      !response.ok ||
      result.type !== "success" ||
      typeof result.message !== "string"
    ) {
      return json({
        success: false,
        error: "Invalid or expired OTP."
      }, 400);
    }

    const headers = new Headers(request.headers);
    headers.set("Content-Type", "application/json");
    headers.delete("Content-Length");

    const verificationRequest = new Request(request.url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        accessToken: result.message,
        purpose: challenge.purpose
      })
    });

    const verifiedResponse = await verifyAccessToken({
      ...context,
      request: verificationRequest
    });

    const verified = await verifiedResponse.json();

    if (!verifiedResponse.ok || verified.success !== true) {
      return json({
        success: false,
        error: verified.error || "Verification failed."
      }, verifiedResponse.status);
    }

    if (
      verified.phone !== challenge.phone ||
      verified.purpose !== challenge.purpose
    ) {
      return json({
        success: false,
        error: "Mobile verification mismatch."
      }, 400);
    }

    return json(verified, 200, {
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
    Allow: "POST"
  });
}
