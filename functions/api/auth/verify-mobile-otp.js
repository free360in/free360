import {
  json,
  generateId,
  generateToken,
  hashToken,
  isSameOrigin
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.MSG91_AUTH_KEY) {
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

    const body = await request.json();

    const accessToken = String(
      body.accessToken || ""
    ).trim();

    if (
      !accessToken ||
      accessToken.length > 4096 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(accessToken)
    ) {
      return json({
        success: false,
        error: "Invalid verification token."
      }, 400);
    }

    const response = await fetch(
      "https://api.msg91.com/api/v5/widget/verifyAccessToken",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "authkey": env.MSG91_AUTH_KEY
        },
        body: JSON.stringify({
          "access-token": accessToken
        }),
        signal: AbortSignal.timeout(10000)
      }
    );

    const result = await response.json();

    if (!response.ok || result.type !== "success") {
      return json({
        success: false,
        error: "Mobile verification failed."
      }, 400);
    }

    const identifier = String(
      result.message || ""
    ).trim();

    if (!/^91[6-9]\d{9}$/.test(identifier)) {
      return json({
        success: false,
        error: "Invalid verified mobile number."
      }, 400);
    }

    const phone = identifier.slice(2);

    const providerHash = await hashToken(accessToken);
    const verificationToken = generateToken();
    const tokenHash = await hashToken(verificationToken);

    const expiresAt = new Date(
      Date.now() + 10 * 60 * 1000
    ).toISOString();

    const saved = await env.DB.prepare(`
      INSERT INTO auth_verification_tokens (
        id,
        token_hash,
        channel,
        destination,
        purpose,
        expires_at
      )
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `).bind(
      "msg91_" + providerHash,
      tokenHash,
      "mobile",
      phone,
      "signup",
      expiresAt
    ).run();

    if (saved.meta.changes !== 1) {
      return json({
        success: false,
        error: "Verification token already used."
      }, 409);
    }

    return json({
      success: true,
      verified: true,
      phone,
      verificationToken,
      expiresIn: 600,
      message: "Mobile number verified successfully."
    });

  } catch {
    return json({
      success: false,
      error: "Unable to verify mobile number."
    }, 500);
  }
}

export async function onRequestGet() {
  return json({
    success: false,
    error: "Method not allowed."
  }, 405);
}
