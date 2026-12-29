import {
  json,
  hashToken,
  readSessionCookie,
  isSameOrigin
} from "./auth/auth-utils.js";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_MESSAGES = 100;

function cleanMessage(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim();
}

function validConversationId(value) {
  return typeof value === "string" && /^[a-f0-9-]{20,100}$/i.test(value);
}

function validUserId(value) {
  return typeof value === "string" && /^[a-f0-9-]{20,100}$/i.test(value);
}

function validActivityId(value) {
  return typeof value === "string" && /^[a-f0-9-]{20,100}$/i.test(value);
}

function messageView(row) {
  if (!row) return null;

  return {
    id: row.id,
    sender: row.sender_type,
    body: row.body,
    createdAt: row.created_at,
    readAt: row.sender_type === "admin"
      ? row.customer_read_at
      : row.admin_read_at
  };
}

function authError() {
  return json({
    success: false,
    authenticated: false,
    error: "Please log in to use chat."
  }, 401);
}

async function getCustomer(request, env) {
  const sessionToken = readSessionCookie(request);
  if (!sessionToken) return null;

  const tokenHash = await hashToken(sessionToken);

  return env.DB.prepare(`
    SELECT
      users.id,
      users.full_name,
      users.email,
      users.phone
    FROM user_sessions
    INNER JOIN users
      ON users.id = user_sessions.user_id
    WHERE user_sessions.token_hash = ?
      AND user_sessions.revoked_at IS NULL
      AND datetime(user_sessions.expires_at) > datetime('now')
      AND users.account_status = 'active'
    LIMIT 1
  `).bind(tokenHash).first();
}

async function secretMatches(provided, expected) {
  if (
    typeof provided !== "string" ||
    typeof expected !== "string" ||
    !provided ||
    !expected
  ) {
    return false;
  }

  const encoder = new TextEncoder();
  const providedHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(provided))
  );
  const expectedHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(expected))
  );

  let difference = 0;
  for (let index = 0; index < expectedHash.length; index += 1) {
    difference |= providedHash[index] ^ expectedHash[index];
  }

  return difference === 0;
}

async function isAdminRequest(request, env) {
  const provided = request.headers.get("X-FREE360-CHAT-ADMIN") || "";
  return secretMatches(provided, env.CHAT_ADMIN_KEY);
}

function hasAdminHeader(request) {
  return Boolean(request.headers.get("X-FREE360-CHAT-ADMIN"));
}

async function getConversation(env, userId) {
  return env.DB.prepare(`
    SELECT id, user_id, created_at, updated_at, last_message_at
    FROM chat_conversations
    WHERE user_id = ?
    LIMIT 1
  `).bind(userId).first();
}

async function ensureConversation(env, userId) {
  const existing = await getConversation(env, userId);
  if (existing) return existing;

  const conversationId = crypto.randomUUID();

  await env.DB.prepare(`
    INSERT OR IGNORE INTO chat_conversations (id, user_id)
    VALUES (?, ?)
  `).bind(conversationId, userId).run();

  return getConversation(env, userId);
}

async function getMessages(env, conversationId) {
  const result = await env.DB.prepare(`
    SELECT
      id,
      sender_type,
      body,
      customer_read_at,
      admin_read_at,
      created_at
    FROM chat_messages
    WHERE conversation_id = ?
    ORDER BY datetime(created_at) ASC, rowid ASC
    LIMIT ?
  `).bind(conversationId, MAX_MESSAGES).all();

  return (result.results || []).map(messageView);
}

async function getCustomerChat(env, user) {
  const conversation = await getConversation(env, user.id);

  if (!conversation) {
    return {
      success: true,
      authenticated: true,
      conversation: null,
      messages: [],
      unreadCount: 0
    };
  }

  const messages = await getMessages(env, conversation.id);
  const unread = await env.DB.prepare(`
    SELECT COUNT(*) AS count
    FROM chat_messages
    WHERE conversation_id = ?
      AND sender_type = 'admin'
      AND customer_read_at IS NULL
  `).bind(conversation.id).first();

  return {
    success: true,
    authenticated: true,
    conversation: {
      id: conversation.id,
      updatedAt: conversation.updated_at,
      lastMessageAt: conversation.last_message_at
    },
    messages,
    unreadCount: Number(unread?.count || 0)
  };
}

async function markCustomerRead(env, user) {
  const conversation = await getConversation(env, user.id);
  if (!conversation) {
    return {
      success: true,
      unreadCount: 0
    };
  }

  await env.DB.prepare(`
    UPDATE chat_messages
    SET customer_read_at = CURRENT_TIMESTAMP
    WHERE conversation_id = ?
      AND sender_type = 'admin'
      AND customer_read_at IS NULL
  `).bind(conversation.id).run();

  return {
    success: true,
    unreadCount: 0
  };
}

async function saveCustomerMessage(env, user, value) {
  const body = cleanMessage(value);
  if (!body) {
    return json({ success: false, error: "Please type a message." }, 400);
  }

  if (body.length > MAX_MESSAGE_LENGTH) {
    return json({
      success: false,
      error: "Message is too long. Please keep it under 2000 characters."
    }, 400);
  }

  const conversation = await ensureConversation(env, user.id);
  if (!conversation) {
    return json({ success: false, error: "Chat could not be started." }, 500);
  }

  const messageId = crypto.randomUUID();

  await env.DB.prepare(`
    INSERT INTO chat_messages (
      id,
      conversation_id,
      sender_type,
      body,
      customer_read_at
    )
    VALUES (?, ?, 'customer', ?, CURRENT_TIMESTAMP)
  `).bind(messageId, conversation.id, body).run();

  await env.DB.prepare(`
    UPDATE chat_conversations
    SET updated_at = CURRENT_TIMESTAMP,
        last_message_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(conversation.id).run();

  const message = await env.DB.prepare(`
    SELECT id, sender_type, body, customer_read_at, admin_read_at, created_at
    FROM chat_messages
    WHERE id = ?
    LIMIT 1
  `).bind(messageId).first();

  return json({
    success: true,
    message: messageView(message),
    conversationId: conversation.id
  }, 201);
}

async function adminList(env) {
  const result = await env.DB.prepare(`
    SELECT
      c.id,
      c.updated_at,
      c.last_message_at,
      u.id AS user_id,
      u.full_name,
      u.email,
      u.phone,
      (
        SELECT MAX(l.created_at)
        FROM user_security_logs l
        WHERE l.user_id = u.id
          AND l.event_type IN (
            'login_success',
            'mobile_login_success',
            'mobile_otp_login_success'
          )
      ) AS last_seen_at,
      EXISTS (
        SELECT 1
        FROM user_sessions s
        WHERE s.user_id = u.id
          AND s.revoked_at IS NULL
          AND datetime(s.expires_at) > datetime('now')
      ) AS active_session,
      (
        SELECT m.body
        FROM chat_messages m
        WHERE m.conversation_id = c.id
        ORDER BY datetime(m.created_at) DESC, m.rowid DESC
        LIMIT 1
      ) AS last_message,
      (
        SELECT m.sender_type
        FROM chat_messages m
        WHERE m.conversation_id = c.id
        ORDER BY datetime(m.created_at) DESC, m.rowid DESC
        LIMIT 1
      ) AS last_sender,
      (
        SELECT COUNT(*)
        FROM chat_messages m
        WHERE m.conversation_id = c.id
          AND m.sender_type = 'customer'
          AND m.admin_read_at IS NULL
      ) AS unread_from_customer
    FROM users u
    LEFT JOIN chat_conversations c
      ON c.user_id = u.id
    WHERE u.account_status = 'active'
    ORDER BY datetime(COALESCE(
      c.last_message_at,
      (
        SELECT MAX(l.created_at)
        FROM user_security_logs l
        WHERE l.user_id = u.id
          AND l.event_type IN (
            'login_success',
            'mobile_login_success',
            'mobile_otp_login_success'
          )
      ),
      u.created_at
    )) DESC
    LIMIT 500
  `).all();

  let activities = [];
  try {
    const activityResult = await env.DB.prepare(`
      SELECT
        a.id,
        a.event_type,
        a.created_at,
        u.id AS user_id,
        u.full_name,
        u.email,
        u.phone
      FROM admin_activity_events a
      INNER JOIN users u
        ON u.id = a.user_id
      WHERE a.admin_read_at IS NULL
        AND u.account_status = 'active'
      ORDER BY datetime(a.created_at) DESC
      LIMIT 100
    `).all();

    activities = activityResult.results || [];
  } catch (error) {
    console.error("FREE360_ADMIN_ACTIVITY_LIST_ERROR", {
      errorType: error?.name || "UnknownError"
    });
  }

  return json({
    success: true,
    conversations: (result.results || []).map(row => ({
      id: row.id || "",
      userId: row.user_id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      lastMessage: row.last_message || "",
      lastSender: row.last_sender || "",
      unreadCount: Number(row.unread_from_customer || 0),
      updatedAt: row.updated_at,
      lastMessageAt: row.last_message_at,
      lastSeenAt: row.last_seen_at || "",
      activeSession: Number(row.active_session || 0) === 1
    })),
    activities: activities.map(row => ({
      id: row.id,
      eventType: row.event_type,
      createdAt: row.created_at,
      userId: row.user_id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone
    }))
  });
}

async function adminMessages(env, conversationId) {
  if (!validConversationId(conversationId)) {
    return json({ success: false, error: "Conversation not found." }, 404);
  }

  const conversation = await env.DB.prepare(`
    SELECT
      c.id,
      u.full_name,
      u.email,
      u.phone
    FROM chat_conversations c
    INNER JOIN users u
      ON u.id = c.user_id
    WHERE c.id = ?
    LIMIT 1
  `).bind(conversationId).first();

  if (!conversation) {
    return json({ success: false, error: "Conversation not found." }, 404);
  }

  return json({
    success: true,
    conversation: {
      id: conversation.id,
      fullName: conversation.full_name,
      email: conversation.email,
      phone: conversation.phone
    },
    messages: await getMessages(env, conversation.id)
  });
}

async function adminOpen(env, userId) {
  if (!validUserId(userId)) {
    return json({ success: false, error: "Customer not found." }, 404);
  }

  const user = await env.DB.prepare(`
    SELECT id
    FROM users
    WHERE id = ?
      AND account_status = 'active'
    LIMIT 1
  `).bind(userId).first();

  if (!user) {
    return json({ success: false, error: "Customer not found." }, 404);
  }

  const conversation = await ensureConversation(env, user.id);
  if (!conversation) {
    return json({ success: false, error: "Chat could not be started." }, 500);
  }

  return json({
    success: true,
    conversationId: conversation.id
  });
}

async function adminRead(env, conversationId) {
  if (!validConversationId(conversationId)) {
    return json({ success: false, error: "Conversation not found." }, 404);
  }

  await env.DB.prepare(`
    UPDATE chat_messages
    SET admin_read_at = CURRENT_TIMESTAMP
    WHERE conversation_id = ?
      AND sender_type = 'customer'
      AND admin_read_at IS NULL
  `).bind(conversationId).run();

  return json({ success: true });
}

async function adminSend(env, conversationId, value) {
  const body = cleanMessage(value);

  if (!validConversationId(conversationId)) {
    return json({ success: false, error: "Conversation not found." }, 404);
  }

  if (!body) {
    return json({ success: false, error: "Please type a message." }, 400);
  }

  if (body.length > MAX_MESSAGE_LENGTH) {
    return json({
      success: false,
      error: "Message is too long. Please keep it under 2000 characters."
    }, 400);
  }

  const conversation = await env.DB.prepare(`
    SELECT id
    FROM chat_conversations
    WHERE id = ?
    LIMIT 1
  `).bind(conversationId).first();

  if (!conversation) {
    return json({ success: false, error: "Conversation not found." }, 404);
  }

  const messageId = crypto.randomUUID();

  await env.DB.prepare(`
    INSERT INTO chat_messages (
      id,
      conversation_id,
      sender_type,
      body,
      admin_read_at
    )
    VALUES (?, ?, 'admin', ?, CURRENT_TIMESTAMP)
  `).bind(messageId, conversationId, body).run();

  await env.DB.prepare(`
    UPDATE chat_conversations
    SET updated_at = CURRENT_TIMESTAMP,
        last_message_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(conversationId).run();

  const message = await env.DB.prepare(`
    SELECT id, sender_type, body, customer_read_at, admin_read_at, created_at
    FROM chat_messages
    WHERE id = ?
    LIMIT 1
  `).bind(messageId).first();

  return json({
    success: true,
    message: messageView(message),
    conversationId
  }, 201);
}


async function adminReadActivity(env, activityId) {
  if (!validActivityId(activityId)) {
    return json({ success: false, error: "Activity not found." }, 404);
  }

  await env.DB.prepare(`
    UPDATE admin_activity_events
    SET admin_read_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND admin_read_at IS NULL
  `).bind(activityId).run();

  return json({ success: true });
}

async function adminReadAllActivities(env) {
  await env.DB.prepare(`
    UPDATE admin_activity_events
    SET admin_read_at = CURRENT_TIMESTAMP
    WHERE admin_read_at IS NULL
  `).run();

  return json({ success: true });
}

async function readRequestBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

export async function onRequestGet({ request, env }) {
  try {
    if (!env.DB) {
      return json({ success: false, error: "Chat database is unavailable." }, 503);
    }

    if (hasAdminHeader(request)) {
      if (!(await isAdminRequest(request, env))) {
        return json({ success: false, error: "Admin access denied." }, 401);
      }

      const conversationId = new URL(request.url).searchParams.get("conversationId");
      return conversationId
        ? adminMessages(env, conversationId)
        : adminList(env);
    }

    const user = await getCustomer(request, env);
    if (!user) return authError();

    return json(await getCustomerChat(env, user));
  } catch (error) {
    console.error("FREE360_CHAT_GET_ERROR", error);
    return json({ success: false, error: "Unable to load chat right now." }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) {
      return json({ success: false, error: "Chat database is unavailable." }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({ success: false, error: "Invalid request origin." }, 403);
    }

    const body = await readRequestBody(request);

    if (hasAdminHeader(request)) {
      if (!(await isAdminRequest(request, env))) {
        return json({ success: false, error: "Admin access denied." }, 401);
      }

      if (body.action === "open") {
        return adminOpen(env, body.userId);
      }

      if (body.action === "read") {
        return adminRead(env, body.conversationId);
      }

      if (body.action === "readActivity") {
        return adminReadActivity(env, body.activityId);
      }

      if (body.action === "readAllActivities") {
        return adminReadAllActivities(env);
      }

      return adminSend(env, body.conversationId, body.body);
    }

    const user = await getCustomer(request, env);
    if (!user) return authError();

    if (body.action === "read") {
      return json(await markCustomerRead(env, user));
    }

    return saveCustomerMessage(env, user, body.body);
  } catch (error) {
    console.error("FREE360_CHAT_POST_ERROR", error);
    return json({ success: false, error: "Unable to save chat message." }, 500);
  }
}