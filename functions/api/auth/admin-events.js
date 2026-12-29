"use strict";

import { generateId } from "./auth-utils.js";

export async function recordAdminActivity(env, userId, eventType) {
  if (
    !env?.DB ||
    typeof userId !== "string" ||
    !["registration", "login"].includes(eventType)
  ) {
    return;
  }

  try {
    const id = generateId();

    if (eventType === "registration") {
      await env.DB.prepare(
        "INSERT INTO admin_activity_events (id, user_id, event_type) " +
        "VALUES (?, ?, 'registration')"
      ).bind(id, userId).run();
      return;
    }

    await env.DB.prepare(
      "INSERT INTO admin_activity_events (id, user_id, event_type) " +
      "SELECT ?, ?, 'login' " +
      "WHERE NOT EXISTS (" +
      "  SELECT 1 FROM admin_activity_events " +
      "  WHERE user_id = ? AND event_type = 'login' " +
      "  AND datetime(created_at) > datetime('now', '-24 hours')" +
      ")"
    ).bind(id, userId, userId).run();
  } catch (error) {
    console.error("FREE360_ADMIN_ACTIVITY_FAILED", {
      eventType,
      errorType: error?.name || "UnknownError"
    });
  }
}