// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// MOBILE REGISTRATION API
// ============================================

import {
  json,
  generateId,
  hashToken,
  hashPassword,
  normalizePhone,
  isValidPhone,
  isValidPassword,
  isSameOrigin
} from "./auth-utils.js";
import { recordAdminActivity } from "./admin-events.js";

export async function onRequestPost({ request, env }) {

  let stage = "initialization";

  try {

    // ========================================
    // DATABASE CONFIGURATION
    // ========================================

    if (!env.DB) {

      return json({
        error: "Registration service unavailable."
      }, 503);

    }

    // ========================================
    // REQUEST SECURITY
    // ========================================

    if (!isSameOrigin(request)) {

      return json({
        error: "Invalid request origin."
      }, 403);

    }

    // ========================================
    // READ REQUEST
    // ========================================

    stage = "read_request";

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

    const phone = normalizePhone(
      body?.phone
    );

    const password = body?.password;

    const verificationToken = String(
      body?.verificationToken || ""
    ).trim();

    // ========================================
    // VALIDATE CUSTOMER NAME
    // ========================================

    stage = "validate_customer";

    if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      /[\x00-\x1F\x7F]/.test(fullName)
    ) {

      return json({
        error: "Please enter a valid full name."
      }, 400);

    }

    // ========================================
    // VALIDATE MOBILE NUMBER
    // ========================================

    if (!isValidPhone(phone)) {

      return json({
        error: "Please enter a valid mobile number."
      }, 400);

    }

    // ========================================
    // VALIDATE PASSWORD
    // ========================================

    if (!isValidPassword(password)) {

      return json({
        error: "Password must contain 8 to 128 characters."
      }, 400);

    }

    // ========================================
    // VALIDATE VERIFICATION TOKEN
    // ========================================

    if (!/^[a-f0-9]{64}$/.test(verificationToken)) {

      return json({
        error: "Please verify your mobile number first."
      }, 400);

    }

    stage = "hash_verification_token";

    const tokenHash = await hashToken(
      verificationToken
    );

    // ========================================
    // CHECK MOBILE VERIFICATION
    // ========================================

    stage = "check_mobile_verification";

    const verification = await env.DB.prepare(`

      SELECT id
      FROM auth_verification_tokens

      WHERE token_hash = ?
      AND channel = 'mobile'
      AND destination = ?
      AND purpose = 'signup'
      AND user_id IS NULL
      AND session_id IS NULL
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')

      LIMIT 1

    `).bind(
      tokenHash,
      phone
    ).first();

    if (!verification) {

      return json({
        error: "Mobile verification expired or invalid. Please verify again."
      }, 400);

    }

    // ========================================
    // CHECK EXISTING CUSTOMER
    // ========================================

    stage = "check_existing_customer";

    const existingUser = await env.DB.prepare(`

      SELECT id
      FROM users
      WHERE phone = ?
      LIMIT 1

    `).bind(phone).first();

    if (existingUser) {

      return json({
        error: "An account already exists with this mobile number. Please log in."
      }, 409);

    }

    // ========================================
    // GENERATE CUSTOMER ID
    // ========================================

    stage = "generate_customer_id";

    const userId = generateId();

    // ========================================
    // HASH PASSWORD
    // ========================================

    stage = "password_hashing";

    const passwordHash = await hashPassword(
      password
    );

    // ========================================
    // CREATE CUSTOMER ACCOUNT
    // ========================================

    stage = "database_registration";

    const results = await env.DB.batch([

      // CREATE CUSTOMER

      env.DB.prepare(`

        INSERT INTO users (

          id,
          full_name,
          phone,
          password_hash,
          email_verified,
          phone_verified,
          account_status

        )

        SELECT ?, ?, ?, ?, 0, 1, 'active'

        WHERE EXISTS (

          SELECT 1
          FROM auth_verification_tokens

          WHERE id = ?
          AND token_hash = ?
          AND destination = ?
          AND channel = 'mobile'
          AND purpose = 'signup'
          AND user_id IS NULL
          AND session_id IS NULL
          AND consumed_at IS NULL
          AND datetime(expires_at) > datetime('now')

        )

        ON CONFLICT(phone) DO NOTHING

      `).bind(

        userId,
        fullName,
        phone,
        passwordHash,
        verification.id,
        tokenHash,
        phone

      ),

      // ======================================
      // CONSUME VERIFICATION TOKEN
      // ======================================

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

      // ======================================
      // CREATE NOTIFICATION PREFERENCES
      // ======================================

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

      // ======================================
      // CREATE SECURITY ACTIVITY LOG
      // ======================================

      env.DB.prepare(`

        INSERT INTO user_security_logs (

          id,
          user_id,
          event_type

        )

        SELECT ?, ?, 'mobile_account_created'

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

    // ========================================
    // CONFIRM REGISTRATION
    // ========================================

    stage = "confirm_registration";

    if (
      results?.[0]?.meta?.changes !== 1 ||
      results?.[1]?.meta?.changes !== 1
    ) {

      console.warn(
        "FREE360_MOBILE_REGISTRATION_INCOMPLETE",
        {
          accountCreated:
            results?.[0]?.meta?.changes || 0,

          tokenConsumed:
            results?.[1]?.meta?.changes || 0
        }
      );

      return json({

        error:
          "Registration could not be completed. Please verify your mobile number again or log in."

      }, 409);

    }

    await recordAdminActivity(env, userId, "registration");

    // ========================================
    // SUCCESS RESPONSE
    // ========================================

    return json({

      success: true,

      message:
        "Your FREE360 account has been created successfully.",

      user: {

        id: userId,

        fullName,

        phone,

        email: null,

        emailVerified: false,

        phoneVerified: true

      }

    }, 201);

  } catch (error) {

    // ========================================
    // SAFE SERVER-SIDE ERROR LOGGING
    // ========================================

    console.error(

      "FREE360_MOBILE_REGISTRATION_FAILED",

      {

        stage,

        errorType:
          error?.name || "UnknownError"

      }

    );

    // ========================================
    // CUSTOMER ERROR RESPONSE
    // ========================================

    return json({

      success: false,

      error:
        "Unable to create account. Please try again."

    }, 500);

  }

}

// ============================================
// BLOCK GET REQUESTS
// ============================================

export function onRequestGet() {

  return json({

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}
