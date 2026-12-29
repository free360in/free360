// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// File: functions/api/auth/security-activity.js
// Complete replacement for the incomplete previous file.
// Runtime testing pending.
// Device metadata and individual session logout pending.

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
    AND datetime(user_sessions.expires_at) > datetime('now')
    AND users.account_status = 'active'
  )
`;

const SECURITY_EVENTS = {
  account_created: [
    "Account Created",
    "Your FREE360 account was created.",
    "success"
  ],
  login_success: [
    "Successful Login",
    "A successful login was recorded.",
    "success"
  ],
  login_failed: [
    "Failed Login Attempt",
    "An unsuccessful login attempt was recorded.",
    "warning"
  ],
  mobile_login_success: [
    "Mobile Login",
    "You logged in using your mobile number.",
    "success"
  ],
  mobile_login_failed: [
    "Failed Mobile Login",
    "An unsuccessful mobile login was recorded.",
    "warning"
  ],
  email_login_success: [
    "Email Login",
    "You logged in using your email address.",
    "success"
  ],
  email_login_failed: [
    "Failed Email Login",
    "An unsuccessful email login was recorded.",
    "warning"
  ],
  google_login_success: [
    "Google Login",
    "A Google login was recorded.",
    "success"
  ],
  facebook_login_success: [
    "Facebook Login",
    "A Facebook login was recorded.",
    "success"
  ],
  instagram_login_success: [
    "Instagram Login",
    "An Instagram login was recorded.",
    "success"
  ],
  whatsapp_login_success: [
    "WhatsApp Login",
    "A WhatsApp login was recorded.",
    "success"
  ],
  logout: [
    "Logged Out",
    "An account session was signed out.",
    "info"
  ],
  logout_all_devices: [
    "Logged Out From All Devices",
    "All account sessions were signed out.",
    "info"
  ],
  password_changed: [
    "Password Changed",
    "Your account password was changed.",
    "success"
  ],
  password_change_failed: [
    "Password Change Failed",
    "An unsuccessful password change was recorded.",
    "warning"
  ],
  password_reset_requested: [
    "Password Reset Requested",
    "A password recovery request was recorded.",
    "warning"
  ],
  password_reset_success: [
    "Password Reset Successful",
    "Your account password was reset.",
    "success"
  ],
  password_created: [
    "Password Created",
    "An account password was created.",
    "success"
  ],
  email_change_otp_sent: [
    "Email Change Requested",
    "An email change verification code was sent.",
    "warning"
  ],
  new_email_verified: [
    "New Email Verified",
    "A new email address was verified.",
    "success"
  ],
  email_verified: [
    "Email Verified",
    "Your email address was verified.",
    "success"
  ],
  email_changed: [
    "Email Address Changed",
    "Your registered email address was changed.",
    "success"
  ],
  email_added: [
    "Email Address Added",
    "A verified email address was added.",
    "success"
  ],
  phone_change_otp_sent: [
    "Mobile Number Change Requested",
    "A mobile number change was requested.",
    "warning"
  ],
  new_phone_verified: [
    "New Mobile Number Verified",
    "A new mobile number was verified.",
    "success"
  ],
  phone_changed: [
    "Mobile Number Changed",
    "Your registered mobile number was changed.",
    "success"
  ],
  phone_verified: [
    "Mobile Number Verified",
    "Your mobile number was verified.",
    "success"
  ],
  phone_added: [
    "Mobile Number Added",
    "A verified mobile number was added.",
    "success"
  ],
  whatsapp_verified: [
    "WhatsApp Verified",
    "Your WhatsApp contact was verified.",
    "success"
  ],
  profile_updated: [
    "Profile Updated",
    "Your account profile was updated.",
    "info"
  ],
  notification_preferences_updated: [
    "Notification Settings Updated",
    "Your notification preferences were updated.",
    "info"
  ],
  google_account_linked: [
    "Google Account Linked",
    "A Google account was linked.",
    "success"
  ],
  facebook_account_linked: [
    "Facebook Account Linked",
    "A Facebook account was linked.",
    "success"
  ],
  instagram_account_linked: [
    "Instagram Account Linked",
    "An Instagram account was linked.",
    "success"
  ],
  whatsapp_account_linked: [
    "WhatsApp Account Linked",
    "A WhatsApp account was linked.",
    "success"
  ],
  google_account_unlinked: [
    "Google Account Unlinked",
    "A Google account was disconnected.",
    "warning"
  ],
  facebook_account_unlinked: [
    "Facebook Account Unlinked",
    "A Facebook account was disconnected.",
    "warning"
  ],
  instagram_account_unlinked: [
    "Instagram Account Unlinked",
    "An Instagram account was disconnected.",
    "warning"
  ],
  whatsapp_account_unlinked: [
    "WhatsApp Account Unlinked",
    "A WhatsApp account was disconnected.",
    "warning"
  ]
};

const SUCCESSFUL_LOGINS = [
  "login_success",
  "mobile_login_success",
  "email_login_success",
  "google_login_success",
  "facebook_login_success",
  "instagram_login_success",
  "whatsapp_login_success"
];

const FAILED_LOGINS = [
  "login_failed",
  "mobile_login_failed",
  "email_login_failed"
];

async function getCustomer(request, env) {
  const token = readSessionCookie(request);

  if (!token) return null;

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
    AND datetime(user_sessions.expires_at) > datetime('now')
    AND users.account_status = 'active'
    LIMIT 1
  `).bind(tokenHash).first();

  return user ? {
    ...user,
    tokenHash
  } : null;
}

function unauthorized() {
  return json({
    success: false,
    authenticated: false,
    error: "Please log in to view security activity."
  }, 401, {
    "Set-Cookie": clearSessionCookie()
  });
}

function placeholders(values) {
  return values.map(() => "?").join(",");
}

function formatEvent(event) {
  const details = Object.hasOwn(
    SECURITY_EVENTS,
    event.event_type
  ) ? SECURITY_EVENTS[event.event_type] : [
    "Account Activity",
    "An account activity was recorded.",
    "info"
  ];

  return {
    id: event.id,
    eventType: event.event_type,
    title: details[0],
    description: details[1],
    type: details[2],
    createdAt: event.created_at
  };
}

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

    const user = await getCustomer(request, env);

    if (!user) return unauthorized();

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

    if (page < 1 || limit < 1) {
      return json({
        success: false,
        error: "Invalid page or limit."
      }, 400);
    }

    const offset = (page - 1) * limit;

    const bindings = [
      user.session_id,
      user.id,
      user.tokenHash
    ];

    const summaryOnly =
      url.searchParams.get("summary") === "1";

    /*
     * The dashboard overview needs only the active-session count.
     * Keep the full activity/session history for the Security section,
     * but avoid seven history queries during the initial dashboard load.
     */
    if (summaryOnly) {
      const summary = await env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM user_sessions
        WHERE user_id = ?
        AND revoked_at IS NULL
        AND datetime(expires_at) > datetime('now')
        AND ${SESSION_CHECK}
      `).bind(
        user.id,
        ...bindings
      ).first();

      const activeSessionCount = Number(
        summary?.total || 0
      );

      if (!activeSessionCount) {
        return unauthorized();
      }

      return json({
        success: true,
        authenticated: true,
        securitySummary: {
          activeSessions: activeSessionCount,
          otherActiveSessions: Math.max(
            0,
            activeSessionCount - 1
          )
        }
      });
    }

    const eventTypes = Object.keys(SECURITY_EVENTS);

    const results = await env.DB.batch([

      env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type IN (${placeholders(eventTypes)})
        AND ${SESSION_CHECK}
      `).bind(
        user.id,
        ...eventTypes,
        ...bindings
      ),

      env.DB.prepare(`
        SELECT id, event_type, created_at
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type IN (${placeholders(eventTypes)})
        AND ${SESSION_CHECK}
        ORDER BY datetime(created_at) DESC,
          created_at DESC, id DESC
        LIMIT ? OFFSET ?
      `).bind(
        user.id,
        ...eventTypes,
        ...bindings,
        limit,
        offset
      ),

      env.DB.prepare(`
        SELECT id, created_at, expires_at
        FROM user_sessions
        WHERE user_id = ?
        AND revoked_at IS NULL
        AND datetime(expires_at) > datetime('now')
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

      env.DB.prepare(`
        SELECT event_type, created_at
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type IN (${placeholders(SUCCESSFUL_LOGINS)})
        AND ${SESSION_CHECK}
        ORDER BY datetime(created_at) DESC,
          created_at DESC, id DESC
        LIMIT 1
      `).bind(
        user.id,
        ...SUCCESSFUL_LOGINS,
        ...bindings
      ),

      env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type IN (${placeholders(FAILED_LOGINS)})
        AND datetime(created_at) >= datetime('now', '-24 hours')
        AND datetime(created_at) <= datetime('now')
        AND ${SESSION_CHECK}
      `).bind(
        user.id,
        ...FAILED_LOGINS,
        ...bindings
      ),

      env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM user_sessions
        WHERE user_id = ?
        AND revoked_at IS NULL
        AND datetime(expires_at) > datetime('now')
        AND ${SESSION_CHECK}
      `).bind(
        user.id,
        ...bindings
      ),

      env.DB.prepare(`
        SELECT 1 AS active
        WHERE ${SESSION_CHECK}
      `).bind(...bindings)

    ]);

    if (
      !Array.isArray(results) ||
      results.length !== 7 ||
      results.some(result => result?.success === false)
    ) {
      throw new Error("Database query failed.");
    }

    if (!results[6].results?.[0]?.active) {
      return unauthorized();
    }

    const latestUser = await getCustomer(request, env);

    if (
      !latestUser ||
      latestUser.id !== user.id ||
      latestUser.session_id !== user.session_id
    ) {
      return unauthorized();
    }

    const totalEvents = Number(
      results[0].results?.[0]?.total || 0
    );

    const activities = (
      results[1].results || []
    ).map(formatEvent);

    const sessions = (
      results[2].results || []
    ).map(session => ({
      currentSession: session.id === user.session_id,
      createdAt: session.created_at,
      expiresAt: session.expires_at,
      deviceName: null,
      browser: null,
      operatingSystem: null,
      lastActiveAt: null,
      deviceInformationAvailable: false
    }));

    const lastLogin =
      results[3].results?.[0] || null;

    const failedLoginAttempts = Number(
      results[4].results?.[0]?.total || 0
    );

    const activeSessionCount = Number(
      results[5].results?.[0]?.total || 0
    );

    const totalPages = Math.ceil(
      totalEvents / limit
    );

    const hasPassword =
      Number(latestUser.has_password) === 1;

    return json({
      success: true,
      authenticated: true,

      securitySummary: {
        lastLoginAt:
          lastLogin?.created_at || null,

        lastLoginEventType:
          lastLogin?.event_type || null,

        activeSessions:
          activeSessionCount,

        otherActiveSessions:
          Math.max(0, activeSessionCount - 1),

        failedLoginAttemptsLast24Hours:
          failedLoginAttempts,

        recentFailedLoginAttempts:
          failedLoginAttempts > 0,

        emailVerified:
          Number(latestUser.email_verified) === 1,

        phoneVerified:
          Number(latestUser.phone_verified) === 1,

        passwordConfigured:
          hasPassword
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
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
      },

      securityActions: {
        changePasswordAvailable: hasPassword,
        createPasswordAvailable: false,
        logoutAllDevicesAvailable: true,
        individualSessionLogoutAvailable: false
      },

      capabilities: {
        securityHistory: true,
        activeSessionHistory: true,
        deviceInformation: false,
        browserInformation: false,
        ipAddressHistory: false,
        individualSessionLogout: false
      }
    });

  } catch {
    console.error(
      "FREE360_SECURITY_ACTIVITY_ERROR"
    );

    return json({
      success: false,
      error: "Unable to retrieve security activity. Please try again."
    }, 500);
  }
}

function methodNotAllowed() {
  return json({
    success: false,
    error: "Method not allowed."
  }, 405, {
    "Allow": "GET"
  });
}

export function onRequestPost() {
  return methodNotAllowed();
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

// END OF SECURITY ACTIVITY API
