// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// MOBILE LOGIN API
// ============================================

import {
  json,
  generateId,
  generateToken,
  hashToken,
  verifyPassword,
  normalizePhone,
  isValidPhone,
  getSessionExpiry,
  createSessionCookie,
  isSameOrigin
} from "./auth-utils.js";
import { recordAdminActivity } from "./admin-events.js";

export async function onRequestPost({ request, env }) {

  try {

    // DATABASE CONFIGURATION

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

    const phone = normalizePhone(
      body?.phone
    );

    const password = body?.password;

    // VALIDATE MOBILE NUMBER

    if (!isValidPhone(phone)) {
      return json({
        error: "Please enter a valid mobile number."
      }, 400);
    }

    // VALIDATE PASSWORD

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    ) {
      return json({
        error: "Invalid mobile number or password."
      }, 401);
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
      WHERE phone = ?
      LIMIT 1
    `).bind(phone).first();

    if (
      !user ||
      !user.password_hash ||
      user.account_status !== "active" ||
      Number(user.phone_verified) !== 1
    ) {
      return json({
        error: "Invalid mobile number or password."
      }, 401);
    }

    // LIMIT LOGIN ATTEMPTS

    const attemptId = generateId();

    const attempt = await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )
      SELECT ?, ?, 'mobile_login_attempt'
      WHERE (
        SELECT COUNT(*)
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type = 'mobile_login_attempt'
        AND datetime(created_at) >
          datetime('now', '-15 minutes')
      ) < 5
    `).bind(
      attemptId,
      user.id,
      user.id
    ).run();

    if (attempt.meta.changes !== 1) {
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
        VALUES (?, ?, 'mobile_login_failed')
      `).bind(
        generateId(),
        user.id
      ).run();

      return json({
        error: "Invalid mobile number or password."
      }, 401);

    }

    // GENERATE SECURE SESSION

    const sessionId = generateId();

    const sessionToken = generateToken();

    const sessionHash = await hashToken(
      sessionToken
    );

    const expiresAt = getSessionExpiry();

    // CREATE SESSION AND SECURITY LOG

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
        AND phone = ?
        AND account_status = 'active'
        AND phone_verified = 1
        AND password_hash = ?
      `).bind(
        sessionId,
        sessionHash,
        expiresAt,
        user.id,
        phone,
        user.password_hash
      ),

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )
        SELECT ?, ?, 'mobile_login_success'
        WHERE EXISTS (
          SELECT 1
          FROM user_sessions
          WHERE id = ?
          AND user_id = ?
        )
      `).bind(
        generateId(),
        user.id,
        sessionId,
        user.id
      )

    ]);

    // CONFIRM SESSION CREATION

    if (results[0].meta.changes !== 1) {
      return json({
        error: "Login could not be completed."
      }, 401);
    }

    await recordAdminActivity(env, user.id, "login");

    // SUCCESS RESPONSE

    return json({

      success: true,

      authenticated: true,

      message: "Welcome to FREE360!",

      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        emailVerified:
          Number(user.email_verified) === 1,
        phoneVerified:
          Number(user.phone_verified) === 1
      },

      session: {
        expiresAt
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
