(function () {
  "use strict";
  const section = document.getElementById("latest-updates");
  if (!section) return;
  const list = section.querySelector(".latest-content-grid");
  const sameSite = (value, prefix) => {
    if (typeof value !== "string" || !value.startsWith(prefix)) return "";
    try {
      const url = new URL(value, location.origin);
      return url.origin === location.origin && url.pathname.startsWith(prefix) ? url.pathname : "";
    } catch (_) { return ""; }
  };
  function card(entry) {
    const href = sameSite(entry.path, "/");
    if (!href || !href.endsWith(".html") || typeof entry.title !== "string" || !entry.title.trim()) return null;
    const link = document.createElement("a");
    link.className = "latest-content-card";
    link.href = href;
    const photo = sameSite(entry.image, "/assets/");
    if (photo) {
      const img = document.createElement("img");
      img.src = photo; img.alt = ""; img.width = 64; img.height = 64;
      img.loading = "lazy"; img.decoding = "async";
      img.addEventListener("error", () => img.remove(), { once: true });
      link.append(img);
    }
    const copy = document.createElement("span");
    copy.className = "latest-content-copy";
    const kind = document.createElement("span");
    kind.className = "latest-content-type";
    kind.textContent = ["Brand", "Product", "Post", "Page"].includes(entry.type) ? entry.type : "Page";
    const title = document.createElement("strong");
    title.textContent = entry.title;
    copy.append(kind, title);
    const arrow = document.createElement("span");
    arrow.className = "latest-content-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";
    link.append(copy, arrow);
    return link;
  }
  (async function () {
    try {
      const response = await fetch("/assets/latest-content.json", { cache: "no-cache" });
      if (!response.ok) throw new Error("Feed unavailable");
      const data = await response.json();
      if (!Array.isArray(data.pages)) throw new Error("Invalid feed");
      const dated = data.pages.filter(p => p && p.published && Number.isFinite(Date.parse(p.published)));
      dated.sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
      const seen = new Set();
      const cards = [];
      for (const item of dated) {
        if (cards.length === 6) break;
        if (seen.has(item.path)) continue;
        const node = card(item);
        if (node) { cards.push(node); seen.add(item.path); }
      }
      if (cards.length) list.replaceChildren(...cards);
    } catch (_) {
      // Preserve the initial public links if the feed cannot be retrieved.
    }
  })();
})();
