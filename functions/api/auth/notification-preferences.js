// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// NOTIFICATION PREFERENCES API
// ============================================

// Email delivery uses the existing Resend configuration when available.
// SMS and WhatsApp remain disabled until provider setup and verification.

import {
  json,
  generateId,
  hashToken,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

import { syncMsg91Contact } from "../../_shared/msg91-whatsapp.js";

const SESSION_CHECK = `
  EXISTS (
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
  )
`;

function getDeliveryAvailability(env) {
  return {
    email: Boolean(env?.RESEND_API_KEY),
    sms: Boolean(
      env?.MSG91_AUTH_KEY &&
      env?.MSG91_CUSTOMER_SMS_TEMPLATE_ID
    ),
    whatsapp: Boolean(
      env?.MSG91_AUTH_KEY &&
      env?.MSG91_SEGMENTO_PHONEBOOK_ID &&
      env?.MSG91_WHATSAPP_INTEGRATED_NUMBER &&
      env?.MSG91_CUSTOMER_ORDER_TEMPLATE_NAME
    ),
    push: false
  };
}

// ============================================
// CUSTOMER SESSION VALIDATION
// ============================================

async function getCustomer(request, env) {
  const token = readSessionCookie(request);

  if (!token) {
    return null;
  }

  const tokenHash = await hashToken(token);

  const user = await env.DB.prepare(`
    SELECT
      users.id,
      users.full_name,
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

function sessionBindings(user) {
  return [
    user.session_id,
    user.id,
    user.tokenHash
  ];
}

async function isSessionActive(env, user) {
  const result = await env.DB.prepare(`
    SELECT 1 AS active
    WHERE ${SESSION_CHECK}
  `).bind(
    ...sessionBindings(user)
  ).first();

  return Boolean(result?.active);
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
// FORMAT PREFERENCES
// ============================================

function formatPreferences(preferences) {
  return {
    emailEnabled:
      preferences?.email_enabled === 1,

    smsEnabled:
      preferences?.sms_enabled === 1,

    whatsappEnabled:
      preferences?.whatsapp_enabled === 1,

    updatedAt:
      preferences?.updated_at || null
  };
}

function getEligibility(user) {
  return {
    email:
      Boolean(user.email) &&
      user.email_verified === 1,

    sms:
      Boolean(user.phone) &&
      user.phone_verified === 1,

    // A verified mobile number is the WhatsApp destination.
    whatsapp:
      Boolean(user.phone) &&
      user.phone_verified === 1
  };
}

// ============================================
// GET NOTIFICATION PREFERENCES
// ============================================

export async function onRequestGet({
  request,
  env
}) {
  try {
    if (!env.DB) {
      return json({
        success: false,
        error: "Notification service unavailable."
      }, 503);
    }

    const user = await getCustomer(
      request,
      env
    );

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
      AND ${SESSION_CHECK}
      LIMIT 1
    `).bind(
      user.id,
      ...sessionBindings(user)
    ).first();

    const latestUser = await getCustomer(
      request,
      env
    );

    if (
      !latestUser ||
      latestUser.id !== user.id ||
      latestUser.session_id !== user.session_id
    ) {
      return unauthorized();
    }

    return json({
      success: true,

      authenticated: true,

      preferences:
        formatPreferences(preferences),

      eligibility:
        getEligibility(latestUser),

      deliveryAvailability: {
        ...getDeliveryAvailability(env)
      },

      automaticChannelFallback: false,

      pushSupported: false

    });

  } catch {
    console.error(
      "FREE360_NOTIFICATION_PREFERENCES_GET_ERROR"
    );

    return json({
      success: false,
      error: "Unable to retrieve notification preferences."
    }, 500);
  }
}

// ============================================
// UPDATE NOTIFICATION PREFERENCES
// ============================================

export async function onRequestPost({
  request,
  env
}) {
  try {
    if (!env.DB) {
      return json({
        success: false,
        error: "Notification service unavailable."
      }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    const user = await getCustomer(
      request,
      env
    );

    if (!user) {
      return unauthorized();
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        success: false,
        error: "Invalid request."
      }, 400);
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return json({
        success: false,
        error: "Invalid notification preferences."
      }, 400);
    }

    const allowedFields = new Set([
      "emailEnabled",
      "smsEnabled",
      "whatsappEnabled"
    ]);

    if (
      Object.keys(body).some(
        key => !allowedFields.has(key)
      )
    ) {
      return json({
        success: false,
        error: "Unsupported notification settings."
      }, 400);
    }

    if (
      typeof body.emailEnabled !== "boolean" ||
      typeof body.smsEnabled !== "boolean" ||
      typeof body.whatsappEnabled !== "boolean"
    ) {
      return json({
        success: false,
        error: "Please provide valid notification settings."
      }, 400);
    }

    const emailEnabled = body.emailEnabled;

    const smsEnabled = body.smsEnabled;

    const whatsappEnabled = body.whatsappEnabled;

    // ============================================
    // INDEPENDENT CHANNEL VALIDATION
    // ============================================

    const eligibility = getEligibility(user);

    if (
      emailEnabled &&
      !eligibility.email
    ) {
      return json({
        success: false,
        code: "EMAIL_VERIFICATION_REQUIRED",
        error: "Please verify your email address first."
      }, 400);
    }

    if (
      smsEnabled &&
      !eligibility.sms
    ) {
      return json({
        success: false,
        code: "MOBILE_VERIFICATION_REQUIRED",
        error: "Please verify your mobile number first."
      }, 400);
    }

    const deliveryAvailability =
      getDeliveryAvailability(env);

    if (
      smsEnabled &&
      !deliveryAvailability.sms
    ) {
      return json({
        success: false,
        code: "SMS_PROVIDER_UNAVAILABLE",
        error: "SMS updates are not configured yet."
      }, 409);
    }

    if (
      whatsappEnabled &&
      !eligibility.whatsapp
    ) {
      return json({
        success: false,
        code: "MOBILE_VERIFICATION_REQUIRED",
        error: "Please verify your mobile number first."
      }, 400);
    }

    if (
      whatsappEnabled &&
      !deliveryAvailability.whatsapp
    ) {
      return json({
        success: false,
        code: "WHATSAPP_PROVIDER_UNAVAILABLE",
        error: "WhatsApp updates are not configured yet."
      }, 409);
    }

    // ============================================
    // CURRENT PREFERENCES
    // ============================================

    const current = await env.DB.prepare(`
      SELECT
        email_enabled,
        sms_enabled,
        whatsapp_enabled,
        updated_at
      FROM user_notification_preferences
      WHERE user_id = ?
      AND ${SESSION_CHECK}
      LIMIT 1
    `).bind(
      user.id,
      ...sessionBindings(user)
    ).first();

    if (!(await isSessionActive(env, user))) {
      return unauthorized();
    }

    const previous = formatPreferences(current);

    if (
      current &&
      previous.emailEnabled === emailEnabled &&
      previous.smsEnabled === smsEnabled &&
      previous.whatsappEnabled === whatsappEnabled
    ) {
      return json({
        success: true,
        authenticated: true,
        changed: false,
        message: "Notification preferences are already up to date.",
        preferences: previous,
        deliveryAvailability: {
          ...getDeliveryAvailability(env)
        },
        automaticChannelFallback: false
      });
    }

    // ============================================
    // SAVE PREFERENCES AND SECURITY ACTIVITY
    // ============================================

    const updatedAt = new Date().toISOString();

    const results = await env.DB.batch([

      env.DB.prepare(`
        INSERT INTO user_notification_preferences (
          user_id,
          email_enabled,
          sms_enabled,
          whatsapp_enabled,
          updated_at
        )

        SELECT ?, ?, ?, ?, ?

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
              AND users.email = ?
            )
          )

          AND (
            ? = 0 OR (
              users.phone IS NOT NULL
              AND users.phone_verified = 1
              AND users.phone = ?
            )
          )
        )

        ON CONFLICT(user_id)

        DO UPDATE SET
          email_enabled = excluded.email_enabled,
          sms_enabled = excluded.sms_enabled,
          whatsapp_enabled = excluded.whatsapp_enabled,
          updated_at = excluded.updated_at

        WHERE
          user_notification_preferences.email_enabled
            <> excluded.email_enabled

          OR user_notification_preferences.sms_enabled
            <> excluded.sms_enabled

          OR user_notification_preferences.whatsapp_enabled
            <> excluded.whatsapp_enabled

      `).bind(
        user.id,
        emailEnabled ? 1 : 0,
        smsEnabled ? 1 : 0,
        whatsappEnabled ? 1 : 0,
        updatedAt,

        ...sessionBindings(user),

        emailEnabled ? 1 : 0,
        user.email || null,

        smsEnabled ? 1 : 0,
        user.phone || null
      ),

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type,
          created_at
        )

        SELECT ?, ?, ?, ?

        WHERE changes() = 1
        AND ${SESSION_CHECK}

      `).bind(
        generateId(),
        user.id,
        "notification_preferences_updated",
        updatedAt,

        ...sessionBindings(user)
      )

    ]);

    const changed = Number(
      results[0]?.meta?.changes || 0
    ) === 1;

    // ============================================
    // FINAL SESSION AND PREFERENCES CHECK
    // ============================================

    const latestUser = await getCustomer(
      request,
      env
    );

    if (
      !latestUser ||
      latestUser.id !== user.id ||
      latestUser.session_id !== user.session_id
    ) {
      return unauthorized();
    }

    const saved = await env.DB.prepare(`
      SELECT
        email_enabled,
        sms_enabled,
        whatsapp_enabled,
        updated_at
      FROM user_notification_preferences
      WHERE user_id = ?
      AND ${SESSION_CHECK}
      LIMIT 1
    `).bind(
      user.id,
      ...sessionBindings(user)
    ).first();

    if (!(await isSessionActive(env, user))) {
      return unauthorized();
    }

    const preferences = formatPreferences(saved);

    if (changed) {
      try {
        await syncMsg91Contact(env, {
          name: latestUser.full_name,
          email: latestUser.email,
          phone: latestUser.phone,
          marketingOptIn: preferences.whatsappEnabled,
          smsMarketingOptIn: preferences.smsEnabled
        });
      } catch {
        console.error(
          "FREE360_MSG91_PREFERENCE_SYNC_ERROR"
        );
      }
    }

    const latestEligibility =
      getEligibility(latestUser);

    if (
      !saved ||
      preferences.emailEnabled !== emailEnabled ||
      preferences.smsEnabled !== smsEnabled ||
      preferences.whatsappEnabled !== whatsappEnabled ||
      (emailEnabled && !latestEligibility.email) ||
      (smsEnabled && !latestEligibility.sms)
    ) {
      return json({
        success: false,
        error: "Preferences could not be safely updated. Please try again."
      }, 409);
    }

    // ============================================
    // SUCCESS RESPONSE
    // ============================================

    return json({
      success: true,

      authenticated: true,

      changed,

      message: changed
        ? "Notification preferences updated successfully."
        : "Notification preferences are already up to date.",

      preferences,

      eligibility: latestEligibility,

      deliveryAvailability: {
        ...getDeliveryAvailability(env)
      },

      automaticChannelFallback: false,

      pushSupported: false

    });

  } catch {
    console.error(
      "FREE360_NOTIFICATION_PREFERENCES_UPDATE_ERROR"
    );

    return json({
      success: false,
      error: "Unable to update notification preferences."
    }, 500);
  }
}

// ============================================
// BLOCK UNSUPPORTED METHODS
// ============================================

function methodNotAllowed() {
  return json({
    success: false,
    error: "Method not allowed."
  }, 405, {
    "Allow": "GET, POST"
  });
}

export function onRequestPut() {
  return methodNotAllowed();
}

export function onRequestPatch() {
  return methodNotAllowed();
}

export function onRequestDelete() {
  return methodNotAllowed();
}

// ============================================
// END OF NOTIFICATION PREFERENCES API
// ============================================
