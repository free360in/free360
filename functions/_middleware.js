export async function onRequest(context) {
  const { request, env, next } = context;

  const path = new URL(request.url).pathname;

  const protectedPaths = [
    "/mobile-otp-test",
    "/mobile-otp-test.html",
    "/api/auth/verify-mobile-otp",
    "/mobile-otp.js"
  ];

  if (!protectedPaths.includes(path.replace(/\/+$/, ""))) {
    return next();
  }

  const password = env.OTP_TEST_PASSWORD;

  if (!password) {
    return new Response("Testing unavailable.", {
      status: 503
    });
  }

  const expected = "Basic " + btoa("free360:" + password);

  const received =
    request.headers.get("Authorization") || "";

  const encoder = new TextEncoder();

  const a = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256", encoder.encode(received)
    )
  );

  const b = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256", encoder.encode(expected)
    )
  );

  let difference = 0;

  for (let i = 0; i < a.length; i++) {
    difference |= a[i] ^ b[i];
  }

  if (difference !== 0) {
    return new Response("Authentication required.", {
      status: 401,
      headers: {
        "WWW-Authenticate":
          'Basic realm="FREE360 Private Testing"',
        "Cache-Control": "no-store"
      }
    });
  }

  const response = await next();

  const secured = new Response(
    response.body, response
  );

  secured.headers.set(
    "Cache-Control", "no-store"
  );

  return secured;
}
