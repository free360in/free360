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

    "/otp-test",
    "/otp-test.html",

    "/api/auth/hash-test"
  ];

  // Allow normal website pages

  if (!protectedPaths.includes(path)) {
    return next();
  }

  // Check private testing configuration

  const password = env.OTP_TEST_PASSWORD;

  if (
    typeof password !== "string" ||
    !password
  ) {
    return new Response(
      "Private testing unavailable.",
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  // Validate private testing credentials

  const expected =
    "Basic " + btoa("free360:" + password);

  const received =
    request.headers.get("Authorization") || "";

  const encoder = new TextEncoder();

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

  // Request username and password

  if (difference !== 0) {
    return new Response(
      "Authentication required.",
      {
        status: 401,
        headers: {
          "WWW-Authenticate":
            'Basic realm="FREE360 Private Testing"',

          "Cache-Control": "no-store",

          "X-Robots-Tag": "noindex, nofollow"
        }
      }
    );
  }

  // Allow authenticated testing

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
