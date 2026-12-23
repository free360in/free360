// ============================================
// FREE360 - PRIVATE TESTING PROTECTION
// ============================================

export async function onRequest(context) {

  const { request, env, next } = context;

  const path = new URL(request.url)
    .pathname
    .replace(/\/+$/, "");

  const protectedPaths = [

    // MOBILE AUTHENTICATION TESTING

    "/mobile-otp-test",
    "/mobile-otp-test.html",
    "/mobile-otp.js",
    "/api/auth/verify-mobile-otp",

    // EMAIL AUTHENTICATION TESTING

    "/email-otp-test",
    "/email-otp-test.html",

    // PASSWORD RECOVERY TESTING

    "/password-reset-test",
    "/password-reset-test.html",

    // CHANGE PASSWORD TESTING

    "/change-password-test",
    "/change-password-test.html",

    // LOGOUT ALL DEVICES TESTING

    "/logout-all-test",
    "/logout-all-test.html",

    // CHANGE EMAIL ADDRESS TESTING

    "/change-email-test",
    "/change-email-test.html",

    // GENERAL OTP TESTING

    "/otp-test",
    "/otp-test.html",

    // SECURITY DIAGNOSTICS

    "/api/auth/hash-test"

  ];

  if (!protectedPaths.includes(path)) {
    return next();
  }

  const securityHeaders = {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow"
  };

  const password = env.OTP_TEST_PASSWORD;

  if (
    typeof password !== "string" ||
    !password
  ) {
    return new Response(
      "Private testing unavailable.",
      {
        status: 503,
        headers: securityHeaders
      }
    );
  }

  function unauthorized() {
    return new Response(
      "Authentication required.",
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

  const authorization =
    request.headers.get("Authorization") || "";

  const match = authorization.match(
    /^Basic\s+([A-Za-z0-9+/]+={0,2})$/i
  );

  if (!match) {
    return unauthorized();
  }

  let credentials;

  try {

    const decoded = atob(match[1]);

    const bytes = Uint8Array.from(
      decoded,
      character => character.charCodeAt(0)
    );

    credentials = new TextDecoder(
      "utf-8",
      { fatal: true }
    ).decode(bytes);

  } catch {
    return unauthorized();
  }

  try {

    const encoder = new TextEncoder();

    const expected = "free360:" + password;

    const receivedHash = new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(credentials)
      )
    );

    const expectedHash = new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(expected)
      )
    );

    let difference = 0;

    for (let i = 0; i < expectedHash.length; i++) {
      difference |=
        receivedHash[i] ^ expectedHash[i];
    }

    if (difference !== 0) {
      return unauthorized();
    }

  } catch {

    console.error(
      "FREE360_PRIVATE_AUTH_ERROR"
    );

    return new Response(
      "Private testing unavailable.",
      {
        status: 503,
        headers: securityHeaders
      }
    );

  }

  const response = await next();

  const secured = new Response(
    response.body,
    response
  );

  secured.headers.set(
    "Cache-Control",
    "no-store"
  );

  secured.headers.set(
    "X-Robots-Tag",
    "noindex, nofollow"
  );

  return secured;
}

// ============================================
// END OF FREE360 PRIVATE TESTING PROTECTION
// ============================================
