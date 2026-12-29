"use strict";

(function () {
  const PURPOSE_TITLES = {
    signup: "Create your FREE360 account",
    login: "Sign in with mobile OTP",
    forgot_password: "Reset your password"
  };

  let dialog = null;
  let state = null;
  let busy = false;

  const validPhone = value => /^[6-9]\d{9}$/.test(value);
  const validOtp = value => /^\d{4}$/.test(value);

  function ensureStyles() {
    if (document.getElementById("websiteMobileOtpStyles")) return;

    const style = document.createElement("style");
    style.id = "websiteMobileOtpStyles";
    style.textContent = [
      ".website-mobile-otp-dialog{width:min(calc(100% - 32px),520px);max-width:520px;padding:0;border:0;border-radius:24px;background:transparent;color:#18222d;box-shadow:0 24px 70px rgba(10,25,38,.28);}",
      ".website-mobile-otp-dialog::backdrop{background:rgba(7,18,28,.68);backdrop-filter:blur(3px);}",
      ".website-mobile-otp-card{position:relative;display:grid;gap:18px;padding:30px 26px 26px;border:1px solid #e3ded4;border-radius:24px;background:#fff;color:#18222d;font-family:var(--ff-body,Arial,sans-serif);}",
      ".website-mobile-otp-close{position:absolute;top:14px;right:16px;width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:#5b6068;font-size:28px;line-height:1;cursor:pointer;}",
      ".website-mobile-otp-close:hover{background:#f0eee9;color:#18222d;}",
      ".website-mobile-otp-kicker{margin:0;color:#2743e6;font:700 .72rem/1.2 var(--ff-mono,monospace);letter-spacing:.12em;text-transform:uppercase;}",
      ".website-mobile-otp-card h2{margin:0;color:#18222d;font:700 clamp(1.55rem,5vw,2rem)/1.1 var(--ff-display,Arial,sans-serif);}",
      ".website-mobile-otp-copy{margin:0;color:#5b6068;font-size:.95rem;line-height:1.5;}",
      ".website-mobile-otp-phone{display:flex;align-items:center;gap:10px;padding:13px 15px;border:1px solid #e3ded4;border-radius:14px;background:#faf9f6;color:#18222d;font-weight:700;letter-spacing:.04em;}",
      ".website-mobile-otp-phone span:first-child{color:#2743e6;}",
      ".website-mobile-otp-field{display:grid;gap:8px;}",
      ".website-mobile-otp-field label{color:#18222d;font-weight:700;font-size:.9rem;}",
      ".website-mobile-otp-input{width:100%;box-sizing:border-box;padding:14px 16px;border:1px solid #cfcac0;border-radius:14px;background:#fff;color:#18222d;font-size:1.25rem;letter-spacing:.32em;text-align:center;}",
      ".website-mobile-otp-input:focus{outline:3px solid rgba(39,67,230,.16);border-color:#2743e6;}",
      ".website-mobile-otp-status{min-height:22px;margin:0;color:#5b6068;font-size:.9rem;line-height:1.4;}",
      ".website-mobile-otp-status.error{color:#a83b3b;}",
      ".website-mobile-otp-actions{display:grid;gap:10px;}",
      ".website-mobile-otp-actions button{width:100%;min-height:46px;padding:13px 18px;border:1px solid #2743e6;border-radius:100px;background:#2743e6;color:#fff;font:700 .95rem/1.1 var(--ff-body,Arial,sans-serif);cursor:pointer;}",
      ".website-mobile-otp-actions button:hover:not(:disabled){background:#1b31b5;border-color:#1b31b5;}",
      ".website-mobile-otp-actions button.secondary{background:transparent;color:#18222d;border-color:#18222d;}",
      ".website-mobile-otp-actions button.secondary:hover:not(:disabled){background:#18222d;color:#fff;}",
      ".website-mobile-otp-actions button:disabled{cursor:not-allowed;opacity:.58;}",
      ".website-mobile-otp-resend{border:0!important;background:transparent!important;color:#2743e6!important;min-height:30px!important;padding:5px!important;font-size:.88rem!important;}",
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
      "  <div class='website-mobile-otp-field' data-otp-field hidden>",
      "    <label for='websiteMobileOtpInput'>One-time password</label>",
      "    <input class='website-mobile-otp-input' id='websiteMobileOtpInput' type='text' inputmode='numeric' autocomplete='one-time-code' maxlength='4' pattern='[0-9]{4}' placeholder='••••'>",
      "  </div>",
      "  <p class='website-mobile-otp-status' data-status role='status' aria-live='polite'></p>",
      "  <div class='website-mobile-otp-actions'>",
      "    <button type='button' data-send>Send OTP</button>",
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
      if (typeof callback === "function") callback("Mobile verification cancelled.");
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

  function reportError(error) {
    const message = error?.message || String(error || "Mobile verification failed.");
    setStatus(message, true);
    if (typeof state?.onError === "function") state.onError(message);
  }

  async function sendOtp() {
    if (busy || !state) return;

    setBusy(true);
    setStatus("Sending your OTP securely...");

    try {
      const result = await postJSON("/api/auth/send-mobile-otp", {
        phone: state.phone,
        purpose: state.purpose
      });

      if (typeof result.challenge !== "string" || !result.challenge) {
        throw new Error("Verification challenge was not returned.");
      }

      state.challenge = result.challenge;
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
      const result = await postJSON("/api/auth/verify-inline-mobile-otp", {
        challenge: state.challenge,
        otp
      });

      if (
        result.verified !== true ||
        result.phone !== state.phone ||
        result.purpose !== state.purpose ||
        !/^[a-f0-9]{64}$/.test(result.verificationToken || "")
      ) {
        throw new Error("Mobile verification could not be confirmed.");
      }

      const callback = state.onVerified;
      const verifiedResult = {
        ...result,
        success: true,
        verified: true,
        phone: state.phone,
        purpose: state.purpose
      };

      state = null;
      dialog.close("verified");
      if (typeof callback === "function") await callback(verifiedResult);
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  }

  window.openWebsiteMobileOTP = function (onVerified, onError, purpose = "signup", expectedPhone = "") {
    const phone = String(expectedPhone || "").replace(/\D/g, "");

    if (!["signup", "login", "forgot_password"].includes(purpose)) {
      if (typeof onError === "function") onError("Invalid verification purpose.");
      return;
    }

    if (!validPhone(phone)) {
      if (typeof onError === "function") onError("Enter a valid 10-digit mobile number.");
      return;
    }

    const currentDialog = ensureDialog();
    state = { onVerified, onError, purpose, phone, challenge: "" };
    busy = false;

    currentDialog.querySelector("[data-title]").textContent = PURPOSE_TITLES[purpose];
    currentDialog.querySelector("[data-phone]").textContent = phone;
    currentDialog.querySelector("[data-otp-field]").hidden = true;
    currentDialog.querySelector(".website-mobile-otp-input").value = "";
    currentDialog.querySelector("[data-send]").hidden = false;
    currentDialog.querySelector("[data-verify]").hidden = true;
    currentDialog.querySelector("[data-resend]").hidden = true;
    setStatus("Tap Send OTP to receive your code.");
    setBusy(false);

    if (typeof currentDialog.showModal === "function") currentDialog.showModal();
    else currentDialog.setAttribute("open", "");

    currentDialog.querySelector("[data-send]").focus();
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
})();
