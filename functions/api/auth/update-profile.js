// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// UPDATE CUSTOMER PROFILE API
// File: functions/api/auth/update-profile.js
// ============================================

import {
  json,
  generateId,
  hashToken,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // DATABASE CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Profile service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    // READ CURRENT SESSION

    const sessionToken = readSessionCookie(request);

    if (!sessionToken) {
      return json({
        error: "Please log in first."
      }, 401);
    }

    const tokenHash = await hashToken(sessionToken);

    // VALIDATE CUSTOMER SESSION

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

      return json({

        success: false,
        authenticated: false,
        error: "Session expired. Please log in again."

      }, 401, {

        "Set-Cookie": clearSessionCookie()

      });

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

    // VALIDATE REQUEST BODY

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return json({
        error: "Invalid profile details."
      }, 400);
    }

    // ALLOW ONLY PROFILE NAME UPDATE

    const allowedFields = ["fullName"];

    const invalidFields = Object.keys(body).filter(
      key => !allowedFields.includes(key)
    );

    if (invalidFields.length > 0) {

      return json({

        error:
          "Email and mobile number changes require separate verification."

      }, 400);

    }

    // NORMALIZE FULL NAME

    const fullName =
      typeof body.fullName === "string"
        ? body.fullName.trim().replace(/\s+/g, " ")
        : "";

    // VALIDATE FULL NAME

    if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      /[\u0000-\u001F\u007F<>]/.test(fullName)
    ) {

      return json({

        error:
          "Please enter a valid full name between 2 and 100 characters."

      }, 400);

    }

    // NO CHANGES REQUIRED

    if (fullName === user.full_name) {

      return json({

        success: true,

        message: "Your profile is already up to date.",

        user: {

          id: user.id,

          fullName: user.full_name,

          email: user.email,

          phone: user.phone,

          emailVerified:
            user.email_verified === 1,

          phoneVerified:
            user.phone_verified === 1

        }

      });

    }

    // ATOMIC PROFILE UPDATE

    const results = await env.DB.batch([

      // UPDATE CUSTOMER NAME

      env.DB.prepare(`
        UPDATE users

        SET full_name = ?,
            updated_at = CURRENT_TIMESTAMP

        WHERE id = ?
        AND account_status = 'active'

        AND EXISTS (
          SELECT 1
          FROM user_sessions

          WHERE id = ?
          AND user_id = ?
          AND token_hash = ?
          AND revoked_at IS NULL

          AND datetime(expires_at)
              > datetime('now')
        )
      `).bind(
        fullName,
        user.id,
        user.session_id,
        user.id,
        tokenHash
      ),

      // RECORD PROFILE UPDATE EVENT

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )

        SELECT ?, ?, 'profile_updated'

        WHERE changes() = 1
      `).bind(
        generateId(),
        user.id
      )

    ]);

    // CONFIRM PROFILE UPDATE

    if (results[0].meta.changes !== 1) {

      return json({

        success: false,

        error:
          "Unable to update profile. Please log in again."

      }, 409);

    }

    // RETURN UPDATED PROFILE

    return json({

      success: true,

      message:
        "Your profile has been updated successfully.",

      user: {

        id: user.id,

        fullName,

        email: user.email,

        phone: user.phone,

        emailVerified:
          user.email_verified === 1,

        phoneVerified:
          user.phone_verified === 1

      }

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to update your profile. Please try again."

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
