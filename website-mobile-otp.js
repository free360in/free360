"use strict";

(function () {
  const PURPOSE_TITLES = {
    signup: "Create your FREE360 account",
    login: "Sign in with mobile OTP",
    forgot_password: "Reset your password",
    entry: "Continue with mobile OTP"
  };

  const WIDGET_ID = "366c766c7153393035393232";
  const WIDGET_TOKEN = "602605TJopmOHKXZ6b2a7cfeP1";
  const SCRIPT_URLS = [
    "https://verify.msg91.com/otp-provider.js",
    "https://verify.phone91.com/otp-provider.js"
  ];
  const CAPTCHA_ID = "websiteMobileOtpCaptcha";

  let dialog = null;
  let state = null;
  let busy = false;
  let sdkPromise = null;
  let widgetPromise = null;

  const validPhone = value => /^[6-9]\d{9}$/.test(value);
  const validOtp = value => /^\d{4}$/.test(value);

  function errorMessage(error, fallback) {
    return (
      error?.message ||
      error?.data?.message ||
      error?.error ||
      String(error || fallback)
    );
  }

  function ensureStyles() {
    if (document.getElementById("websiteMobileOtpStyles")) return;

    const style = document.createElement("style");
    style.id = "websiteMobileOtpStyles";
    style.textContent = [
      ".website-mobile-otp-dialog{width:min(calc(100% - 32px),520px);max-width:520px;padding:0;border:0;border-radius:24px;background:transparent;color:#18222d;box-shadow:0 24px 70px rgba(10,25,38,.28);}",
      ".website-mobile-otp-dialog::backdrop{background:rgba(7,18,28,.68);backdrop-filter:blur(3px);}",
      ".website-mobile-otp-card{position:relative;display:grid;gap:18px;padding:30px 26px 26px;border:1px solid #e3ded4;border-radius:24px;background:#fff;color:#18222d;font-family:\"DM Sans\",var(--ff-body,Arial,sans-serif);}",
      ".website-mobile-otp-close{position:absolute;top:14px;right:16px;width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:#6c625d;font-size:28px;line-height:1;cursor:pointer;}",
      ".website-mobile-otp-close:hover{background:#f0eee9;color:#18222d;}",
      ".website-mobile-otp-kicker{margin:0;color:#d23e28;font:700 .72rem/1.2 var(--ff-mono,monospace);letter-spacing:.12em;text-transform:uppercase;}",
      ".website-mobile-otp-card h2{margin:0;color:#161616;font:800 clamp(1.55rem,5vw,2rem)/1.08 \"Bricolage Grotesque\",var(--ff-display,Arial,sans-serif);letter-spacing:-.045em;}",
      ".website-mobile-otp-copy{margin:0;color:#6c625d;font-size:.95rem;line-height:1.5;}",
      ".website-mobile-otp-phone{display:flex;align-items:center;gap:10px;padding:13px 15px;border:1px solid #e3ded4;border-radius:14px;background:#fff3eb;color:#161616;font-weight:700;letter-spacing:.04em;}",
      ".website-mobile-otp-phone span:first-child{color:#d23e28;}",
      ".website-mobile-otp-captcha{min-height:76px;display:flex;align-items:center;justify-content:center;padding:4px;border-radius:12px;background:#fff3eb;overflow:hidden;}",
      ".website-mobile-otp-captcha:empty{display:none;}",
      ".website-mobile-otp-field{display:grid;gap:8px;}",
      ".website-mobile-otp-field label{color:#18222d;font-weight:700;font-size:.9rem;}",
      ".website-mobile-otp-input{width:100%;box-sizing:border-box;padding:14px 16px;border:1px solid #cfcac0;border-radius:14px;background:#fff;color:#161616;font-size:1.25rem;letter-spacing:.32em;text-align:center;}",
      ".website-mobile-otp-input:focus{outline:3px solid rgba(255,98,69,.2);border-color:#d23e28;}",
      ".website-mobile-otp-status{min-height:22px;margin:0;color:#6c625d;font-size:.9rem;line-height:1.4;}",
      ".website-mobile-otp-status.error{color:#a83b3b;}",
      ".website-mobile-otp-actions{display:grid;gap:10px;}",
      ".website-mobile-otp-actions button{width:100%;min-height:46px;padding:13px 18px;border:1px solid #ff6245;border-radius:100px;background:#ff6245;color:#fff;font:700 .95rem/1.1 var(--ff-body,Arial,sans-serif);cursor:pointer;}",
      ".website-mobile-otp-actions button:hover:not(:disabled){background:#d23e28;border-color:#d23e28;}",
      ".website-mobile-otp-actions button.secondary{background:transparent;color:#161616;border-color:#161616;}",
      ".website-mobile-otp-actions button.secondary:hover:not(:disabled){background:#161616;color:#fff;}",
      ".website-mobile-otp-actions button:disabled{cursor:not-allowed;opacity:.58;}",
      ".website-mobile-otp-resend{border:0!important;background:transparent!important;color:#d23e28!important;min-height:30px!important;padding:5px!important;font-size:.88rem!important;}",
      "@media(max-width:480px){.website-mobile-otp-card{padding:28px 20px 22px;border-radius:20px;}.website-mobile-otp-dialog{width:min(calc(100% - 20px),520px);}}"
    ].join("");
    document.head.appendChild(style);
  }

  function ensureDialog() {
    if (dialog) return dialog;

    ensureStyles();

    dialog = document.createElement("dialog");
    dialog.id = "free360WebsiteMobileOtp";
    dialog.className = "website-mobile-otp-dialog";
    dialog.innerHTML = [
      "<form class='website-mobile-otp-card' method='dialog' novalidate>",
      "  <button class='website-mobile-otp-close' type='button' data-close aria-label='Close'>×</button>",
      "  <p class='website-mobile-otp-kicker'>FREE360 Secure Verification</p>",
      "  <h2 data-title>Verify your mobile number</h2>",
      "  <p class='website-mobile-otp-copy'>Enter the one-time code sent to this number. You will stay on the FREE360 website.</p>",
      "  <div class='website-mobile-otp-phone'><span>+91</span><span data-phone></span></div>",
      "  <div class='website-mobile-otp-captcha' data-captcha id='" + CAPTCHA_ID + "' aria-label='Human verification'></div>",
      "  <div class='website-mobile-otp-field' data-otp-field hidden>",
      "    <label for='websiteMobileOtpInput'>One-time password</label>",
      "    <input class='website-mobile-otp-input' id='websiteMobileOtpInput' type='text' inputmode='numeric' autocomplete='one-time-code' maxlength='4' pattern='[0-9]{4}' placeholder='••••'>",
      "  </div>",
      "  <p class='website-mobile-otp-status' data-status role='status' aria-live='polite'></p>",
      "  <div class='website-mobile-otp-actions'>",
      "    <button type='button' data-send disabled>Loading secure verification...</button>",
      "    <button type='button' data-verify hidden>Verify &amp; Continue</button>",
      "    <button class='secondary website-mobile-otp-resend' type='button' data-resend hidden>Resend OTP</button>",
      "  </div>",
      "</form>"
    ].join("");

    document.body.appendChild(dialog);

    function cancelVerification() {
      if (busy) return;
      const callback = state?.onError;
      state = null;
      dialog.close("cancelled");
      if (typeof callback === "function") {
        callback("Mobile verification cancelled.");
      }
    }

    dialog.querySelector("[data-close]").addEventListener("click", cancelVerification);

    dialog.addEventListener("cancel", event => {
      if (busy) {
        event.preventDefault();
        return;
      }
      cancelVerification();
    });

    dialog.querySelector("[data-send]").addEventListener("click", sendOtp);
    dialog.querySelector("[data-verify]").addEventListener("click", verifyOtp);
    dialog.querySelector("[data-resend]").addEventListener("click", sendOtp);
    dialog.querySelector(".website-mobile-otp-input").addEventListener("input", event => {
      event.target.value = event.target.value.replace(/\D/g, "").slice(0, 4);
    });

    return dialog;
  }

  function setStatus(text, error = false) {
    const status = dialog.querySelector("[data-status]");
    status.textContent = text || "";
    status.classList.toggle("error", Boolean(error));
  }

  function setBusy(value) {
    busy = Boolean(value);
    const send = dialog.querySelector("[data-send]");
    const verify = dialog.querySelector("[data-verify]");
    const resend = dialog.querySelector("[data-resend]");
    const close = dialog.querySelector("[data-close]");

    send.disabled = busy;
    verify.disabled = busy;
    resend.disabled = busy;
    close.disabled = busy;
  }

  function postJSON(path, body) {
    return fetch(path, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(body)
    }).then(async response => {
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("Unexpected verification response.");
      }

      if (!response.ok || result?.success !== true) {
        throw new Error(result?.error || "Mobile verification failed.");
      }

      return result;
    });
  }

  function loadSDK() {
    if (typeof window.initSendOTP === "function") {
      return Promise.resolve();
    }
    if (sdkPromise) return sdkPromise;

    sdkPromise = new Promise((resolve, reject) => {
      let index = 0;

      function attempt() {
        if (index >= SCRIPT_URLS.length) {
          reject(new Error("Unable to load OTP service."));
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

    return sdkPromise;
  }

  async function prepareWidget() {
    if (
      typeof window.sendOtp === "function" &&
      typeof window.verifyOtp === "function"
    ) {
      return;
    }

    if (!widgetPromise) {
      widgetPromise = (async () => {
        await loadSDK();

        if (typeof window.sendOtp === "function") {
          return;
        }

        if (typeof window.initSendOTP !== "function") {
          throw new Error("Unable to initialize OTP service.");
        }

        window.initSendOTP({
          widgetId: WIDGET_ID,
          tokenAuth: WIDGET_TOKEN,
          exposeMethods: true,
          captchaRenderId: CAPTCHA_ID,
          success: function () {},
          failure: function () {}
        });

        if (
          typeof window.sendOtp !== "function" ||
          typeof window.verifyOtp !== "function"
        ) {
          throw new Error("Unable to initialize OTP service.");
        }
      })();
    }

    try {
      await widgetPromise;
    } catch (error) {
      widgetPromise = null;
      throw error;
    }
  }

  function reportError(error) {
    const message = errorMessage(error, "Mobile verification failed.");
    setStatus(message, true);
    if (typeof state?.onError === "function") {
      state.onError(message);
    }
  }

  async function sendOtp() {
    if (busy || !state) return;

    if (
      typeof window.isCaptchaVerified === "function" &&
      !window.isCaptchaVerified()
    ) {
      reportError(new Error("Complete the human verification first."));
      return;
    }

    setBusy(true);
    setStatus("Sending your OTP securely...");

    try {
      const result = await new Promise((resolve, reject) => {
        window.sendOtp(
          "91" + state.phone,
          resolve,
          reject
        );
      });

      const requestId =
        result?.message ||
        result?.data?.request_id ||
        result?.data?.requestId ||
        result?.data?.reqId;

      if (typeof requestId !== "string" || !requestId) {
        throw new Error("Verification challenge was not returned.");
      }

      state.requestId = requestId;
      dialog.querySelector("[data-send]").hidden = true;
      dialog.querySelector("[data-otp-field]").hidden = false;
      dialog.querySelector("[data-verify]").hidden = false;
      dialog.querySelector("[data-resend]").hidden = false;
      setStatus("OTP sent. Enter the four-digit code received on your mobile.");
      dialog.querySelector(".website-mobile-otp-input").focus();
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    if (busy || !state) return;

    const otp = dialog.querySelector(".website-mobile-otp-input").value.trim();
    if (!validOtp(otp)) {
      reportError(new Error("Enter the four-digit OTP."));
      return;
    }

    setBusy(true);
    setStatus("Verifying your OTP...");

    try {
      const result = await new Promise((resolve, reject) => {
        window.verifyOtp(
          otp,
          resolve,
          reject,
          state.requestId
        );
      });

      const accessToken =
        result?.message ||
        result?.["access-token"] ||
        result?.data?.message ||
        result?.data?.accessToken;

      if (typeof accessToken !== "string" || !accessToken) {
        throw new Error("Invalid OTP verification response.");
      }

      const verificationResult = await postJSON("/api/auth/verify-mobile-otp", {
        accessToken,
        purpose: state.purpose
      });

      const purposeMatches = state.purpose === "entry"
        ? ["login", "signup"].includes(verificationResult.purpose)
        : verificationResult.purpose === state.purpose;

      if (
        verificationResult.verified !== true ||
        verificationResult.phone !== state.phone ||
        !purposeMatches ||
        !/^[a-f0-9]{64}$/.test(verificationResult.verificationToken || "")
      ) {
        throw new Error("Mobile verification could not be confirmed.");
      }

      const callback = state.onVerified;
      const verifiedResult = {
        ...verificationResult,
        success: true,
        verified: true,
        phone: state.phone,
        purpose: state.purpose
      };

      state = null;
      dialog.close("verified");
      if (typeof callback === "function") {
        await callback(verifiedResult);
      }
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  }

  window.openWebsiteMobileOTP = function (
    onVerified,
    onError,
    purpose = "signup",
    expectedPhone = ""
  ) {
    const phone = String(expectedPhone || "").replace(/\D/g, "");

    if (![ "signup", "login", "forgot_password", "entry" ].includes(purpose)) {
      if (typeof onError === "function") onError("Invalid verification purpose.");
      return;
    }

    if (!validPhone(phone)) {
      if (typeof onError === "function") onError("Enter a valid 10-digit mobile number.");
      return;
    }

    const currentDialog = ensureDialog();
    if (currentDialog.open) {
      currentDialog.close("reopen");
    }

    const currentState = {
      onVerified,
      onError,
      purpose,
      phone,
      requestId: ""
    };
    state = currentState;
    busy = true;

    currentDialog.querySelector("[data-title]").textContent = PURPOSE_TITLES[purpose];
    currentDialog.querySelector("[data-phone]").textContent = phone;
    currentDialog.querySelector("[data-otp-field]").hidden = true;
    currentDialog.querySelector(".website-mobile-otp-input").value = "";
    currentDialog.querySelector("[data-send]").hidden = false;
    currentDialog.querySelector("[data-verify]").hidden = true;
    currentDialog.querySelector("[data-resend]").hidden = true;
    currentDialog.querySelector("[data-send]").textContent = "Loading secure verification...";
    setStatus("Loading secure verification...");

    if (typeof currentDialog.showModal === "function") {
      currentDialog.showModal();
    } else {
      currentDialog.setAttribute("open", "");
    }

    prepareWidget().then(() => {
      if (state !== currentState) return;
      setBusy(false);
      currentDialog.querySelector("[data-send]").textContent = "Send OTP";
      setStatus("Complete the human verification, then tap Send OTP.");
      currentDialog.querySelector("[data-send]").focus();
    }).catch(error => {
      if (state !== currentState) return;
      setBusy(false);
      reportError(error);
    });
  };

  window.openWebsiteMobileSignupOTP = function (phone, onVerified, onError) {
    return window.openWebsiteMobileOTP(onVerified, onError, "signup", phone);
  };

  window.openWebsiteMobileLoginOTP = function (phone, onVerified, onError) {
    return window.openWebsiteMobileOTP(onVerified, onError, "login", phone);
  };

  window.openWebsiteMobileForgotPasswordOTP = function (phone, onVerified, onError) {
    return window.openWebsiteMobileOTP(onVerified, onError, "forgot_password", phone);
  };

  window.openWebsiteMobileEntryOTP = function (phone, onVerified, onError) {
    return window.openWebsiteMobileOTP(onVerified, onError, "entry", phone);
  };
})();