/* R-EX Rewards V2 | Star ratings on product cards and the product page (EN/AR). v1.0.0
   Reads public.rex_v2_product_rating_summary() (published reviews only; empty while the
   reviews flag is off). Shows nothing for products with no published reviews.
   Cards are matched by data-sku; the product page by ?sku=. */
(function () {
  "use strict";
  if (window.__rexProductStars) return;
  window.__rexProductStars = true;

  var AR = /^\/ar(?:-|\/|$)/.test(location.pathname);
  var ratings = null, observer = null, scheduled = false;

  function client() { return window.rexSupabase || (typeof rexSupabase !== "undefined" ? rexSupabase : null); }

  function css() {
    if (document.getElementById("rexStarsCss")) return;
    var s = document.createElement("style");
    s.id = "rexStarsCss";
    s.textContent =
      ".rex-stars{display:flex;align-items:center;gap:6px;margin:4px 0 2px;font-size:13px;line-height:1;color:inherit}" +
      ".rex-stars-icons{position:relative;display:inline-block;letter-spacing:1px;white-space:nowrap}" +
      ".rex-stars-icons .rex-stars-empty{opacity:.25}" +
      ".rex-stars-icons .rex-stars-fill{position:absolute;top:0;inset-inline-start:0;overflow:hidden;white-space:nowrap}" +
      ".rex-stars-meta{font-size:12px;opacity:.75}" +
      ".rex-stars--page{font-size:16px;margin:8px 0;cursor:pointer;background:none;border:0;padding:0;font-family:inherit}" +
      ".rex-stars--page .rex-stars-meta{font-size:13px;text-decoration:underline;text-underline-offset:3px}";
    document.head.appendChild(s);
  }

  function build(r, page) {
    var el = document.createElement(page ? "button" : "p");
    if (page) el.type = "button";
    el.className = "rex-stars" + (page ? " rex-stars--page" : "");
    el.dataset.rexStars = "1";
    var avg = Number(r.avg_rating), n = Number(r.review_count);
    var label = AR
      ? "التقييم " + avg.toFixed(1) + " من 5، " + n + (n === 1 ? " تقييم" : " تقييمات")
      : "Rated " + avg.toFixed(1) + " out of 5, " + n + (n === 1 ? " review" : " reviews");
    el.setAttribute("aria-label", label);
    var icons = document.createElement("span");
    icons.className = "rex-stars-icons";
    icons.setAttribute("aria-hidden", "true");
    var empty = document.createElement("span"); empty.className = "rex-stars-empty"; empty.textContent = "★★★★★";
    var fill = document.createElement("span"); fill.className = "rex-stars-fill"; fill.textContent = "★★★★★";
    fill.style.width = Math.max(0, Math.min(100, (avg / 5) * 100)) + "%";
    icons.append(empty, fill);
    var meta = document.createElement("span");
    meta.className = "rex-stars-meta";
    meta.setAttribute("aria-hidden", "true");
    meta.textContent = avg.toFixed(1) + " (" + n + ")";
    el.append(icons, meta);
    if (page) {
      el.addEventListener("click", function () {
        var target = document.querySelector(".rex-v2-product-reviews");
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    return el;
  }

  function key(sku) { return String(sku || "").trim().toUpperCase(); }

  function decorateCards() {
    var cards = document.querySelectorAll(".men-product-card[data-sku], .product-card[data-sku]");
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var r = ratings.get(key(card.dataset.sku));
      var existing = card.querySelector("[data-rex-stars]");
      if (!r) { if (existing) existing.remove(); continue; }
      if (existing) continue;
      var anchor = card.querySelector(".men-product-name, .product-title, .product-name, h3, h4");
      var price = card.querySelector("[class*='price']");
      if (anchor && anchor.parentElement) anchor.insertAdjacentElement("afterend", build(r, false));
      else if (price && price.parentElement) price.insertAdjacentElement("beforebegin", build(r, false));
    }
  }

  function decoratePage() {
    var name = document.getElementById("productName");
    if (!name) return;
    var sku = new URLSearchParams(location.search).get("sku");
    var r = sku ? ratings.get(key(sku)) : null;
    var existing = document.querySelector("[data-rex-stars].rex-stars--page");
    if (!r) { if (existing) existing.remove(); return; }
    if (!existing) name.insertAdjacentElement("afterend", build(r, true));
  }

  function run() {
    scheduled = false;
    if (!ratings || !ratings.size) return;
    if (observer) observer.disconnect();
    try { decorateCards(); decoratePage(); } catch (e) { console.warn("[R-EX] stars:", e); }
    if (observer) observer.observe(document.body, { childList: true, subtree: true });
  }
  function schedule() { if (!scheduled) { scheduled = true; requestAnimationFrame(run); } }

  async function load(attempt) {
    var sb = client();
    if (!sb || !sb.rpc) { if (attempt < 40) setTimeout(function () { load(attempt + 1); }, 250); return; }
    try {
      var res = await sb.rpc("rex_v2_product_rating_summary");
      if (res.error) throw res.error;
      ratings = new Map();
      (res.data || []).forEach(function (r) { if (Number(r.review_count) > 0) ratings.set(key(r.sku), r); });
      if (!ratings.size) return;
      css();
      observer = new MutationObserver(schedule);
      run();
    } catch (e) { console.warn("[R-EX] stars:", e); }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { load(0); });
  else load(0);
})();
