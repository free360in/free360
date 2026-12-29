"use strict";

// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// MOBILE OTP - SIGNUP + LOGIN + CHANGE MOBILE
// ============================================

(function () {

  const WIDGET_ID = "366c766c7153393035393232";

  const WIDGET_TOKEN = "602605TJopmOHKXZ6b2a7cfeP1";

  const SCRIPT_URLS = [
    "https://verify.msg91.com/otp-provider.js",
    "https://verify.phone91.com/otp-provider.js"
  ];

  let widgetLoading = false;

  // ==========================================
  // LOAD MSG91 SDK
  // ==========================================

  function loadSDK() {

    if (typeof window.initSendOTP === "function") {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {

      let index = 0;

      function attempt() {

        if (index >= SCRIPT_URLS.length) {
          reject(
            new Error("Unable to load OTP service.")
          );
          return;
        }

        const script = document.createElement("script");

        script.src = SCRIPT_URLS[index];
        script.async = true;

        script.onload = function () {

          if (typeof window.initSendOTP === "function") {
            resolve();
          } else {
            script.remove();
            index++;
            attempt();
          }

        };

        script.onerror = function () {

          script.remove();
          index++;
          attempt();

        };

        document.head.appendChild(script);

      }

      attempt();

    });

  }

  // ==========================================
  // OPEN MOBILE OTP WIDGET
  // ==========================================

  window.openMobileOTP = async function (
    onVerified,
    onError,
    purpose = "signup",
    expectedPhone = ""
  ) {

    if (widgetLoading) return;

    function fail(message) {

      widgetLoading = false;

      if (typeof onError === "function") {
        onError(message);
      } else {
        alert(message);
      }

    }

    // VALIDATE PURPOSE

    if (!["signup", "login", "change_phone", "forgot_password"].includes(purpose)) {
      fail("Invalid verification purpose.");
      return;
    }

    if (
      ["login", "change_phone", "forgot_password"].includes(purpose) &&
      !/^[6-9]\d{9}$/.test(expectedPhone)
    ) {
      fail("Enter a valid mobile number.");
      return;
    }

    // VALIDATE WIDGET ID

    if (!WIDGET_ID.trim()) {
      fail("MSG91 Widget ID is missing.");
      return;
    }

    // VALIDATE WIDGET TOKEN

    if (
      !WIDGET_TOKEN.trim() ||
      WIDGET_TOKEN === "YOUR_WIDGET_TOKEN" ||
      WIDGET_TOKEN === "PASTE_CLIENT_WIDGET_TOKEN_HERE"
    ) {
      fail("MSG91 client-side widget token is missing.");
      return;
    }

    widgetLoading = true;

    const configuration = {

      widgetId: WIDGET_ID.trim(),

      tokenAuth: WIDGET_TOKEN.trim(),

      ...(expectedPhone
        ? { identifier: "91" + expectedPhone }
        : {}),

      exposeMethods: false,

      // ======================================
      // OTP SUCCESS
      // ======================================

      success: async function (data) {

        try {

          const accessToken = data?.message;

          if (
            typeof accessToken !== "string" ||
            !accessToken.trim()
          ) {
            throw new Error(
              "Invalid OTP verification response."
            );
          }

          // VERIFY WITH FREE360 BACKEND

          const response = await fetch(
            "/api/auth/verify-mobile-otp",
            {

              method: "POST",

              credentials: "same-origin",

              cache: "no-store",

              headers: {
                "Content-Type": "application/json"
              },

              body: JSON.stringify({
                accessToken,
                purpose,
                ...(
                  purpose === "change_phone" ||
                  purpose === "forgot_password"
                    ? { newPhone: expectedPhone }
                    : {}
                )
              })

            }
          );

          let result;

          try {

            result = await response.json();

          } catch {

            throw new Error(
              "Invalid backend response. Please check deployment."
            );

          }

          // VALIDATE BACKEND RESPONSE

          if (
            !response.ok ||
            result?.success !== true ||
            result?.verified !== true ||
            result?.purpose !== purpose ||
            !/^[6-9]\d{9}$/.test(result?.phone || "") ||
            !/^[a-f0-9]{64}$/.test(
              result?.verificationToken || ""
            )
          ) {
            throw new Error(
              result?.error ||
              "Mobile verification failed."
            );
          }

          widgetLoading = false;

          // RETURN VERIFIED CUSTOMER DETAILS

          if (typeof onVerified === "function") {

            onVerified({

              success: true,

              verified: true,

              phone: result.phone,

              purpose: result.purpose,

              verificationToken:
                result.verificationToken,

              expiresIn: result.expiresIn

            });

          }

        } catch (error) {

          fail(
            error.message ||
            "Unable to verify mobile number."
          );

        }

      },

      // ======================================
      // OTP FAILURE
      // ======================================

      failure: function () {

        fail(
          "Mobile verification was unsuccessful. Please try again."
        );

      }

    };

    // ========================================
    // INITIALIZE MSG91 WIDGET
    // ========================================

    try {

      await loadSDK();

      window.initSendOTP(configuration);

    } catch (error) {

      fail(
        error.message ||
        "Unable to open mobile verification."
      );

    }

  };

  // ==========================================
  // MOBILE SIGNUP MODE
  // ==========================================

  window.openMobileSignupOTP = function (
    phone,
    onVerified,
    onError
  ) {

    if (typeof phone === "function") {
      onError = onVerified;
      onVerified = phone;
      phone = "";
    }

    return window.openMobileOTP(
      onVerified,
      onError,
      "signup",
      String(phone || "").replace(/\D/g, "")
    );

  };

  // ==========================================
  // MOBILE LOGIN MODE
  // ==========================================

  window.openMobileLoginOTP = function (
    phone,
    onVerified,
    onError
  ) {

    if (typeof phone === "function") {
      onError = onVerified;
      onVerified = phone;
      phone = "";
    }

    return window.openMobileOTP(
      onVerified,
      onError,
      "login",
      String(phone || "").replace(/\D/g, "")
    );

  };

  // ==========================================
  // MOBILE PASSWORD RECOVERY MODE
  // ==========================================

  window.openMobileForgotPasswordOTP = function (
    phone,
    onVerified,
    onError
  ) {

    return window.openMobileOTP(
      onVerified,
      onError,
      "forgot_password",
      String(phone || "").replace(/\D/g, "")
    );

  };

  // ==========================================
  // CHANGE MOBILE MODE
  // ==========================================

  window.openMobileChangePhoneOTP = function (
    newPhone,
    onVerified,
    onError
  ) {

    return window.openMobileOTP(
      onVerified,
      onError,
      "change_phone",
      String(newPhone || "").replace(/\D/g, "")
    );

  };

})();
