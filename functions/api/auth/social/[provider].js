// FREE360 SOCIAL LOGIN CALLBACK

import {
  callbackUrl,
  clearOAuthCookie,
  createOAuthCookie,
  createOrLinkUser,
  createSocialSession,
  getOAuthConfig,
  profileFromProvider,
  pkceChallenge,
  readOAuthCookie,
  redirect,
  redirectError
} from "../social-utils.js";
import { generateToken, json } from "../auth-utils.js";

const PROVIDERS = new Set(["google", "facebook", "instagram"]);

function providerFromContext(context) {
  return String(context.params?.provider || "").toLowerCase();
}

function loginDestination(request, next) {
  return next === "checkout" ? "/cart.html?checkout=1" : "/dashboard.html";
}

async function exchangeCode(config, provider, code, verifier) {
  if (provider === "instagram") {
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "authorization_code",
      redirect_uri: config.redirectUri,
      code
    });
    const response = await fetch(config.token, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body
    });
    if (!response.ok) throw new Error("Instagram token exchange failed");
    return response.json();
  }

  const body = new URLSearchParams({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code"
  });
  if (provider === "google") body.set("code_verifier", verifier);

  const response = await fetch(config.token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body
  });
  if (!response.ok) throw new Error(`${provider} token exchange failed`);
  return response.json();
}

async function providerProfile(config, provider, tokens) {
  const accessToken = String(tokens?.access_token || "");
  if (!accessToken) throw new Error("Provider access token missing");

  const userinfoUrl = new URL(config.userinfo);
  if (provider === "instagram") userinfoUrl.searchParams.set("access_token", accessToken);
  const response = await fetch(userinfoUrl, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" }
  });
  if (!response.ok) throw new Error(`${provider} profile request failed`);
  return response.json();
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const provider = providerFromContext(context);
  if (!PROVIDERS.has(provider)) return json({ error: "Unsupported social login provider." }, 404);

  const url = new URL(request.url);
  const stored = readOAuthCookie(request);

  if (url.searchParams.has("error")) return redirectError(request, "cancelled");

  if (!url.searchParams.has("code")) {
    const config = getOAuthConfig(env, provider, callbackUrl(request, env, provider));
    if (!config) return redirectError(request, `${provider}_not_configured`, false);

    const state = generateToken();
    const verifier = generateToken();
    const authorize = new URL(config.authorize);
    authorize.searchParams.set("client_id", config.clientId);
    authorize.searchParams.set("redirect_uri", config.redirectUri);
    authorize.searchParams.set("response_type", "code");
    authorize.searchParams.set("scope", config.scope);
    authorize.searchParams.set("state", state);
    if (provider === "google") {
      authorize.searchParams.set("code_challenge", await pkceChallenge(verifier));
      authorize.searchParams.set("code_challenge_method", "S256");
      authorize.searchParams.set("access_type", "online");
      authorize.searchParams.set("include_granted_scopes", "true");
    }

    const next = url.searchParams.get("next") === "checkout";
    return new Response(null, {
      status: 302,
      headers: [
        ["Location", authorize.toString()],
        ["Cache-Control", "no-store"],
        ["Set-Cookie", createOAuthCookie(state, verifier, next)]
      ]
    });
  }

  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  if (!stored || !code || !returnedState || returnedState !== stored.state) {
    return redirectError(request, "invalid_state");
  }

  try {
    if (!env.DB) return redirectError(request, "service_unavailable");
    const config = getOAuthConfig(env, provider, callbackUrl(request, env, provider));
    if (!config) return redirectError(request, `${provider}_not_configured`);

    const tokens = await exchangeCode(config, provider, code, stored.verifier);
    const profile = profileFromProvider(provider, await providerProfile(config, provider, tokens));
    const { user, created } = await createOrLinkUser(env, provider, profile);
    const session = await createSocialSession(env, provider, user, created);
    return redirect(request, loginDestination(request, stored.next), [
      clearOAuthCookie(),
      session.cookie
    ]);
  } catch (error) {
    console.error("FREE360_SOCIAL_LOGIN_FAILED", {
      provider,
      errorType: error?.name || "UnknownError"
    });
    return redirectError(request, "provider_failed");
  }
}

export function onRequestPost({ request }) {
  return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
}
