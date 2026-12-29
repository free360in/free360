// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// CUSTOMER REGISTRATION API
// ============================================

import {
  json,
  generateId,
  hashToken,
  hashPassword,
  normalizeEmail,
  isValidEmail,
  isValidPassword,
  isSameOrigin
} from "./auth-utils.js";
import { recordAdminActivity } from "./admin-events.js";

export async function onRequestPost({ request, env }) {

  try {

    // DATABASE CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Registration service unavailable."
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
        error: "Invalid registration request."
      }, 400);
    }

    const fullName = String(
      body?.fullName || ""
    ).trim();

    const email = normalizeEmail(body?.email);

    const password = body?.password;

    const verificationToken = String(
      body?.verificationToken || ""
    ).trim();

    // VALIDATE CUSTOMER NAME

    if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      /[\x00-\x1F\x7F]/.test(fullName)
    ) {
      return json({
        error: "Please enter a valid full name."
      }, 400);
    }

    // VALIDATE EMAIL

    if (!isValidEmail(email)) {
      return json({
        error: "Please enter a valid email address."
      }, 400);
    }

    // VALIDATE PASSWORD

    if (!isValidPassword(password)) {
      return json({
        error: "Password must contain 8 to 128 characters."
      }, 400);
    }

    // VALIDATE VERIFICATION TOKEN

    if (!/^[a-f0-9]{64}$/.test(verificationToken)) {
      return json({
        error: "Please verify your email address first."
      }, 400);
    }

    const tokenHash = await hashToken(
      verificationToken
    );

    // CHECK EMAIL VERIFICATION

    const verification = await env.DB.prepare(`
      SELECT id
      FROM auth_verification_tokens
      WHERE token_hash = ?
      AND channel = 'email'
      AND destination = ?
      AND purpose = 'signup'
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')
      LIMIT 1
    `).bind(
      tokenHash,
      email
    ).first();

    if (!verification) {
      return json({
        error: "Email verification expired or invalid. Please verify again."
      }, 400);
    }

    // CHECK EXISTING ACCOUNT

    const existingUser = await env.DB.prepare(`
      SELECT id
      FROM users
      WHERE email = ?
      LIMIT 1
    `).bind(email).first();

    if (existingUser) {
      return json({
        error: "An account already exists. Please log in."
      }, 409);
    }

    // GENERATE CUSTOMER ID

    const userId = generateId();

    // HASH PASSWORD

    const passwordHash = await hashPassword(
      password
    );

    // CREATE ACCOUNT AND CONSUME TOKEN
    // USING ATOMIC DATABASE BATCH

    const results = await env.DB.batch([

      env.DB.prepare(`
        INSERT INTO users (
          id,
          full_name,
          email,
          password_hash,
          email_verified,
          phone_verified,
          account_status
        )
        SELECT ?, ?, ?, ?, 1, 0, 'active'
        WHERE EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
          AND destination = ?
          AND channel = 'email'
          AND purpose = 'signup'
          AND consumed_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )
        ON CONFLICT(email) DO NOTHING
      `).bind(
        userId,
        fullName,
        email,
        passwordHash,
        verification.id,
        tokenHash,
        email
      ),

      env.DB.prepare(`
        UPDATE auth_verification_tokens
        SET consumed_at = CURRENT_TIMESTAMP
        WHERE id = ?
        AND token_hash = ?
        AND consumed_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
        )
      `).bind(
        verification.id,
        tokenHash,
        userId
      ),

      env.DB.prepare(`
        INSERT INTO user_notification_preferences (
          user_id,
          email_enabled,
          sms_enabled,
          whatsapp_enabled
        )
        SELECT ?, 0, 0, 0
        WHERE EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
        )
      `).bind(
        userId,
        userId
      ),

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )
        SELECT ?, ?, 'account_created'
        WHERE EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
        )
      `).bind(
        generateId(),
        userId,
        userId
      )

    ]);

    // CONFIRM REGISTRATION

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1
    ) {
      return json({
        error: "Registration could not be completed. Please verify your email again or log in."
      }, 409);
    }

    await recordAdminActivity(env, userId, "registration");

    // SUCCESS RESPONSE

    return json({
      success: true,

      message: "Your FREE360 account has been created successfully.",

      user: {
        id: userId,
        fullName,
        email,
        emailVerified: true,
        phoneVerified: false
      }

    }, 201);

  } catch {

    return json({
      error: "Unable to create account. Please try again."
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
