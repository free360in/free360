// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURITY ACTIVITY API
// File: functions/api/auth/security-activity.js
// ============================================

import {
  json,
  hashToken,
  readSessionCookie,
  clearSessionCookie
} from "./auth-utils.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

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

  logout: {
    title: "Logged Out",
    description: "A session was signed out.",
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

  email_changed: {
    title: "Email Address Changed",
    description: "Your registered email address was changed.",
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
  }

};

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
// GET SECURITY ACTIVITY
// ============================================

export async function onRequestGet({ request, env }) {

  try {

    // REQUIRED CONFIGURATION

    if (!env.DB) {

      return json({

        error: "Security activity service unavailable."

      }, 503);

    }

    // VALIDATE CUSTOMER SESSION

    const user = await getCustomer(request, env);

    if (!user) {

      return unauthorized();

    }

    // READ PAGINATION

    const url = new URL(request.url);

    const pageValue =
      url.searchParams.get("page") || "1";

    const limitValue =
      url.searchParams.get("limit") ||
      String(DEFAULT_LIMIT);

    if (
      !/^\d{1,5}$/.test(pageValue) ||
      !/^\d{1,3}$/.test(limitValue)
    ) {

      return json({

        error: "Invalid pagination settings."

      }, 400);

    }

    const page = Number(pageValue);

    const limit = Math.min(
      MAX_LIMIT,
      Number(limitValue)
    );

    if (page < 1 || limit < 1) {

      return json({

        error: "Invalid page or limit."

      }, 400);

    }

    const offset = (page - 1) * limit;

    // SESSION SECURITY CONDITION

    const sessionCheck = `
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

    const sessionBindings = [

      user.session_id,

      user.id,

      user.tokenHash

    ];

    // CUSTOMER-VISIBLE SECURITY EVENTS

    const eventTypes = Object.keys(
      SECURITY_EVENTS
    );

    const placeholders = eventTypes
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
          ${placeholders}
        )

        AND ${sessionCheck}

      `).bind(

        user.id,

        ...eventTypes,

        ...sessionBindings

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
          ${placeholders}
        )

        AND ${sessionCheck}

        ORDER BY created_at DESC, id DESC

        LIMIT ?

        OFFSET ?

      `).bind(

        user.id,

        ...eventTypes,

        ...sessionBindings,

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

        AND ${sessionCheck}

        ORDER BY created_at DESC, id DESC

        LIMIT 100

      `).bind(

        user.id,

        ...sessionBindings

      ),

      // LAST SUCCESSFUL LOGIN

      env.DB.prepare(`
        SELECT created_at

        FROM user_security_logs

        WHERE user_id = ?

        AND event_type = 'login_success'

        AND ${sessionCheck}

        ORDER BY created_at DESC, id DESC

        LIMIT 1

      `).bind(

        user.id,

        ...sessionBindings

      ),

      // RECENT FAILED LOGIN ATTEMPTS

      env.DB.prepare(`
        SELECT COUNT(*) AS total

        FROM user_security_logs

        WHERE user_id = ?

        AND event_type = 'login_failed'

        AND datetime(created_at)
            >= datetime('now', '-24 hours')

        AND ${sessionCheck}

      `).bind(

        user.id,

        ...sessionBindings

      ),

      // TOTAL ACTIVE SESSIONS

      env.DB.prepare(`
        SELECT COUNT(*) AS total

        FROM user_sessions

        WHERE user_id = ?

        AND revoked_at IS NULL

        AND datetime(expires_at)
            > datetime('now')

        AND ${sessionCheck}

      `).bind(

        user.id,

        ...sessionBindings

      ),

      // FINAL SESSION VALIDATION

      env.DB.prepare(`
        SELECT 1 AS active

        WHERE ${sessionCheck}

      `).bind(

        ...sessionBindings

      )

    ]);

    // VERIFY ACTIVE SESSION

    if (!results[6].results?.[0]) {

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

    ).map(session => ({

      currentSession:
        session.id === user.session_id,

      createdAt:
        session.created_at,

      expiresAt:
        session.expires_at,

      deviceName: null,

      browser: null

    }));

    // LAST LOGIN

    const lastLoginAt =

      results[3].results?.[0]?.created_at ||

      null;

    // FAILED LOGIN ATTEMPTS

    const failedLoginAttempts = Number(

      results[4].results?.[0]?.total || 0

    );

    // ACTIVE SESSION COUNT

    const activeSessionCount = Number(

      results[5].results?.[0]?.total || 0

    );

    // PAGINATION SUMMARY

    const totalPages = Math.ceil(

      totalEvents / limit

    );

    // ========================================
    // SUCCESS RESPONSE
    // ========================================

    return json({

      success: true,

      securitySummary: {

        lastLoginAt,

        activeSessions: activeSessionCount,

        failedLoginAttemptsLast24Hours:
          failedLoginAttempts,

        recentFailedLoginAttempts:
          failedLoginAttempts > 0

      },

      sessions,

      sessionListTruncated:
        activeSessionCount > sessions.length,

      activities,

      pagination: {

        page,

        limit,

        totalEvents,

        totalPages,

        hasNextPage:
          page < totalPages,

        hasPreviousPage:
          page > 1

      },

      securityActions: {

        changePasswordAvailable: true,

        logoutAllDevicesAvailable: true,

        individualSessionLogoutAvailable: false

      }

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to retrieve security activity. Please try again."

    }, 500);

  }

}

// ============================================
// BLOCK UNSUPPORTED POST REQUESTS
// ============================================

export function onRequestPost() {

  return json({

    error: "Method not allowed."

  }, 405, {

    "Allow": "GET"

  });

}
