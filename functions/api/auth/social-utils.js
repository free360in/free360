// FREE360 SOCIAL LOGIN HELPERS
// Provider credentials must be configured as Cloudflare Pages secrets.

import {
  createSessionCookie,
  generateId,
  generateToken,
  getSessionExpiry,
  hashToken,
  json
} from "./auth-utils.js";
import { recordAdminActivity } from "./admin-events.js";

const OAUTH_COOKIE = "__Host-free360_oauth";
const OAUTH_COOKIE_MAX_AGE = 600;

function cookieAttributes(maxAge) {
  return [
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${maxAge}`
  ].join("; ");
}

export function createOAuthCookie(state, verifier, next) {
  return [
    `${OAUTH_COOKIE}=${state}.${verifier}.${next ? "checkout" : "dashboard"}`,
    cookieAttributes(OAUTH_COOKIE_MAX_AGE)
  ].join("; ");
}

export function clearOAuthCookie() {
  return `${OAUTH_COOKIE}=; ${cookieAttributes(0)}`;
}

export function readOAuthCookie(request) {
  const header = request.headers.get("Cookie") || "";
  const prefix = `${OAUTH_COOKIE}=`;
  const value = header
    .split(";")
    .map(part => part.trim())
    .find(part => part.startsWith(prefix))
    ?.slice(prefix.length) || "";

  const match = value.match(/^([a-f0-9]{64})\.([a-f0-9]{64})\.(checkout|dashboard)$/);
  if (!match) return null;

  return {
    state: match[1],
    verifier: match[2],
    next: match[3]
  };
}

export function redirect(request, path, cookies = []) {
  const url = new URL(path, new URL(request.url).origin);
  const headers = [
    ["Location", url.toString()],
    ["Cache-Control", "no-store"]
  ];

  for (const cookie of cookies) headers.push(["Set-Cookie", cookie]);
  return new Response(null, { status: 302, headers });
}

export function redirectError(request, code, cookie = true) {
  const login = new URL("/login.html", new URL(request.url).origin);
  login.searchParams.set("social_error", code);
  return redirect(request, login.pathname + login.search, cookie ? [clearOAuthCookie()] : []);
}

function publicOrigin(request, env) {
  const configured = String(env.OAUTH_PUBLIC_ORIGIN || "").trim().replace(/\/+$/, "");
  if (configured && /^https:\/\/[^/]+$/i.test(configured)) return configured;
  return new URL(request.url).origin;
}

export function callbackUrl(request, env, provider) {
  return `${publicOrigin(request, env)}/api/auth/social/${provider}`;
}

export async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  let binary = "";
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function oauthConfig(env, provider, redirectUri) {
  if (provider === "google") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
    return {
      authorize: "https://accounts.google.com/o/oauth2/v2/auth",
      token: "https://oauth2.googleapis.com/token",
      userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      scope: "openid email profile",
      redirectUri
    };
  }

  if (provider === "facebook") {
    if (!env.FACEBOOK_APP_ID || !env.FACEBOOK_APP_SECRET) return null;
    const version = String(env.FACEBOOK_GRAPH_VERSION || "v27.0").replace(/[^a-z0-9.]/gi, "");
    return {
      authorize: `https://www.facebook.com/${version}/dialog/oauth`,
      token: `https://graph.facebook.com/${version}/oauth/access_token`,
      userinfo: `https://graph.facebook.com/${version}/me?fields=id,name,email`,
      clientId: env.FACEBOOK_APP_ID,
      clientSecret: env.FACEBOOK_APP_SECRET,
      scope: "email,public_profile",
      redirectUri
    };
  }

  if (provider === "instagram") {
    if (!env.INSTAGRAM_CLIENT_ID || !env.INSTAGRAM_CLIENT_SECRET) return null;
    return {
      authorize: env.INSTAGRAM_AUTHORIZE_URL || "https://www.instagram.com/oauth/authorize",
      token: env.INSTAGRAM_TOKEN_URL || "https://api.instagram.com/oauth/access_token",
      userinfo: env.INSTAGRAM_USERINFO_URL || "https://graph.instagram.com/me?fields=id,user_id,username,name",
      clientId: env.INSTAGRAM_CLIENT_ID,
      clientSecret: env.INSTAGRAM_CLIENT_SECRET,
      scope: env.INSTAGRAM_SCOPE || "instagram_business_basic",
      redirectUri
    };
  }

  return undefined;
}

export function getOAuthConfig(env, provider, redirectUri) {
  return oauthConfig(env, provider, redirectUri);
}

function textValue(value, fallback = "") {
  return String(value ?? fallback).trim().replace(/[\x00-\x1F\x7F]/g, " ");
}

function normalizeEmail(value) {
  const email = textValue(value).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function normalizeName(value, fallback) {
  const name = textValue(value, fallback).replace(/\s+/g, " ").slice(0, 100).trim();
  return name.length >= 2 ? name : "FREE360 Customer";
}

export function profileFromProvider(provider, profile) {
  const source = profile && typeof profile === "object" ? profile : {};
  const providerUserId = textValue(source.sub || source.id || source.user_id);
  if (!providerUserId || providerUserId.length > 200) throw new Error("Provider identity missing");

  const username = textValue(source.username);
  const name = normalizeName(source.name || source.given_name || username, `${provider} customer`);
  const email = normalizeEmail(source.email);
  const emailVerified = provider === "google"
    ? source.email_verified === true && Boolean(email)
    : Boolean(email);

  return { providerUserId, name, email, emailVerified };
}

async function findLinkedUser(env, provider, providerUserId) {
  return env.DB.prepare(`
    SELECT users.id, users.full_name, users.email, users.phone,
           users.email_verified, users.phone_verified, users.account_status
    FROM user_auth_providers
    INNER JOIN users ON users.id = user_auth_providers.user_id
    WHERE user_auth_providers.provider = ?
      AND user_auth_providers.provider_user_id = ?
    LIMIT 1
  `).bind(provider, providerUserId).first();
}

async function findUserByEmail(env, email) {
  if (!email) return null;
  return env.DB.prepare(`
    SELECT id, full_name, email, phone, email_verified, phone_verified, account_status
    FROM users
    WHERE email = ?
    LIMIT 1
  `).bind(email).first();
}

async function createOrLinkUser(env, provider, profile) {
  let user = await findLinkedUser(env, provider, profile.providerUserId);
  if (user) return { user, created: false };

  user = await findUserByEmail(env, profile.email);
  let created = false;

  if (!user) {
    const userId = generateId();
    try {
      await env.DB.prepare(`
        INSERT INTO users (
          id, full_name, email, password_hash, email_verified, phone_verified, account_status
        ) VALUES (?, ?, ?, NULL, ?, 0, 'active')
      `).bind(
        userId,
        profile.name,
        profile.email,
        profile.emailVerified ? 1 : 0
      ).run();
      user = await env.DB.prepare(`
        SELECT id, full_name, email, phone, email_verified, phone_verified, account_status
        FROM users WHERE id = ? LIMIT 1
      `).bind(userId).first();
      created = Boolean(user);
    } catch {
      user = await findUserByEmail(env, profile.email);
    }
  }

  if (!user || user.account_status !== "active") throw new Error("Account could not be created");

  await env.DB.prepare(`
    INSERT OR IGNORE INTO user_auth_providers (id, user_id, provider, provider_user_id)
    VALUES (?, ?, ?, ?)
  `).bind(generateId(), user.id, provider, profile.providerUserId).run();

  await env.DB.prepare(`
    INSERT OR IGNORE INTO user_notification_preferences (
      user_id, email_enabled, sms_enabled, whatsapp_enabled
    ) VALUES (?, 0, 0, 0)
  `).bind(user.id).run();

  const linked = await findLinkedUser(env, provider, profile.providerUserId);
  if (!linked) throw new Error("Social account could not be linked");
  return { user: linked, created };
}

export async function createSocialSession(env, provider, user, created) {
  const sessionToken = generateToken();
  const sessionId = generateId();
  const sessionHash = await hashToken(sessionToken);
  const eventType = `${provider}_login_success`;

  const results = await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO user_sessions (id, user_id, token_hash, expires_at)
      VALUES (?, ?, ?, ?)
    `).bind(sessionId, user.id, sessionHash, getSessionExpiry()),
    env.DB.prepare(`
      INSERT INTO user_security_logs (id, user_id, event_type)
      VALUES (?, ?, ?)
    `).bind(generateId(), user.id, eventType),
    ...(created ? [env.DB.prepare(`
      INSERT OR IGNORE INTO user_security_logs (id, user_id, event_type)
      VALUES (?, ?, 'account_created')
    `).bind(generateId(), user.id)] : [])
  ]);

  if (results[0]?.meta?.changes !== 1) throw new Error("Session could not be created");
  await recordAdminActivity(env, user.id, "login");
  return { token: sessionToken, cookie: createSessionCookie(sessionToken) };
}

export { createOrLinkUser, json };
