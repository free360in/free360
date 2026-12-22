// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// NOTIFICATION PREFERENCES API
// ============================================

import {
  json,
  generateId,
  hashToken,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

// ============================================
// CUSTOMER SESSION VALIDATION
// ============================================

async function getCustomer(request, env) {

  const sessionToken = readSessionCookie(request);

  if (!sessionToken) {
    return null;
  }

  const tokenHash = await hashToken(sessionToken);

  const user = await env.DB.prepare(`
    SELECT
      users.id,
      users.email,
      users.phone,
      users.email_verified,
      users.phone_verified,
      user_sessions.id AS session_id

    FROM user_sessions

    INNER JOIN users
      ON users.id = user_sessions.user_id

    WHERE user_sessions.token_hash = ?
    AND user_sessions.revoked_at IS NULL
    AND datetime(user_sessions.expires_at)
        > datetime('now')
    AND users.account_status = 'active'

    LIMIT 1

  `).bind(tokenHash).first();

  if (!user) {
    return null;
  }

  return {
    ...user,
    tokenHash
  };

}

// ============================================
// UNAUTHORIZED RESPONSE
// ============================================

function unauthorized() {

  return json({

    success: false,

    authenticated: false,

    error: "Please log in again."

  }, 401, {

    "Set-Cookie": clearSessionCookie()

  });

}

// ============================================
// GET NOTIFICATION PREFERENCES
// ============================================

export async function onRequestGet({ request, env }) {

  try {

    if (!env.DB) {
      return json({
        error: "Notification service unavailable."
      }, 503);
    }

    const user = await getCustomer(request, env);

    if (!user) {
      return unauthorized();
    }

    const preferences = await env.DB.prepare(`
      SELECT
        email_enabled,
        sms_enabled,
        whatsapp_enabled,
        updated_at

      FROM user_notification_preferences

      WHERE user_id = ?

      LIMIT 1

    `).bind(user.id).first();

    return json({

      success: true,

      preferences: {

        emailEnabled:
          preferences?.email_enabled === 1,

        smsEnabled:
          preferences?.sms_enabled === 1,

        whatsappEnabled:
          preferences?.whatsapp_enabled === 1,

        updatedAt:
          preferences?.updated_at || null

      },

      eligibility: {

        email:
          Boolean(user.email) &&
          user.email_verified === 1,

        sms:
          Boolean(user.phone) &&
          user.phone_verified === 1,

        whatsapp:
          Boolean(user.phone) &&
          user.phone_verified === 1

      },

      deliveryAvailability: {

        email: false,

        sms: false,

        whatsapp: false,

        push: false

      }

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to retrieve notification preferences."

    }, 500);

  }

}

// ============================================
// UPDATE NOTIFICATION PREFERENCES
// ============================================

export async function onRequestPost({ request, env }) {

  try {

    if (!env.DB) {
      return json({
        error: "Notification service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    // CUSTOMER SESSION

    const user = await getCustomer(request, env);

    if (!user) {
      return unauthorized();
    }

    // READ REQUEST

    let body;

    try {

      body = await request.json();

    } catch {

      return json({
        error: "Invalid request."
      }, 400);

    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return json({
        error: "Invalid notification preferences."
      }, 400);
    }

    // VALIDATE BOOLEAN SETTINGS

    if (
      typeof body.emailEnabled !== "boolean" ||
      typeof body.smsEnabled !== "boolean" ||
      typeof body.whatsappEnabled !== "boolean"
    ) {
      return json({
        error: "Please provide valid notification settings."
      }, 400);
    }

    const emailEnabled = body.emailEnabled;

    const smsEnabled = body.smsEnabled;

    const whatsappEnabled = body.whatsappEnabled;

    // EMAIL VERIFICATION REQUIRED

    if (
      emailEnabled &&
      (
        !user.email ||
        user.email_verified !== 1
      )
    ) {
      return json({
        error: "Please verify your email address first."
      }, 400);
    }

    // MOBILE VERIFICATION REQUIRED

    if (
      (smsEnabled || whatsappEnabled) &&
      (
        !user.phone ||
        user.phone_verified !== 1
      )
    ) {
      return json({
        error: "Please verify your mobile number first."
      }, 400);
    }

    // SAVE PREFERENCES

    const result = await env.DB.prepare(`
      INSERT INTO user_notification_preferences (

        user_id,
        email_enabled,
        sms_enabled,
        whatsapp_enabled,
        updated_at

      )

      SELECT ?, ?, ?, ?, CURRENT_TIMESTAMP

      WHERE EXISTS (

        SELECT 1

        FROM user_sessions

        INNER JOIN users
          ON users.id = user_sessions.user_id

        WHERE user_sessions.id = ?
        AND user_sessions.user_id = ?
        AND user_sessions.token_hash = ?
        AND user_sessions.revoked_at IS NULL

        AND datetime(user_sessions.expires_at)
            > datetime('now')

        AND users.account_status = 'active'

        AND (
          ? = 0 OR (
            users.email IS NOT NULL
            AND users.email_verified = 1
          )
        )

        AND (
          ? = 0 OR (
            users.phone IS NOT NULL
            AND users.phone_verified = 1
          )
        )

      )

      ON CONFLICT(user_id)

      DO UPDATE SET

        email_enabled = excluded.email_enabled,

        sms_enabled = excluded.sms_enabled,

        whatsapp_enabled = excluded.whatsapp_enabled,

        updated_at = CURRENT_TIMESTAMP

    `).bind(

      user.id,

      emailEnabled ? 1 : 0,

      smsEnabled ? 1 : 0,

      whatsappEnabled ? 1 : 0,

      user.session_id,

      user.id,

      user.tokenHash,

      emailEnabled ? 1 : 0,

      (smsEnabled || whatsappEnabled) ? 1 : 0

    ).run();

    if (result.meta.changes !== 1) {

      return json({

        error:
          "Unable to update preferences. Please log in again."

      }, 409);

    }

    // RECORD SECURITY ACTIVITY

    try {

      await env.DB.prepare(`
        INSERT INTO user_security_logs (

          id,
          user_id,
          event_type

        )

        VALUES (
          ?, ?, 'notification_preferences_updated'
        )

      `).bind(

        generateId(),

        user.id

      ).run();

    } catch {

      // Preferences are already saved.
      // Logging failure must not undo success.

    }

    // SUCCESS RESPONSE

    return json({

      success: true,

      message:
        "Notification preferences updated successfully.",

      preferences: {

        emailEnabled,

        smsEnabled,

        whatsappEnabled

      }

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to update notification preferences."

    }, 500);

  }

}
