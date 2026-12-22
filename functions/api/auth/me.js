// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// CURRENT CUSTOMER PROFILE API
// File: functions/api/auth/me.js
// ============================================

import {
  json,
  hashToken,
  readSessionCookie,
  clearSessionCookie
} from "./auth-utils.js";

export async function onRequestGet({ request, env }) {

  try {

    // DATABASE CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Account service unavailable."
      }, 503);
    }

    // READ SESSION COOKIE

    const sessionToken = readSessionCookie(
      request
    );

    if (!sessionToken) {
      return json({
        success: false,
        authenticated: false,
        message: "Please log in."
      }, 401);
    }

    // HASH SESSION TOKEN

    const tokenHash = await hashToken(
      sessionToken
    );

    // VALIDATE SESSION AND CUSTOMER ACCOUNT

    const user = await env.DB.prepare(`
      SELECT
        users.id,
        users.full_name,
        users.email,
        users.phone,
        users.email_verified,
        users.phone_verified,
        users.account_status,
        users.created_at,
        users.updated_at,
        user_sessions.expires_at AS session_expiry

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

    // INVALID OR EXPIRED SESSION

    if (!user) {
      return json({

        success: false,

        authenticated: false,

        message: "Session expired. Please log in again."

      }, 401, {

        "Set-Cookie": clearSessionCookie()

      });
    }

    // RETURN CUSTOMER PROFILE

    return json({

      success: true,

      authenticated: true,

      user: {

        id: user.id,

        fullName: user.full_name,

        email: user.email,

        phone: user.phone,

        emailVerified:
          user.email_verified === 1,

        phoneVerified:
          user.phone_verified === 1,

        accountStatus:
          user.account_status,

        createdAt:
          user.created_at,

        updatedAt:
          user.updated_at

      },

      session: {

        expiresAt: user.session_expiry

      }

    });

  } catch {

    return json({

      success: false,

      error: "Unable to retrieve account details."

    }, 500);

  }

}

// BLOCK POST REQUESTS

export function onRequestPost() {

  return json({

    error: "Method not allowed."

  }, 405, {

    "Allow": "GET"

  });

}
