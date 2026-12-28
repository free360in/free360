// ============================================
// FREE360 PRIVATE DIAGNOSTIC SECURITY MIDDLEWARE
// File: functions/_middleware.js
// ============================================

export async function onRequest(context) {

  const { request, env, next } = context;

  const path = new URL(request.url)
    .pathname.replace(/\/+$/, "");

  // ==========================================
  // PROTECTED DIAGNOSTIC ENDPOINTS
  // ==========================================

  const protectedPaths = [

    "/api/auth/hash-test"

  ];

  // ==========================================
  // ALLOW NORMAL WEBSITE REQUESTS
  // ==========================================

  if (!protectedPaths.includes(path)) {

    return next();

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
  // AUTHORIZED PRIVATE DIAGNOSTIC REQUEST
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
