import {
  json,
  hashPassword,
  verifyPassword,
  hashToken,
  safeCompare
} from "./auth-utils.js";

export async function onRequestGet({
  request,
  env
}) {
  // PRIVATE TEST PROTECTION

  if (!env.OTP_TEST_PASSWORD) {
    return json({
      error: "Not found"
    }, 404);
  }

  const authorization =
    request.headers.get("Authorization") || "";

  const expected = "Basic " + btoa(
    "free360:" + env.OTP_TEST_PASSWORD
  );

  const authorized = safeCompare(
    await hashToken(authorization),
    await hashToken(expected)
  );

  if (!authorized) {
    return json({
      error: "Authentication required"
    }, 401, {
      "WWW-Authenticate":
        'Basic realm="FREE360 Private Test"'
    });
  }

  let stage = "initialization";

  try {
    const testPassword =
      "FREE360-Diagnostic-Only-2026!";

    // TEST 1: PASSWORD HASHING

    stage = "password_hashing";

    const passwordHash =
      await hashPassword(testPassword);

    // TEST 2: CORRECT PASSWORD

    stage = "correct_password_verification";

    const correctPassword =
      await verifyPassword(
        testPassword,
        passwordHash
      );

    // TEST 3: INCORRECT PASSWORD

    stage = "incorrect_password_verification";

    const incorrectPassword =
      await verifyPassword(
        "Incorrect-Test-Password",
        passwordHash
      );

    const passed =
      passwordHash.startsWith("scrypt$") &&
      correctPassword === true &&
      incorrectPassword === false;

    return json({
      success: passed,
      test: "FREE360 Password Hashing",
      algorithm: "scrypt",
      passwordHashing: "PASS",
      correctPasswordVerification:
        correctPassword ? "PASS" : "FAIL",
      incorrectPasswordRejection:
        !incorrectPassword ? "PASS" : "FAIL",
      databaseModified: false,
      otpRequired: false,
      message: passed
        ? "ALL PASSWORD TESTS PASSED"
        : "PASSWORD TEST FAILED"
    }, passed ? 200 : 500);

  } catch (error) {
    return json({
      success: false,
      test: "FREE360 Password Hashing",
      failedStage: stage,
      errorType: error?.name || "UnknownError",
      message: "PASSWORD RUNTIME TEST FAILED"
    }, 500);
  }
}
