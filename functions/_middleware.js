// ============================================
// FREE360 - PRIVATE TESTING PROTECTION
// ============================================

export async function onRequest(context) {
  const { request, env, next } = context;

  const path = new URL(request.url)
    .pathname
    .replace(/\/+$/, "");

  const protectedPaths = [
    "/mobile-otp-test",
    "/mobile-otp-test.html",
    "/mobile-otp.js",
    "/api/auth/verify-mobile-otp",

    "/email-otp-test",
    "/email-otp-test.html",

    "/password-reset-test",
    "/password-reset-test.html",

    "/otp-test",
    "/otp-test.html",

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

  try {
    const encoder = new TextEncoder();

    // UTF-8 SAFE BASIC AUTH ENCODING

    const credentialBytes = encoder.encode(
      "free360:" + password
    );

    const binaryCredentials = Array.from(
      credentialBytes,
      byte => String.fromCharCode(byte)
    ).join("");

    const expected =
      "Basic " + btoa(binaryCredentials);

    const received =
      request.headers.get("Authorization") || "";

    // CONSTANT-TIME HASH COMPARISON

    const a = new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(received)
      )
    );

    const b = new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(expected)
      )
    );

    let difference = 0;

    for (let i = 0; i < a.length; i++) {
      difference |= a[i] ^ b[i];
    }

    if (difference !== 0) {
      return new Response(
        "Authentication required.",
        {
          status: 401,
          headers: {
            ...securityHeaders,
            "WWW-Authenticate":
              'Basic realm="FREE360 Private Testing", charset="UTF-8"'
          }
        }
      );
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

  // ALLOW AUTHENTICATED REQUEST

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
