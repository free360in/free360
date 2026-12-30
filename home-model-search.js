/* Home All Models action. Reuse the existing global category search and its catalogue. */
(function () {
  "use strict";
  var trigger = document.getElementById("homeAllModels");
  if (!trigger) return;
  var active = null, pending = false;

  function getSearch() {
    var wrap = document.getElementById("siteSearch");
    var box = document.getElementById("siteSearchBox");
    var input = document.getElementById("siteSearchInput");
    return wrap && box && input ? { wrap: wrap, box: box, input: input } : null;
  }
  function waitForSearch() {
    var search = getSearch();
    if (search) return Promise.resolve(search);
    return new Promise(function (resolve) {
      var observer, timer;
      function finish(value) {
        observer.disconnect();
        clearTimeout(timer);
        resolve(value);
      }
      observer = new MutationObserver(function () {
        var found = getSearch();
        if (found) finish(found);
      });
      observer.observe(document.body, { childList:true, subtree:true });
      timer = setTimeout(function () { finish(getSearch()); }, 6000);
    });
  }
  function refreshResults(input) {
    input.dispatchEvent(new Event("input", { bubbles:true }));
  }
  function openModelDialog(search) {
    var wrap = search.wrap, box = search.box, input = search.input;
    var placeholder = document.createComment("home-model-search-position");
    box.parentNode.insertBefore(placeholder, box);
    var dialog = document.createElement("dialog");
    dialog.id = "homeModelSearchDialog";
    dialog.className = "home-model-search-dialog";
    dialog.setAttribute("aria-labelledby", "homeModelSearchTitle");
    var titleRow = document.createElement("div");
    titleRow.className = "home-model-search-heading";
    var heading = document.createElement("h2");
    heading.id = "homeModelSearchTitle";
    heading.textContent = "All Models";
    var close = document.createElement("button");
    close.type = "button";
    close.className = "home-model-search-close";
    close.setAttribute("aria-label", "Close model search");
    close.textContent = "×";
    titleRow.append(heading, close);
    dialog.append(titleRow, box);
    wrap.appendChild(dialog);
    box.hidden = false;
    input.value = "";
    refreshResults(input);
    active = dialog;
    trigger.setAttribute("aria-expanded", "true");

    var dismissed = false;
    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      if (dialog.open) dialog.close();
      box.hidden = true;
      input.value = "";
      refreshResults(input);
      if (placeholder.parentNode) placeholder.parentNode.replaceChild(box, placeholder);
      else wrap.appendChild(box);
      dialog.remove();
      active = null;
      wrap.classList.remove("is-open");
      document.documentElement.classList.remove("home-model-modal-open");
      trigger.setAttribute("aria-expanded", "false");
      trigger.focus({ preventScroll:true });
    }
    close.addEventListener("click", dismiss);
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dismiss();
    });
    dialog.addEventListener("cancel", function (event) {
      event.preventDefault();
      dismiss();
    });
    dialog.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }
    }, true);
    dialog.addEventListener("close", dismiss);
    try {
      dialog.showModal();
      document.documentElement.classList.add("home-model-modal-open");
      input.focus({ preventScroll:true });
    } catch (error) {
      dismiss();
    }
  }
  trigger.addEventListener("click", async function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (pending || active) return;
    pending = true;
    trigger.setAttribute("aria-busy", "true");
    try {
      var search = await waitForSearch();
      if (search && typeof HTMLDialogElement !== "undefined") openModelDialog(search);
      else if (search) {
        // Fallback for older browsers: open the same existing header search.
        var toggle = document.getElementById("siteSearchToggle");
        if (toggle) toggle.click();
      } else window.alert("Model search is temporarily unavailable. Please try again.");
    } finally {
      pending = false;
      trigger.removeAttribute("aria-busy");
    }
  });
  // Shared header and category-search.js may load after the Home button.
  document.addEventListener("load", function (event) {
    if (active && event.target && event.target.tagName === "SCRIPT" &&
        /\/category-search\.js(?:[?#]|$)/.test(event.target.src)) {
      var input = active.querySelector("#siteSearchInput");
      if (input) refreshResults(input);
    }
  }, true);
})();