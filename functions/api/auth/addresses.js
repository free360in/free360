// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SAVED ADDRESSES API
// File: functions/api/auth/addresses.js
// ============================================

import {
  json,
  generateId,
  hashToken,
  normalizePhone,
  isValidPhone,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

const MAX_ADDRESSES = 10;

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
    id: user.id,
    sessionId: user.session_id,
    tokenHash
  };

}

// ============================================
// SESSION SECURITY CONDITION
// ============================================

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

function sessionBindings(user) {
  return [
    user.sessionId,
    user.id,
    user.tokenHash
  ];
}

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
// ADDRESS VALIDATION
// ============================================

function cleanText(value) {

  return typeof value === "string"
    ? value.trim().replace(/\s+/g, " ")
    : "";

}

function validText(value, min, max) {

  return (
    value.length >= min &&
    value.length <= max &&
    !/[\u0000-\u001F\u007F<>]/.test(value)
  );

}

function validateAddress(body) {

  const address = {

    fullName: cleanText(body.fullName),

    phone: normalizePhone(body.phone),

    houseFlat: cleanText(body.houseFlat),

    area: cleanText(body.area),

    landmark: cleanText(body.landmark),

    city: cleanText(body.city),

    state: cleanText(body.state),

    pincode: cleanText(body.pincode),

    isDefault: body.isDefault === true

  };

  if (!validText(address.fullName, 2, 100)) {
    return { error: "Please enter a valid full name." };
  }

  if (!isValidPhone(address.phone)) {
    return { error: "Please enter a valid mobile number." };
  }

  if (!validText(address.houseFlat, 1, 200)) {
    return { error: "Please enter house or flat details." };
  }

  if (!validText(address.area, 2, 200)) {
    return { error: "Please enter area or street details." };
  }

  if (!validText(address.landmark, 0, 150)) {
    return { error: "Please enter a valid landmark." };
  }

  if (!validText(address.city, 2, 100)) {
    return { error: "Please enter a valid city." };
  }

  if (!validText(address.state, 2, 100)) {
    return { error: "Please enter a valid state." };
  }

  if (!/^[1-9]\d{5}$/.test(address.pincode)) {
    return { error: "Please enter a valid 6-digit PIN code." };
  }

  return { address };

}

// ============================================
// FORMAT ADDRESS RESPONSE
// ============================================

function formatAddress(row) {

  return {

    id: row.id,

    fullName: row.full_name,

    phone: row.phone,

    houseFlat: row.house_flat,

    area: row.area,

    landmark: row.landmark || "",

    city: row.city,

    state: row.state,

    pincode: row.pincode,

    isDefault: row.is_default === 1,

    createdAt: row.created_at

  };

}

// ============================================
// GET ALL SAVED ADDRESSES
// ============================================

export async function onRequestGet({ request, env }) {

  try {

    if (!env.DB) {
      return json({
        error: "Address service unavailable."
      }, 503);
    }

    const user = await getCustomer(request, env);

    if (!user) {
      return unauthorized();
    }

    const result = await env.DB.prepare(`
      SELECT *
      FROM user_addresses

      WHERE user_id = ?
      AND ${SESSION_CHECK}

      ORDER BY
        is_default DESC,
        created_at DESC,
        id DESC

    `).bind(
      user.id,
      ...sessionBindings(user)
    ).all();

    const addresses = (result.results || [])
      .map(formatAddress);

    return json({

      success: true,

      addresses,

      totalAddresses: addresses.length,

      maxAddresses: MAX_ADDRESSES

    });

  } catch {

    return json({

      success: false,

      error: "Unable to retrieve saved addresses."

    }, 500);

  }

}

// ============================================
// ADDRESS MANAGEMENT
// ============================================

export async function onRequestPost({ request, env }) {

  try {

    if (!env.DB) {
      return json({
        error: "Address service unavailable."
      }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    const user = await getCustomer(request, env);

    if (!user) {
      return unauthorized();
    }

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
        error: "Invalid address details."
      }, 400);
    }

    const action = String(body.action || "");

    // ========================================
    // ADD NEW ADDRESS
    // ========================================

    if (action === "add") {

      const validation = validateAddress(body);

      if (validation.error) {
        return json({
          error: validation.error
        }, 400);
      }

      const address = validation.address;

      const addressId = generateId();

      const results = await env.DB.batch([

        // INSERT NEW ADDRESS

        env.DB.prepare(`
          INSERT INTO user_addresses (
            id,
            user_id,
            full_name,
            phone,
            house_flat,
            area,
            landmark,
            city,
            state,
            pincode,
            is_default
          )

          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,

          CASE
            WHEN NOT EXISTS (
              SELECT 1
              FROM user_addresses
              WHERE user_id = ?
            )
            THEN 1
            ELSE ?
          END

          WHERE (
            SELECT COUNT(*)
            FROM user_addresses
            WHERE user_id = ?
          ) < ?

          AND ${SESSION_CHECK}

        `).bind(
          addressId,
          user.id,
          address.fullName,
          address.phone,
          address.houseFlat,
          address.area,
          address.landmark,
          address.city,
          address.state,
          address.pincode,
          user.id,
          address.isDefault ? 1 : 0,
          user.id,
          MAX_ADDRESSES,
          ...sessionBindings(user)
        ),

        // ENSURE ONLY ONE DEFAULT ADDRESS

        env.DB.prepare(`
          UPDATE user_addresses

          SET is_default = 0

          WHERE user_id = ?
          AND id != ?

          AND EXISTS (
            SELECT 1
            FROM user_addresses
            WHERE id = ?
            AND user_id = ?
            AND is_default = 1
          )

          AND ${SESSION_CHECK}

        `).bind(
          user.id,
          addressId,
          addressId,
          user.id,
          ...sessionBindings(user)
        )

      ]);

      if (results[0].meta.changes !== 1) {

        return json({

          error:
            "Address could not be saved. Maximum 10 addresses allowed."

        }, 409);

      }

      return json({

        success: true,

        addressId,

        message: "Address saved successfully."

      }, 201);

    }

    // ========================================
    // VALIDATE EXISTING ADDRESS ID
    // ========================================

    const addressId = String(
      body.addressId || ""
    ).trim();

    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
        .test(addressId)
    ) {
      return json({
        error: "Invalid address ID."
      }, 400);
    }

    const existingAddress = await env.DB.prepare(`
      SELECT id, is_default
      FROM user_addresses

      WHERE id = ?
      AND user_id = ?
      AND ${SESSION_CHECK}

      LIMIT 1

    `).bind(
      addressId,
      user.id,
      ...sessionBindings(user)
    ).first();

    if (!existingAddress) {
      return json({
        error: "Address not found."
      }, 404);
    }

    // ========================================
    // UPDATE SAVED ADDRESS
    // ========================================

    if (action === "update") {

      const validation = validateAddress(body);

      if (validation.error) {
        return json({
          error: validation.error
        }, 400);
      }

      const address = validation.address;

      const results = await env.DB.batch([

        env.DB.prepare(`
          UPDATE user_addresses

          SET full_name = ?,
              phone = ?,
              house_flat = ?,
              area = ?,
              landmark = ?,
              city = ?,
              state = ?,
              pincode = ?,

              is_default = CASE
                WHEN ? = 1 THEN 1
                ELSE is_default
              END

          WHERE id = ?
          AND user_id = ?
          AND ${SESSION_CHECK}

        `).bind(
          address.fullName,
          address.phone,
          address.houseFlat,
          address.area,
          address.landmark,
          address.city,
          address.state,
          address.pincode,
          address.isDefault ? 1 : 0,
          addressId,
          user.id,
          ...sessionBindings(user)
        ),

        env.DB.prepare(`
          UPDATE user_addresses

          SET is_default = 0

          WHERE user_id = ?
          AND id != ?

          AND EXISTS (
            SELECT 1
            FROM user_addresses
            WHERE id = ?
            AND user_id = ?
            AND is_default = 1
          )

          AND ${SESSION_CHECK}

        `).bind(
          user.id,
          addressId,
          addressId,
          user.id,
          ...sessionBindings(user)
        )

      ]);

      if (results[0].meta.changes !== 1) {
        return json({
          error: "Unable to update address."
        }, 409);
      }

      return json({

        success: true,

        message: "Address updated successfully."

      });

    }

    // ========================================
    // SET DEFAULT ADDRESS
    // ========================================

    if (action === "set_default") {

      const result = await env.DB.prepare(`
        UPDATE user_addresses

        SET is_default = CASE
          WHEN id = ? THEN 1
          ELSE 0
        END

        WHERE user_id = ?

        AND EXISTS (
          SELECT 1
          FROM user_addresses
          WHERE id = ?
          AND user_id = ?
        )

        AND ${SESSION_CHECK}

      `).bind(
        addressId,
        user.id,
        addressId,
        user.id,
        ...sessionBindings(user)
      ).run();

      if (result.meta.changes < 1) {
        return json({
          error: "Unable to set default address."
        }, 409);
      }

      return json({

        success: true,

        message: "Default address updated successfully."

      });

    }

    // ========================================
    // DELETE SAVED ADDRESS
    // ========================================

    if (action === "delete") {

      const results = await env.DB.batch([

        // DELETE SELECTED ADDRESS

        env.DB.prepare(`
          DELETE FROM user_addresses

          WHERE id = ?
          AND user_id = ?
          AND ${SESSION_CHECK}

        `).bind(
          addressId,
          user.id,
          ...sessionBindings(user)
        ),

        // ASSIGN NEW DEFAULT IF REQUIRED

        env.DB.prepare(`
          UPDATE user_addresses

          SET is_default = 1

          WHERE user_id = ?

          AND id = (
            SELECT id
            FROM user_addresses
            WHERE user_id = ?
            ORDER BY created_at DESC, id DESC
            LIMIT 1
          )

          AND NOT EXISTS (
            SELECT 1
            FROM user_addresses
            WHERE user_id = ?
            AND is_default = 1
          )

          AND ${SESSION_CHECK}

        `).bind(
          user.id,
          user.id,
          user.id,
          ...sessionBindings(user)
        )

      ]);

      if (results[0].meta.changes !== 1) {
        return json({
          error: "Unable to delete address."
        }, 409);
      }

      return json({

        success: true,

        message: "Address deleted successfully."

      });

    }

    // INVALID ACTION

    return json({

      error: "Invalid address action."

    }, 400);

  } catch {

    return json({

      success: false,

      error: "Unable to manage addresses. Please try again."

    }, 500);

  }

}
