// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// CUSTOMER LOGIN API

import {
  json,
  generateId,
  generateToken,
  hashToken,
  verifyPassword,
  normalizeEmail,
  isValidEmail,
  isSameOrigin,
  getSessionExpiry,
  createSessionCookie
} from "./auth-utils.js";
import { recordAdminActivity } from "./admin-events.js";

export async function onRequestPost({ request, env }) {
  try {

    // REQUIRED CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Login service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    // READ REQUEST

    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        error: "Invalid login request."
      }, 400);
    }

    const email = normalizeEmail(body?.email);
    const password = body?.password;

    // INPUT VALIDATION

    if (
      !isValidEmail(email) ||
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    ) {
      return json({
        error: "Invalid email or password."
      }, 400);
    }

    // FIND CUSTOMER ACCOUNT

    const user = await env.DB.prepare(`
      SELECT
        id,
        full_name,
        email,
        phone,
        password_hash,
        email_verified,
        phone_verified,
        account_status
      FROM users
      WHERE email = ?
      LIMIT 1
    `).bind(email).first();

    // CHECK ACCOUNT

    if (
      !user ||
      !user.password_hash ||
      user.account_status !== "active" ||
      user.email_verified !== 1
    ) {
      return json({
        error: "Invalid email or password."
      }, 401);
    }

    // CHECK RECENT LOGIN ATTEMPTS

    const attempts = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM user_security_logs
      WHERE user_id = ?
      AND event_type = 'login_failed'
      AND created_at >= datetime('now', '-15 minutes')
    `).bind(user.id).first();

    if (Number(attempts?.total || 0) >= 5) {
      return json({
        error: "Too many login attempts. Please try again after 15 minutes."
      }, 429, {
        "Retry-After": "900"
      });
    }

    // VERIFY PASSWORD

    const passwordValid = await verifyPassword(
      password,
      user.password_hash
    );

    if (!passwordValid) {

      await env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )
        VALUES (?, ?, 'login_failed')
      `).bind(
        generateId(),
        user.id
      ).run();

      return json({
        error: "Invalid email or password."
      }, 401);
    }

    // GENERATE SECURE SESSION

    const sessionId = generateId();
    const sessionToken = generateToken();

    const tokenHash = await hashToken(
      sessionToken
    );

    const expiresAt = getSessionExpiry();

    // SAVE SESSION AND SECURITY LOG

    const results = await env.DB.batch([

      env.DB.prepare(`
        INSERT INTO user_sessions (
          id,
          user_id,
          token_hash,
          expires_at
        )
        SELECT ?, id, ?, ?
        FROM users
        WHERE id = ?
        AND account_status = 'active'
        AND email_verified = 1
        AND password_hash = ?
      `).bind(
        sessionId,
        tokenHash,
        expiresAt,
        user.id,
        user.password_hash
      ),

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )
        SELECT ?, ?, 'login_success'
        WHERE EXISTS (
          SELECT 1
          FROM user_sessions
          WHERE id = ?
        )
      `).bind(
        generateId(),
        user.id,
        sessionId
      )

    ]);

    if (results[0].meta.changes !== 1) {
      return json({
        error: "Login could not be completed."
      }, 401);
    }

    await recordAdminActivity(env, user.id, "login");

    // SUCCESS RESPONSE

    return json({

      success: true,

      message: "Welcome to FREE360.",

      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        emailVerified: user.email_verified === 1,
        phoneVerified: user.phone_verified === 1
      }

    }, 200, {

      "Set-Cookie": createSessionCookie(
        sessionToken
      )

    });

  } catch {

    return json({
      error: "Unable to log in. Please try again."
    }, 500);

  }
}

// BLOCK GET REQUESTS

export function onRequestGet() {
  return json({
    error: "Method not allowed."
  }, 405, {
    "Allow": "POST"
  });
}
