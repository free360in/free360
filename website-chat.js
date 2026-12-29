/* FREE360 unread customer chat notification. */
(function () {
  "use strict";

  if (window.__FREE360_CHAT_WIDGET__) return;
  window.__FREE360_CHAT_WIDGET__ = true;

  var API = "/api/chat";
  var pollTimer = null;
  var isOpen = false;
  var isLoading = false;
  var unreadCount = 0;

  function addStyles() {
    if (document.getElementById("free360-chat-widget-styles")) return;

    var style = document.createElement("style");
    style.id = "free360-chat-widget-styles";
    style.textContent = [
      ".free360-chat-notification{position:fixed;right:18px;bottom:18px;z-index:2147483000;border:0;border-radius:999px;background:#2449e8;color:#fff;box-shadow:0 12px 34px rgba(20,31,80,.28);display:inline-flex;align-items:center;gap:9px;min-height:52px;padding:0 17px;font:700 14px/1.2 Arial,sans-serif;cursor:pointer}",
      ".free360-chat-notification:hover{background:#1939c6;transform:translateY(-1px)}",
      ".free360-chat-notification:focus-visible{outline:3px solid #8fb2ff;outline-offset:3px}",
      ".free360-chat-notification[hidden],.free360-chat-panel[hidden]{display:none!important}",
      ".free360-chat-icon{width:22px;height:22px;display:inline-grid;place-items:center}",
      ".free360-chat-icon svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}",
      ".free360-chat-badge{min-width:21px;height:21px;padding:0 6px;border-radius:999px;background:#ff4d3d;color:#fff;display:inline-grid;place-items:center;font:800 12px/1 Arial,sans-serif}",
      ".free360-chat-panel{position:fixed;right:18px;bottom:82px;z-index:2147482999;width:min(360px,calc(100vw - 28px));height:min(520px,calc(100vh - 118px));background:#fff;border:1px solid #e3e0d8;border-radius:22px;box-shadow:0 22px 70px rgba(20,25,45,.24);overflow:hidden;display:flex;flex-direction:column;font-family:Arial,sans-serif}",
      ".free360-chat-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;background:#17181d;color:#fff}",
      ".free360-chat-head strong{font-size:17px}",
      ".free360-chat-close{border:0;background:transparent;color:#fff;font-size:25px;line-height:1;cursor:pointer;padding:0 2px}",
      ".free360-chat-body{flex:1;overflow:auto;padding:16px;background:#f8f8f7;display:flex;flex-direction:column;gap:9px}",
      ".free360-chat-empty{margin:auto;color:#666a73;text-align:center;font-size:14px;line-height:1.5;padding:20px}",
      ".free360-chat-message{max-width:84%;padding:10px 12px;border-radius:15px;font-size:14px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}",
      ".free360-chat-message.customer{align-self:flex-end;background:#2449e8;color:#fff;border-bottom-right-radius:5px}",
      ".free360-chat-message.admin{align-self:flex-start;background:#fff;color:#17181d;border:1px solid #e4e1da;border-bottom-left-radius:5px}",
      ".free360-chat-time{display:block;margin-top:4px;font-size:10px;opacity:.65}",
      ".free360-chat-form{display:flex;gap:8px;padding:12px;border-top:1px solid #e3e0d8;background:#fff}",
      ".free360-chat-input{flex:1;resize:none;min-height:42px;max-height:100px;border:1px solid #d7d7d2;border-radius:13px;padding:10px 11px;font:14px/1.35 Arial,sans-serif;color:#17181d}",
      ".free360-chat-input:focus{outline:2px solid #9eb5ff;border-color:#2449e8}",
      ".free360-chat-send{border:0;border-radius:13px;background:#2449e8;color:#fff;padding:0 14px;font:700 14px Arial,sans-serif;cursor:pointer}",
      ".free360-chat-send:disabled{opacity:.55;cursor:not-allowed}",
      ".free360-chat-status{min-height:18px;padding:0 14px 8px;color:#b33434;font:12px/1.3 Arial,sans-serif;background:#fff}",
      "@media(max-width:560px){.free360-chat-notification{right:12px;bottom:12px;min-height:48px;padding:0 14px}.free360-chat-panel{right:10px;bottom:70px;width:calc(100vw - 20px);height:min(560px,calc(100vh - 88px))}}"
    ].join("");
    document.head.appendChild(style);
  }

  function formatTime(value) {
    if (!value) return "";
    var date = new Date(String(value).replace(" ", "T") + "Z");
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString([], { dateStyle: "short", timeStyle: "short" });
  }

  function request(method, body) {
    var options = {
      method: method || "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: {}
    };

    if (body) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }

    return fetch(API, options).then(function (response) {
      return response.json().catch(function () {
        return { success: false, error: "Unexpected server response." };
      }).then(function (data) {
        data.status = response.status;
        return data;
      });
    });
  }

  var button = document.createElement("button");
  button.type = "button";
  button.className = "free360-chat-notification";
  button.hidden = true;
  button.setAttribute("aria-label", "New FREE360 chat message");
  button.innerHTML = [
    '<span class="free360-chat-icon" aria-hidden="true">',
    '<svg viewBox="0 0 24 24"><path d="M4 5.5A3.5 3.5 0 0 1 7.5 2h9A3.5 3.5 0 0 1 20 5.5v6A3.5 3.5 0 0 1 16.5 15H11l-4.8 4v-4.8A3.5 3.5 0 0 1 4 10.5v-5Z"/></svg>',
    '</span><span>New message</span><span class="free360-chat-badge">1</span>'
  ].join("");

  var panel = document.createElement("section");
  panel.className = "free360-chat-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "FREE360 chat");
  panel.innerHTML = [
    '<div class="free360-chat-head"><strong>FREE360 Support</strong><button type="button" class="free360-chat-close" aria-label="Close chat">×</button></div>',
    '<div class="free360-chat-body"></div>',
    '<div class="free360-chat-status" role="status" aria-live="polite"></div>',
    '<form class="free360-chat-form"><textarea class="free360-chat-input" maxlength="2000" rows="1" placeholder="Type your message..." aria-label="Chat message"></textarea><button class="free360-chat-send" type="submit">Send</button></form>'
  ].join("");

  document.body.appendChild(button);
  document.body.appendChild(panel);
  addStyles();

  var messageBox = panel.querySelector(".free360-chat-body");
  var input = panel.querySelector(".free360-chat-input");
  var sendButton = panel.querySelector(".free360-chat-send");
  var statusBox = panel.querySelector(".free360-chat-status");
  var closeButton = panel.querySelector(".free360-chat-close");

  function setStatus(message) {
    statusBox.textContent = message || "";
  }

  function setUnread(count) {
    unreadCount = Math.max(0, Number(count) || 0);
    var badge = button.querySelector(".free360-chat-badge");
    badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    button.hidden = unreadCount === 0 || isOpen;
    button.setAttribute("aria-label", unreadCount
      ? "You have " + unreadCount + " new FREE360 chat message" + (unreadCount === 1 ? "" : "s")
      : "New FREE360 chat message");
  }

  function renderMessages(messages) {
    messageBox.replaceChildren();

    if (!Array.isArray(messages) || !messages.length) {
      var empty = document.createElement("div");
      empty.className = "free360-chat-empty";
      empty.textContent = "Aapka message yahan dikhega. FREE360 team aapko yahin reply karegi.";
      messageBox.appendChild(empty);
      return;
    }

    messages.forEach(function (message) {
      var item = document.createElement("div");
      item.className = "free360-chat-message " + (message.sender === "customer" ? "customer" : "admin");
      item.appendChild(document.createTextNode(String(message.body || "")));
      var time = document.createElement("span");
      time.className = "free360-chat-time";
      time.textContent = formatTime(message.createdAt);
      item.appendChild(time);
      messageBox.appendChild(item);
    });

    messageBox.scrollTop = messageBox.scrollHeight;
  }

  function refresh() {
    if (isLoading) return Promise.resolve();
    isLoading = true;

    return request("GET").then(function (data) {
      if (data.status === 401) {
        button.hidden = true;
        panel.hidden = true;
        isOpen = false;
        return;
      }

      if (!data.success) return;

      setUnread(data.unreadCount || 0);
      if (isOpen) renderMessages(data.messages || []);
    }).catch(function () {
      /* A temporary network failure should not disturb the page. */
    }).finally(function () {
      isLoading = false;
    });
  }

  function markRead() {
    return request("POST", { action: "read" }).then(function (data) {
      if (data.success) setUnread(0);
      return data;
    });
  }

  function openChat() {
    isOpen = true;
    button.hidden = true;
    panel.hidden = false;
    setStatus("");
    refresh().then(function () {
      return markRead();
    }).catch(function () {});
    window.setTimeout(function () { input.focus(); }, 40);
  }

  function closeChat() {
    isOpen = false;
    panel.hidden = true;
    button.hidden = unreadCount === 0;
  }

  button.addEventListener("click", openChat);
  closeButton.addEventListener("click", closeChat);

  panel.addEventListener("submit", function (event) {
    event.preventDefault();
    var body = input.value.trim();
    if (!body || sendButton.disabled) return;

    sendButton.disabled = true;
    setStatus("");

    request("POST", { body: body }).then(function (data) {
      if (!data.success) {
        setStatus(data.error || "Message send nahi hua.");
        return;
      }

      input.value = "";
      return refresh();
    }).catch(function () {
      setStatus("Network problem. Please try again.");
    }).finally(function () {
      sendButton.disabled = false;
    });
  });

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) refresh();
  });

  refresh();
  pollTimer = window.setInterval(refresh, 12000);
  window.addEventListener("beforeunload", function () {
    if (pollTimer) window.clearInterval(pollTimer);
  });
})();