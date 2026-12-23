// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURITY ACTIVITY API
// File: functions/api/auth/security-activity.js
// ============================================

// Device names, browser metadata, IP history
// and individual session logout are pending.
// Only recorded security events are displayed.
// Runtime testing is required before production.

import {
  json,
  hashToken,
  readSessionCookie,
  clearSessionCookie
} from "./auth-utils.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_SESSIONS = 100;

const SESSION_CHECK = `
  EXISTS (
    SELECT 1
    FROM user_sessions
    INNER JOIN users
      ON users.id = user_sessions.user_id
    WHERE user_sessions.id = ?
    AND user_sessions.user_id = ?
    AND user_sessions.token_hash = ?
    AND user_sessions.revoked_at IS NULL
    AND datetime(user_sessions.expires_at)
        > datetime('now')
    AND users.account_status = 'active'
  )
`;

// ============================================
// SECURITY EVENT DEFINITIONS
// ============================================

const SECURITY_EVENTS = {

  account_created: {
    title: "Account Created",
    description: "Your FREE360 account was created.",
    type: "success"
  },

  login_success: {
    title: "Successful Login",
    description: "A successful login to your account.",
    type: "success"
  },

  login_failed: {
    title: "Failed Login Attempt",
    description: "An unsuccessful login attempt was recorded.",
    type: "warning"
  },

  mobile_login_success: {
    title: "Successful Mobile Login",
    description: "A successful mobile number login was recorded.",
    type: "success"
  },

  mobile_login_failed: {
    title: "Failed Mobile Login",
    description: "An unsuccessful mobile login attempt was recorded.",
    type: "warning"
  },

  email_login_success: {
    title: "Successful Email Login",
    description: "A successful email login was recorded.",
    type: "success"
  },

  email_login_failed: {
    title: "Failed Email Login",
    description: "An unsuccessful email login attempt was recorded.",
    type: "warning"
  },

  google_login_success: {
    title: "Google Login",
    description: "Your account was accessed using Google.",
    type: "success"
  },

  facebook_login_success: {
    title: "Facebook Login",
    description: "Your account was accessed using Facebook.",
    type: "success"
  },

  instagram_login_success: {
    title: "Instagram Login",
    description: "Your account was accessed using Instagram.",
    type: "success"
  },

  whatsapp_login_success: {
    title: "WhatsApp Login",
    description: "Your account was accessed using WhatsApp verification.",
    type: "success"
  },

  logout: {
    title: "Logged Out",
    description: "An account session was signed out.",
    type: "info"
  },

  logout_all_devices: {
    title: "Logged Out From All Devices",
    description: "All account sessions were signed out.",
    type: "info"
  },

  password_changed: {
    title: "Password Changed",
    description: "Your account password was changed.",
    type: "success"
  },

  password_change_failed: {
    title: "Password Change Failed",
    description: "An unsuccessful password change attempt was recorded.",
    type: "warning"
  },

  password_reset_requested: {
    title: "Password Reset Requested",
    description: "A password recovery request was recorded.",
    type: "warning"
  },

  password_reset_success: {
    title: "Password Reset Successful",
    description: "Your account password was reset.",
    type: "success"
  },

  email_change_otp_sent: {
    title: "Email Change Requested",
    description: "A verification code was sent for an email change.",
    type: "warning"
  },

  new_email_verified: {
    title: "New Email Verified",
    description: "A new email address was successfully verified.",
    type: "success"
  },

  email_verified: {
    title: "Email Verified",
    description: "Your email address was successfully verified.",
    type: "success"
  },

  email_changed: {
    title: "Email Address Changed",
    description: "Your registered email address was changed.",
    type: "success"
  },

  email_added: {
    title: "Email Address Added",
    description: "A verified email address was added to your account.",
