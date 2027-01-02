#!/usr/bin/env python3
"""Refresh the public homepage content feed. No third-party dependencies.

New public .html pages are discovered from the tracked site on every content push.
Existing pages keep their original discovery date; public pages already dated by
sitemap or article metadata can seed the feed. Private utilities, redirects and
noindex templates never appear. Only actual same-site images may be used.
"""
import datetime as dt
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse, unquote

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "assets/latest-content.json"
ORIGIN = "https://free360.in"
PUBLIC_DIRS = {"brands", "products", "blog", "blogs", "posts", "articles", "news", "pages", "offers", "collections", "guides"}
BLOCKED = {"index", "brands", "about", "contact", "cart", "login", "dashboard",
           "track-order", "privacy-policy", "shipping-policy", "refund-policy", "model-category",
           "terms", "terms-and-conditions", "admin-chat"}
PRIVATE = re.compile(r"(?:^|[-_/])(?:admin|account|auth|checkout|login|dashboard|otp|test|preview|private|internal|template|templates|draft|policy)(?:$|[-_/])", re.I)
BRAND_LOGOS = {"apple": "apple-header.svg", "oppo": "oppo-header.svg", "vivo": "vivo-header.svg",
               "oneplus": "oneplus-header.svg", "motorola": "motorola-header.svg", "pixel": "google.svg"}

class Metadata(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta = {}
        self.title = []
        self.heading = []
        self.images = []
        self.in_title = False
        self.in_heading = False
        self.heading_done = False
        self.refresh = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title":
            self.in_title = True
        if tag == "h1" and not self.heading_done:
            self.in_heading = True
        if tag == "meta":
            if a.get("http-equiv", "").lower() == "refresh":
                self.refresh = True
            key = (a.get("property") or a.get("name") or "").lower()
            if key:
                self.meta[key] = a.get("content") or ""
        if tag == "img" and a.get("src"):
            self.images.append(a["src"])

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "h1" and self.in_heading:
            self.in_heading = False
            self.heading_done = True

    def handle_data(self, data):
        if self.in_title:
            self.title.append(data)
        if self.in_heading:
            self.heading.append(data)

def date_key(value):
    if not value:
        return ""
    try:
        stamp = dt.datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=dt.timezone.utc)
        return stamp.astimezone(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    except (ValueError, AttributeError):
        return ""

def sitemap_dates():
    out = {}
    try:
        xml = ET.parse(ROOT / "sitemap.xml")
        for node in xml.findall(".//{*}url"):
            loc = urlparse(node.findtext("{*}loc", default=""))
            if loc.hostname != "free360.in":
                continue
            path = unquote(loc.path).strip("/")
            if not path.endswith(".html"):
                path += ".html"
            out[path] = date_key(node.findtext("{*}lastmod", default=""))
    except (OSError, ET.ParseError):
        pass
    return out

def local_image(value, page):
    if not value:
        return ""
    u = urlparse(urljoin(ORIGIN + "/" + page, value))
    name = unquote(u.path)
    if u.scheme != "https" or u.netloc != "free360.in" or not name.startswith("/assets/"):
        return ""
    f = (ROOT / name.lstrip("/")).resolve()
    if not f.is_relative_to(ROOT / "assets") or not f.is_file() or f.suffix.lower() not in {".svg", ".png", ".jpg", ".jpeg", ".webp", ".avif"}:
        return ""
    return u.path

def page_record(path):
    p = Path(path)
    if not path.endswith(".html") or p.stem in BLOCKED or PRIVATE.search(path[:-5]):
        return None
    if len(p.parts) > 1 and p.parts[0] not in PUBLIC_DIRS:
        return None
    f = ROOT / path
    if not f.is_file():
        return None
    meta = Metadata()
    meta.feed(f.read_text(encoding="utf-8", errors="replace"))
    if meta.refresh or "noindex" in (meta.meta.get("robots", "") + " " + meta.meta.get("googlebot", "")).lower():
        return None
    title = meta.meta.get("og:title") or "".join(meta.heading) or "".join(meta.title)
    title = re.sub(r"\s*\|\s*FREE360\s*$", "", title, flags=re.I)
    title = re.sub(r"\s+", " ", title).strip()
    if not title:
        return None
    folder = p.parts[0] if len(p.parts) > 1 else ""
    kind = "Product" if folder == "products" else "Brand" if folder == "brands" else "Post" if folder in {"blog", "blogs", "posts", "articles", "news", "guides"} else "Page"
    image = local_image(meta.meta.get("og:image") or meta.meta.get("twitter:image"), path)
    if not image and kind == "Brand":
        logo = BRAND_LOGOS.get(p.stem, p.stem + ".svg")
        for name in [logo, p.stem + ".png", p.stem + ".webp"]:
            image = local_image("/assets/brand-logos/" + name, path)
            if image:
                break
    if not image:
        for value in meta.images:
            candidate = local_image(value, path)
            if candidate and (candidate.startswith("/assets/products/") or kind in {"Post", "Page"} and not candidate.startswith(("/assets/brand-logos/", "/assets/fonts/"))):
                image = candidate
                break
    published = date_key(meta.meta.get("article:published_time") or meta.meta.get("datepublished"))
    return {"path": "/" + path, "title": title, "type": kind, "image": image, "published": published}

def main():
    old = {}
    if DEST.is_file():
        old = {p["path"]: p for p in json.loads(DEST.read_text())["pages"]}
    first_run = not DEST.exists()
    sitemap = sitemap_dates()
    commit_date = date_key(subprocess.check_output(["git", "show", "-s", "--format=%cI", "HEAD"], cwd=ROOT, text=True).strip())
    paths = subprocess.check_output(["git", "ls-files", "-z", "--", "*.html"], cwd=ROOT).decode().split("\0")
    pages = []
    for path in sorted(set(filter(None, paths))):
        record = page_record(path)
        if not record:
            continue
        key = record["path"]
        # A new page must enter the feed even if it has not yet been added to the sitemap.
        record["published"] = record["published"] or old.get(key, {}).get("published") or sitemap.get(path) or (commit_date if not first_run and key not in old else "")
        pages.append(record)
    # Dates are for ranking only. Old undated pages are tracked, not falsely called new.
    pages.sort(key=lambda p: (p["published"], p["path"]), reverse=True)
    DEST.write_text(json.dumps({"pages": pages}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(pages)} public pages tracked; {sum(bool(p['published']) for p in pages)} dated pages.")

if __name__ == "__main__":
    main()
