// ============================================
// FREE360 PRIVATE TESTING SECURITY MIDDLEWARE
// File: functions/_middleware.js
// ============================================

export async function onRequest(context) {

  const { request, env, next } = context;

  const path = new URL(request.url)
    .pathname.replace(/\/+$/, "");

  // ==========================================
  // PROTECTED TESTING PAGES AND APIs
  // ==========================================

  const protectedPaths = [

    "/mobile-otp-test",
    "/mobile-otp-test.html",




    "/email-otp-test",
    "/email-otp-test.html",

    "/password-reset-test",
    "/password-reset-test.html",

    "/change-password-test",
    "/change-password-test.html",

    "/logout-all-test",
    "/logout-all-test.html",

    "/change-email-test",
    "/change-email-test.html",

    "/profile-test",
    "/profile-test.html",

    "/otp-test",
    "/otp-test.html",

    "/api/auth/hash-test"

  ];

  // ==========================================
  // PUBLIC STOREFRONT CACHE POLICY
  // ==========================================

  // These pages contain only public/static storefront markup.
  // Dashboard, login, APIs and account data are deliberately excluded.
  const publicCachePaths = new Set([
    "",
    "/",
    "/index.html",
    "/about",
    "/about.html",
    "/contact",
    "/contact.html",
    "/brands",
    "/brands.html",
    "/cart",
    "/cart.html",
    "/track-order",
    "/track-order.html",
    "/privacy-policy",
    "/privacy-policy.html",
    "/shipping-policy",
    "/shipping-policy.html",
    "/refund-policy",
    "/refund-policy.html",
    "/product-lavender",
    "/product-lavender.html",
    "/product-midnight",
    "/product-midnight.html",
    "/product-ocean",
    "/product-ocean.html"
  ]);

  const isPublicCacheable =
    publicCachePaths.has(path) ||
    path.startsWith("/brands/") ||
    path.startsWith("/product-");

  const PUBLIC_PAGE_CACHE =
    "public, max-age=60, stale-while-revalidate=86400";

  // ==========================================
  // ALLOW NORMAL WEBSITE REQUESTS
  // ==========================================

  if (!protectedPaths.includes(path)) {

    const response = await next();

    if (!isPublicCacheable) {

      return response;

    }

    const cachedResponse = new Response(
      response.body,
      response
    );

    cachedResponse.headers.set(
      "Cache-Control",
      PUBLIC_PAGE_CACHE
    );

    return cachedResponse;

  }

  // ==========================================
  // PRIVATE PAGE SECURITY HEADERS
  // ==========================================

  const securityHeaders = {

    "Cache-Control": "no-store",

    "X-Robots-Tag": "noindex, nofollow"

  };

  // ==========================================
  // CHECK PRIVATE PASSWORD CONFIGURATION
  // ==========================================

  const password = env.OTP_TEST_PASSWORD;

  if (
    typeof password !== "string" ||
    password.length === 0
  ) {

    return new Response(

      "Private testing is temporarily unavailable.",

      {
        status: 503,
        headers: securityHeaders
      }

    );

  }

  // ==========================================
  // UNAUTHORIZED RESPONSE
  // ==========================================

  function unauthorized() {

    return new Response(

      "Private FREE360 testing area. Authentication required.",

      {

        status: 401,

        headers: {

          ...securityHeaders,

          "WWW-Authenticate":
            'Basic realm="FREE360 Secure Testing", charset="UTF-8"'

        }

      }

    );

  }

  // ==========================================
  // READ AUTHORIZATION HEADER
  // ==========================================

  const authorization =
    request.headers.get("Authorization") || "";

  const match = authorization.match(
    /^Basic\s+([A-Za-z0-9+/]+={0,2})$/i
  );

  if (!match) {

    return unauthorized();

  }

  // ==========================================
  // DECODE LOGIN CREDENTIALS
  // ==========================================

  let suppliedCredentials;

  try {

    const decoded = atob(match[1]);

    const bytes = Uint8Array.from(

      decoded,

      character => character.charCodeAt(0)

    );

    suppliedCredentials = new TextDecoder(

      "utf-8",

      { fatal: true }

    ).decode(bytes);

  } catch {

    return unauthorized();

  }

  // ==========================================
  // SECURE CREDENTIAL COMPARISON
  // ==========================================

  try {

    const expectedCredentials =
      "free360:" + password;

    const encoder = new TextEncoder();

    const suppliedHash = new Uint8Array(

      await crypto.subtle.digest(

        "SHA-256",

        encoder.encode(suppliedCredentials)

      )

    );

    const expectedHash = new Uint8Array(

      await crypto.subtle.digest(

        "SHA-256",

        encoder.encode(expectedCredentials)

      )

    );

    let difference = 0;

    for (
      let index = 0;
      index < expectedHash.length;
      index++
    ) {

      difference |=
        suppliedHash[index] ^ expectedHash[index];

    }

    if (difference !== 0) {

      return unauthorized();

    }

  } catch {

    console.error(
      "FREE360_PRIVATE_AUTH_ERROR"
    );

    return new Response(

      "Private authentication is temporarily unavailable.",

      {

        status: 503,

        headers: securityHeaders

      }

    );

  }

  // ==========================================
  // AUTHORIZED PRIVATE TESTING REQUEST
  // ==========================================

  const response = await next();

  const securedResponse = new Response(

    response.body,

    response

  );

  securedResponse.headers.set(

    "Cache-Control",

    "no-store"

  );

  securedResponse.headers.set(

    "X-Robots-Tag",

    "noindex, nofollow"

  );

  return securedResponse;

}
