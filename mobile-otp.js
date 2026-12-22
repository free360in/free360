"use strict";

(function () {
  const WIDGET_ID = "366c766c7153393035393232";

  const WIDGET_TOKEN = "602605TJopmOHKXZ6b2a7cfeP1";

  let widgetLoading = false;

  window.openMobileOTP = function (onVerified, onError) {
    if (widgetLoading) return;

    if (WIDGET_TOKEN === "YOUR_WIDGET_TOKEN") {
      alert("Mobile OTP is not configured yet.");
      return;
    }

    widgetLoading = true;

    const configuration = {
      widgetId: WIDGET_ID,
      tokenAuth: WIDGET_TOKEN,
      exposeMethods: false,

      success: async function (data) {
        widgetLoading = false;

        try {
          const accessToken = data?.message;

          if (typeof accessToken !== "string" || !accessToken) {
            throw new Error("Invalid OTP response.");
          }

          const response = await fetch(
            "/api/auth/verify-mobile-otp",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                accessToken
              })
            }
          );

          const result = await response.json();

          if (
            !response.ok ||
            result.success !== true ||
            result.verified !== true
          ) {
            throw new Error(
              result.error || "Verification failed."
            );
          }

          if (typeof onVerified === "function") {
            onVerified(result);
          }

        } catch (error) {
          if (typeof onError === "function") {
            onError(error.message);
          } else {
            alert(error.message);
          }
        }
      },

      failure: function () {
        widgetLoading = false;

        if (typeof onError === "function") {
          onError("Mobile OTP verification failed.");
        }
      }
    };

    function initialize() {
      widgetLoading = false;

      if (typeof window.initSendOTP === "function") {
        window.initSendOTP(configuration);
      } else if (typeof onError === "function") {
        onError("OTP widget unavailable.");
      }
    }

    if (typeof window.initSendOTP === "function") {
      initialize();
      return;
    }

    const urls = [
      "https://verify.msg91.com/otp-provider.js",
      "https://verify.phone91.com/otp-provider.js"
    ];

    let index = 0;

    function loadScript() {
      const script = document.createElement("script");

      script.src = urls[index];
      script.async = true;
      script.onload = initialize;

      script.onerror = function () {
        script.remove();
        index++;

        if (index < urls.length) {
          loadScript();
        } else {
          widgetLoading = false;

          if (typeof onError === "function") {
            onError("Unable to load OTP widget.");
          }
        }
      };

      document.head.appendChild(script);
    }

    loadScript();
  };
})();
