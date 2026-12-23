// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURITY ACTIVITY API
// File: functions/api/auth/security-activity.js
// ============================================

// Device names, browser metadata, IP history
// and individual session logout are pending.
// Only recorded security events are displayed.
// Runtime testing is required before production.

import {
  json,
  hashToken,
  readSessionCookie,
  clearSessionCookie
} from "./auth-utils.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_SESSIONS = 100;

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

// ============================================
// SECURITY EVENT DEFINITIONS
// ============================================

const SECURITY_EVENTS = {

  account_created: {
    title: "Account Created",
    description: "Your FREE360 account was created.",
    type: "success"
  },

  login_success: {
    title: "Successful Login",
    description: "A successful login to your account.",
    type: "success"
  },

  login_failed: {
    title: "Failed Login Attempt",
    description: "An unsuccessful login attempt was recorded.",
    type: "warning"
  },

  mobile_login_success: {
    title: "Successful Mobile Login",
    description: "A successful mobile number login was recorded.",
    type: "success"
  },

  mobile_login_failed: {
    title: "Failed Mobile Login",
    description: "An unsuccessful mobile login attempt was recorded.",
    type: "warning"
  },

  email_login_success: {
    title: "Successful Email Login",
    description: "A successful email login was recorded.",
    type: "success"
  },

  email_login_failed: {
    title: "Failed Email Login",
    description: "An unsuccessful email login attempt was recorded.",
    type: "warning"
  },

  google_login_success: {
    title: "Google Login",
    description: "Your account was accessed using Google.",
    type: "success"
  },

  facebook_login_success: {
    title: "Facebook Login",
    description: "Your account was accessed using Facebook.",
    type: "success"
  },

  instagram_login_success: {
    title: "Instagram Login",
    description: "Your account was accessed using Instagram.",
    type: "success"
  },

  whatsapp_login_success: {
    title: "WhatsApp Login",
    description: "Your account was accessed using WhatsApp verification.",
    type: "success"
  },

  logout: {
    title: "Logged Out",
    description: "An account session was signed out.",
    type: "info"
  },

  logout_all_devices: {
    title: "Logged Out From All Devices",
    description: "All account sessions were signed out.",
    type: "info"
  },

  password_changed: {
    title: "Password Changed",
    description: "Your account password was changed.",
    type: "success"
  },

  password_change_failed: {
    title: "Password Change Failed",
    description: "An unsuccessful password change attempt was recorded.",
    type: "warning"
  },

  password_reset_requested: {
    title: "Password Reset Requested",
    description: "A password recovery request was recorded.",
    type: "warning"
  },

  password_reset_success: {
    title: "Password Reset Successful",
    description: "Your account password was reset.",
    type: "success"
  },

  email_change_otp_sent: {
    title: "Email Change Requested",
    description: "A verification code was sent for an email change.",
    type: "warning"
  },

  new_email_verified: {
    title: "New Email Verified",
    description: "A new email address was successfully verified.",
    type: "success"
  },

  email_verified: {
    title: "Email Verified",
    description: "Your email address was successfully verified.",
    type: "success"
  },

  email_changed: {
    title: "Email Address Changed",
    description: "Your registered email address was changed.",
    type: "success"
  },

  email_added: {
    title: "Email Address Added",
    description: "A verified email address was added to your account.",
    type: "success"
  },

  phone_change_otp_sent: {
    title: "Mobile Number Change Requested",
    description: "A verification code was requested for a mobile number change.",
    type: "warning"
  },

  new_phone_verified: {
    title: "New Mobile Number Verified",
    description: "A new mobile number was successfully verified.",
    type: "success"
  },

  phone_changed: {
    title: "Mobile Number Changed",
    description: "Your registered mobile number was changed.",
    type: "success"
  },

  phone_verified: {
    title: "Mobile Number Verified",
    description: "Your mobile number was successfully verified.",
    type: "success"
  },

  phone_added: {
    title: "Mobile Number Added",
    description: "A verified mobile number was added to your account.",
    type: "success"
  },

  whatsapp_verified: {
    title: "WhatsApp Verified",
    description: "Your WhatsApp contact was successfully verified.",
    type: "success"
  },

  profile_updated: {
    title: "Profile Updated",
    description: "Your account profile was updated.",
    type: "info"
  },

  notification_preferences_updated: {
    title: "Notification Settings Updated",
    description: "Your notification preferences were updated.",
    type: "info"
  },

  google_account_linked: {
    title: "Google Account Linked",
    description: "A Google account was linked to your account.",
    type: "success"
  },

  facebook_account_linked: {
    title: "Facebook Account Linked",
    description: "A Facebook account was linked to your account.",
    type: "success"
  },

  instagram_account_linked: {
    title: "Instagram Account Linked",
    description: "An Instagram account was linked to your account.",
    type: "success"
  },

  whatsapp_account_linked: {
    title: "WhatsApp Account Linked",
    description: "A WhatsApp account was linked to your account.",
    type: "success"
  },

  google_account_unlinked: {
    title: "Google Account Unlinked",
    description: "A Google account was disconnected.",
    type: "warning"
  },

  facebook_account_unlinked: {
    title: "Facebook Account Unlinked",
    description: "A Facebook account was disconnected.",
    type: "warning"
  },

  instagram_account_unlinked: {
    title: "Instagram Account Unlinked",
    description: "An Instagram account was disconnected.",
    type: "warning"
  },

  whatsapp_account_unlinked: {
    title: "WhatsApp Account Unlinked",
    description: "A WhatsApp account was disconnected.",
    type: "warning"
  },

  password_created: {
    title: "Account Password Created",
    description: "A password was created for your account.",
    type: "success"
  }

};

const SUCCESSFUL_LOGIN_EVENTS = [
  "login_success",
  "mobile_login_success",
  "email_login_success",
  "google_login_success",
  "facebook_login_success",
  "instagram_login_success",
  "whatsapp_login_success"
];

const FAILED_LOGIN_EVENTS = [
  "login_failed",
  "mobile_login_failed",
  "email_login_failed"
];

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
      users.email_verified,
      users.phone_verified,

      CASE
        WHEN users.password_hash IS NOT NULL
        AND length(users.password_hash) > 0
        THEN 1
        ELSE 0
      END AS has_password,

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

    error: "Please log in to view security activity."

  }, 401, {

    "Set-Cookie": clearSessionCookie()

  });

}

// ============================================
// FORMAT SECURITY EVENT
// ============================================

function formatEvent(event) {

  const details = Object.hasOwn(
    SECURITY_EVENTS,
    event.event_type
  )
    ? SECURITY_EVENTS[event.event_type]
    : {
        title: "Account Activity",
        description: "An account activity was recorded.",
        type: "info"
      };

  return {

    id: event.id,

    eventType: event.event_type,

    title: details.title,

    description: details.description,

    type: details.type,

    createdAt: event.created_at

  };

}

// ============================================
// FORMAT ACTIVE SESSION
// ============================================

function formatSession(session, currentSessionId) {

  return {

    currentSession:
      session.id === currentSessionId,

    createdAt:
      session.created_at,

    expiresAt:
      session.expires_at,

    deviceName: null,

    browser: null,

    operatingSystem: null,

    lastActiveAt: null,

    deviceInformationAvailable: false

  };

}

// ============================================
// GET SECURITY ACTIVITY
// ============================================

export async function onRequestGet({
  request,
  env
}) {

  try {

    if (!env.DB) {

      return json({

        success: false,

        error: "Security activity service unavailable."

      }, 503);

    }

    // CUSTOMER SESSION

    const user = await getCustomer(
      request,
      env
    );

    if (!user) {
      return unauthorized();
    }

    // PAGINATION

    const url = new URL(request.url);

    const pageValue =
      url.searchParams.get("page") ?? "1";

    const limitValue =
      url.searchParams.get("limit") ??
      String(DEFAULT_LIMIT);

    if (
      url.searchParams.getAll("page").length > 1 ||
      url.searchParams.getAll("limit").length > 1 ||
      !/^\d{1,5}$/.test(pageValue) ||
      !/^\d{1,3}$/.test(limitValue)
    ) {

      return json({

        success: false,

        error: "Invalid pagination settings."

      }, 400);

    }

    const page = Number(pageValue);

    const limit = Math.min(
      MAX_LIMIT,
      Number(limitValue)
    );

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(limit) ||
      page < 1 ||
      limit < 1
    ) {

      return json({

        success: false,

        error: "Invalid page or limit."

      }, 400);

    }

    const offset = (page - 1) * limit;

    const bindings = sessionBindings(user);

    // CUSTOMER-VISIBLE SECURITY EVENTS

    const eventTypes = Object.keys(
      SECURITY_EVENTS
    );

    const eventPlaceholders = eventTypes
      .map(() => "?")
      .join(",");

    const successPlaceholders =
      SUCCESSFUL_LOGIN_EVENTS
        .map(() => "?")
        .join(",");

    const failedPlaceholders =
      FAILED_LOGIN_EVENTS
        .map(() => "?")
        .join(",");

    // ========================================
    // RETRIEVE SECURITY DATA
    // ========================================

    const results = await env.DB.batch([

      // TOTAL SECURITY EVENTS

      env.DB.prepare(`
        SELECT COUNT(*) AS total

        FROM user_security_logs

        WHERE user_id = ?

        AND event_type IN (
          ${eventPlaceholders}
        )

        AND ${SESSION_CHECK}

      `).bind(

        user.id,

        ...eventTypes,

        ...bindings

      ),

      // SECURITY ACTIVITY HISTORY

      env.DB.prepare(`
        SELECT
          id,
          event_type,
          created_at

        FROM user_security_logs

        WHERE user_id = ?

        AND event_type IN (
          ${eventPlaceholders}
        )

        AND ${SESSION_CHECK}

        ORDER BY
          datetime(created_at) DESC,
          created_at DESC,
          id DESC

        LIMIT ?
        OFFSET ?

      `).bind(

        user.id,

        ...eventTypes,

        ...bindings,

        limit,

        offset

      ),

      // ACTIVE LOGIN SESSIONS

      env.DB.prepare(`
        SELECT
          id,
          created_at,
          expires_at

        FROM user_sessions

        WHERE user_id = ?

        AND revoked_at IS NULL

        AND datetime(expires_at)
            > datetime('now')

        AND ${SESSION_CHECK}

        ORDER BY
          CASE WHEN id = ? THEN 0 ELSE 1 END,
          datetime(created_at) DESC,
          created_at DESC,
          id DESC

        LIMIT ?

      `).bind(

        user.id,

        ...bindings,

        user.session_id,

        MAX_SESSIONS

      ),

      // LAST SUCCESSFUL LOGIN

      env.DB.prepare(`
        SELECT
          event_type,
          created_at

        FROM user_security_logs

        WHERE user_id = ?

        AND event_type IN (
          ${successPlaceholders}
        )

        AND ${SESSION_CHECK}

        ORDER BY
          datetime(created_at) DESC,
          created_at DESC,
          id DESC

        LIMIT 1

      `).bind(

        user.id,

        ...SUCCESSFUL_LOGIN_EVENTS,

        ...bindings

      ),

      // FAILED LOGIN ATTEMPTS IN LAST 24 HOURS

      env.DB.prepare(`
        SELECT COUNT(*) AS total

        FROM user_security_logs

        WHERE user_id = ?

        AND event_type IN (
          ${failedPlaceholders}
        )

        AND datetime(created_at)
            >= datetime('now', '-24 hours')

        AND datetime(created_at)
            <= datetime('now')

        AND ${SESSION_CHECK}

      `).bind(

        user.id,

        ...FAILED_LOGIN_EVENTS,

        ...bindings

      ),

      // TOTAL ACTIVE SESSIONS

      env.DB.prepare(`
        SELECT COUNT(*) AS total

        FROM user_sessions

        WHERE user_id = ?

        AND revoked_at IS NULL

        AND datetime(expires_at)
            > datetime('now')

        AND ${SESSION_CHECK}

      `).bind(

        user.id,

        ...bindings

      ),

      // FINAL SESSION VALIDATION

      env.DB.prepare(`
        SELECT 1 AS active

        WHERE ${SESSION_CHECK}

      `).bind(

        ...bindings

      )

    ]);

    // VERIFY DATABASE RESULTS

    if (
      !Array.isArray(results) ||
      results.length !== 7 ||
      results.some(result =>
        result?.success === false
      )
    ) {
      throw new Error(
        "Security activity database query failed."
      );
    }

    if (!results[6].results?.[0]?.active) {
      return unauthorized();
    }

    // RECHECK CURRENT CUSTOMER SESSION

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

    // ========================================
    // FORMAT SECURITY ACTIVITY
    // ========================================

    const totalEvents = Number(
      results[0].results?.[0]?.total || 0
    );

    const activities = (
      results[1].results || []
    ).map(formatEvent);

    // ========================================
    // FORMAT ACTIVE SESSIONS
    // ========================================

    const sessions = (
      results[2].results || []
    ).map(session =>
      formatSession(
        session,
        user.session_id
      )
    );

    // LAST LOGIN

    const lastLogin =
      results[3].results?.[0] || null;

    const lastLoginAt =
      lastLogin?.created_at || null;

    const lastLoginEventType =
      lastLogin?.event_type || null;

    // FAILED LOGIN ATTEMPTS

    const failedLoginAttempts = Number(
      results[4].results?.[0]?.total || 0
    );

    // ACTIVE SESSION COUNT

    const activeSessionCount = Number(
      results[5].results?.[0]?.total || 0
    );

    const otherActiveSessions = Math.max(
      0,
      activeSessionCount - 1
    );

    // PAGINATION SUMMARY

    const totalPages = Math.ceil(
      totalEvents / limit
    );

    const hasPassword =
      Number(latestUser.has_password) === 1;

    // FINAL SECURITY CHECK

    if (!(await isSessionActive(env, user))) {
      return unauthorized();
    }

    // ========================================
    // SUCCESS RESPONSE
    // ========================================

    return json({

      success: true,

      authenticated: true,

      securitySummary: {

        lastLoginAt,

        lastLoginEventType,

        activeSessions:
          activeSessionCount,

        otherActiveSessions,

        failedLoginAttemptsLast
