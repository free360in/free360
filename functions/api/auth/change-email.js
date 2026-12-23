// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE CHANGE EMAIL API
// ============================================

import {
  json,
  generateId,
  hashToken,
  verifyPassword,
  normalizeEmail,
  isValidEmail,
  isValidPassword,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin,
  sendEmail
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // REQUIRED CONFIGURATION

    if (!env.DB) {
      return json({
        success: false,
        error: "Email change service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    // READ CURRENT SESSION

    const sessionToken = readSessionCookie(request);

    if (!sessionToken) {
      return json({
        success: false,
        error: "Please log in first."
      }, 401);
    }

    const sessionHash = await hashToken(sessionToken);

    // VALIDATE CUSTOMER SESSION

    const user = await env.DB.prepare(`
      SELECT
        users.id,
        users.email,
        users.email_verified,
        users.password_hash,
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
    `).bind(sessionHash).first();

    if (!user) {
      return json({
        success: false,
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
        success: false,
        error: "Invalid request."
      }, 400);
    }

    const newEmail = normalizeEmail(body?.newEmail);
    const currentPassword = body?.currentPassword;

    const verificationToken = String(
      body?.verificationToken || ""
    ).trim();

    // VALIDATE NEW EMAIL

    if (!isValidEmail(newEmail)) {
      return json({
        success: false,
        error: "Please enter a valid new email address."
      }, 400);
    }

    if (newEmail === user.email) {
      return json({
        success: false,
        error: "New email must be different from your current email."
      }, 400);
    }

    // REQUIRE IDENTITY VERIFICATION

    if (!user.password_hash) {
      return json({
        success: false,
        error: "Additional identity verification is required."
      }, 400);
    }

    if (!isValidPassword(currentPassword)) {
      return json({
        success: false,
        error: "Please enter your current password."
      }, 400);
    }

    // VALIDATE VERIFICATION TOKEN

    if (!/^[a-f0-9]{64}$/.test(verificationToken)) {
      return json({
        success: false,
        error: "Please verify your new email address first."
      }, 400);
    }

    const verificationHash = await hashToken(
      verificationToken
    );

    // ATOMIC PASSWORD ATTEMPT LIMIT

    const attempt = await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )

      SELECT ?, ?, 'email_change_attempt'

      WHERE (
        SELECT COUNT(*)
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type = 'email_change_attempt'
        AND created_at >= datetime(
          'now', '-15 minutes'
        )
      ) < 5

      AND EXISTS (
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
        AND users.password_hash = ?
        AND users.email IS ?
      )
    `).bind(
      generateId(),
      user.id,
      user.id,
      user.session_id,
      user.id,
      sessionHash,
      user.password_hash,
      user.email
    ).run();

    if (attempt.meta.changes !== 1) {
      return json({
        success: false,
        error: "Too many attempts or session changed. Please try again later."
      }, 429, {
        "Retry-After": "900"
      });
    }

    // VERIFY CURRENT PASSWORD

    const passwordValid = await verifyPassword(
      currentPassword,
      user.password_hash
    );

    if (!passwordValid) {
      return json({
        success: false,
        error: "Current password is incorrect."
      }, 400);
    }

    // VALIDATE SESSION-BOUND VERIFICATION TOKEN

    const verification = await env.DB.prepare(`
      SELECT id

      FROM auth_verification_tokens

      WHERE token_hash = ?
      AND destination = ?
      AND channel = 'email'
      AND purpose = 'change_email'
      AND user_id = ?
      AND session_id = ?
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')

      LIMIT 1
    `).bind(
      verificationHash,
      newEmail,
      user.id,
      user.session_id
    ).first();

    if (!verification) {
      return json({
        success: false,
        error: "Email verification expired or invalid."
      }, 400);
    }

    // CHECK EMAIL AVAILABILITY

    const existingUser = await env.DB.prepare(`
      SELECT id
      FROM users
      WHERE email = ?
      AND id != ?
      LIMIT 1
    `).bind(
      newEmail,
      user.id
    ).first();

    if (existingUser) {
      return json({
        success: false,
        error: "This email address cannot be used."
      }, 409);
    }

    // UNIQUE SECURITY EVENT MARKER

    const eventId = generateId();

    const eventType = user.email
      ? "email_changed"
      : "email_added";

    // ATOMIC EMAIL CHANGE

    const results = await env.DB.batch([

      // AUTHORIZE EMAIL CHANGE

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )

        SELECT ?, users.id, ?

        FROM users

        INNER JOIN user_sessions
          ON user_sessions.user_id = users.id

        WHERE users.id = ?
        AND users.email IS ?
        AND users.password_hash = ?
        AND users.account_status = 'active'

        AND user_sessions.id = ?
        AND user_sessions.token_hash = ?
        AND user_sessions.revoked_at IS NULL
        AND datetime(user_sessions.expires_at)
            > datetime('now')

        AND NOT EXISTS (
          SELECT 1
          FROM users AS other_user
          WHERE other_user.email = ?
          AND other_user.id != ?
        )

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
          AND destination = ?
          AND channel = 'email'
          AND purpose = 'change_email'
          AND user_id = ?
          AND session_id = ?
          AND consumed_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )
      `).bind(
        eventId,
        eventType,
        user.id,
        user.email,
        user.password_hash,
        user.session_id,
        sessionHash,
        newEmail,
        user.id,
        verification.id,
        verificationHash,
        newEmail,
        user.id,
        user.session_id
      ),

      // UPDATE VERIFIED EMAIL

      env.DB.prepare(`
        UPDATE users

        SET email = ?,
            email_verified = 1,
            updated_at = CURRENT_TIMESTAMP

        WHERE id = ?

        AND EXISTS (
          SELECT 1
          FROM user_security_logs
          WHERE id = ?
          AND user_id = ?
          AND event_type = ?
        )
      `).bind(
        newEmail,
        user.id,
        eventId,
        user.id,
        eventType
      ),

      // INVALIDATE VERIFICATION TOKENS

      env.DB.prepare(`
        UPDATE auth_verification_tokens

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE consumed_at IS NULL

        AND (
          (
            user_id = ?
            AND (
              session_id IS NOT NULL
              OR purpose = 'forgot_password'
              OR purpose = 'change_email'
            )
          )
          OR (
            user_id IS NULL
            AND channel = 'email'
            AND destination IN (?, ?)
          )
        )

        AND EXISTS (
          SELECT 1
          FROM user_security_logs
          WHERE id = ?
          AND user_id = ?
          AND event_type = ?
        )
      `).bind(
        user.id,
        user.email,
        newEmail,
        eventId,
        user.id,
        eventType
      ),

      // INVALIDATE OTP CHALLENGES

      env.DB.prepare(`
        UPDATE otp_verifications

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE consumed_at IS NULL

        AND (
          (
            user_id = ?
            AND (
              session_id IS NOT NULL
              OR purpose = 'forgot_password'
              OR purpose = 'change_email'
            )
          )
          OR (
            user_id IS NULL
            AND channel = 'email'
            AND destination IN (?, ?)
          )
        )

        AND EXISTS (
          SELECT 1
          FROM user_security_logs
          WHERE id = ?
          AND user_id = ?
          AND event_type = ?
        )
      `).bind(
        user.id,
        user.email,
        newEmail,
        eventId,
        user.id,
        eventType
      ),

      // INVALIDATE LEGACY PASSWORD RESET TOKENS

      env.DB.prepare(`
        UPDATE password_resets

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM user_security_logs
          WHERE id = ?
          AND user_id = ?
          AND event_type = ?
        )
      `).bind(
        user.id,
        eventId,
        user.id,
        eventType
      ),

      // REVOKE ALL CUSTOMER SESSIONS

      env.DB.prepare(`
        UPDATE user_sessions

        SET revoked_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND revoked_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM user_security_logs
          WHERE id = ?
          AND user_id = ?
          AND event_type = ?
        )
      `).bind(
        user.id,
        eventId,
        user.id,
        eventType
      )

    ]);

    // CONFIRM EMAIL CHANGE

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1
    ) {
      return json({
        success: false,
        error: "Email could not be changed. Please verify again."
      }, 409);
    }

    // SECURITY NOTIFICATION TO OLD VERIFIED EMAIL

    let securityNotificationStatus = "not_applicable";

    if (
      user.email &&
      Number(user.email_verified) === 1
    ) {

      securityNotificationStatus = "failed";

      try {

        await sendEmail(
          env,
          user.email,
          "FREE360 Account Security Alert",
          `
            <div style="font-family:Arial,sans-serif;line-height:1.7;color:#17232b">

              <h2 style="color:#073B4C">
                FREE360 Security Alert
              </h2>

              <p>
                Your FREE360 account email address
                has been changed successfully.
              </p>

              <p>
                For your security, all active
                login sessions have been revoked.
              </p>

              <p>
                If you did not authorize this change,
                please contact our support team
                immediately.
              </p>

              <p>
                Support: support@free360.in
              </p>

              <p>
                FREE360 Account Security Team
              </p>

            </div>
          `,
          "Your FREE360 account email address has been changed. All active login sessions have been revoked. If you did not authorize this change, contact support@free360.in immediately."
        );

        securityNotificationStatus = "sent";

      } catch {

        securityNotificationStatus = "failed";

      }

    }

    // RECORD NOTIFICATION RESULT

    if (
      securityNotificationStatus !== "not_applicable"
    ) {

      try {

        await env.DB.prepare(`
          INSERT INTO user_security_logs (
            id,
            user_id,
            event_type
          )

          SELECT ?, id, ?
          FROM users
          WHERE id = ?
        `).bind(
          generateId(),
          securityNotificationStatus === "sent"
            ? "email_change_notification_sent"
            : "email_change_notification_failed",
          user.id
        ).run();

      } catch {

        // Notification logging must not
        // reverse a completed email change.

      }

    }

    // SUCCESS RESPONSE

    return json({

      success: true,

      authenticated: false,

      email: newEmail,

      emailVerified: true,

      emailAdded: !user.email,

      sessionsRevoked: Number(
        results[5].meta.changes || 0
      ),

      securityNotificationStatus,

      message: user.email
        ? "Email changed successfully. Please log in again."
        : "Email added successfully. Please log in again."

    }, 200, {

      "Set-Cookie": clearSessionCookie()

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to change email address. Please try again."

    }, 500);

  }

}

// BLOCK GET REQUESTS

export function onRequestGet() {

  return json({

    success: false,

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}
