/* R-EX Rewards V2 | Account "My reviews" panel with edit (EN/AR).
   Uses rex_v2_my_reviews() and rex_v2_edit_my_review(); editing never adds points.
   All user text is rendered with textContent. */
(function () {
  "use strict";
  var AR = /^\/ar(?:-|\/|$)/.test(location.pathname);
  var L = AR ? {
    title: "مراجعاتي", empty: "ما في مراجعات بعد.", loading: "جارٍ التحميل…",
    error: "تعذّر التحميل. حاول مرة أخرى.", retry: "إعادة المحاولة", edit: "تعديل",
    save: "حفظ التعديل", cancel: "إلغاء", rating: "التقييم", text: "نص المراجعة",
    saved: "تم حفظ التعديل. ستظهر المراجعة بعد المراجعة من فريقنا. التعديل لا يضيف نقاطاً.",
    disabled: "المراجعات غير متاحة حالياً.", failed: "تعذّر حفظ التعديل.",
    states: { pending: "قيد المراجعة", approved: "منشورة", rejected: "مرفوضة", hidden: "مخفية" },
    product: "منتج"
  } : {
    title: "MY REVIEWS", empty: "No reviews yet.", loading: "Loading…",
    error: "Unable to load. Try again.", retry: "RETRY", edit: "EDIT",
    save: "SAVE CHANGES", cancel: "CANCEL", rating: "Rating", text: "Your review",
    saved: "Review updated. It will appear after moderation. Editing does not add points.",
    disabled: "Reviews are not available yet.", failed: "Unable to save your changes.",
    states: { pending: "Pending moderation", approved: "Published", rejected: "Rejected", hidden: "Hidden" },
    product: "Product"
  };
  var BTN = "border:1px solid currentColor;background:transparent;color:inherit;padding:8px 16px;cursor:pointer;font-size:10px;letter-spacing:1px";
  var BTN_DARK = "background:#111;color:#fff;padding:10px;border:1px solid #111;cursor:pointer";

  function client() { return window.rexSupabase || (typeof rexSupabase !== "undefined" ? rexSupabase : null); }
  function el(tag, text, css) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (css) n.style.cssText = css; return n; }
  function stars(n) { n = Math.max(0, Math.min(5, Number(n) || 0)); return "★".repeat(n) + "☆".repeat(5 - n); }

  function renderRow(sb, item, names) {
    var row = el("article", null, "padding:12px 0;border-bottom:1px solid rgba(128,128,128,.2)");
    var name = el("strong", names[item.product_id] || L.product);
    var meta = el("p", null, "margin:4px 0;font-size:12px");
    var body = el("p", null, "margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere");
    var msg = el("div", null, "font-size:12px;margin-top:6px"); msg.setAttribute("role", "status");
    var editBtn = el("button", L.edit, BTN); editBtn.type = "button";
    function paint() {
      meta.textContent = stars(item.rating) + " · " + (L.states[item.moderation_status] || item.moderation_status || "");
      body.textContent = item.review_text || "";
    }
    paint();

    var form = el("form", null, "display:grid;gap:8px;margin:8px 0"); form.hidden = true;
    var rating = document.createElement("select"); rating.setAttribute("aria-label", L.rating);
    for (var s = 5; s >= 1; s--) { var o = el("option", "★".repeat(s)); o.value = String(s); rating.append(o); }
    var text = document.createElement("textarea"); text.required = true; text.maxLength = 5000; text.rows = 3;
    text.setAttribute("aria-label", L.text); text.placeholder = L.text;
    var actions = el("div", null, "display:flex;gap:8px;flex-wrap:wrap");
    var save = el("button", L.save, BTN_DARK); save.type = "submit";
    var cancel = el("button", L.cancel, BTN); cancel.type = "button";
    actions.append(save, cancel); form.append(rating, text, actions);

    editBtn.addEventListener("click", function () {
      rating.value = String(item.rating || 5); text.value = item.review_text || "";
      msg.textContent = ""; form.hidden = false; editBtn.hidden = true; text.focus();
    });
    cancel.addEventListener("click", function () { form.hidden = true; editBtn.hidden = false; });
    form.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var value = text.value.trim(); if (!value) return;
      save.disabled = true; msg.textContent = "";
      try {
        var res = await sb.rpc("rex_v2_edit_my_review", { p_review: item.id, p_rating: Number(rating.value), p_review_text: value });
        if (res.error) throw res.error;
        if (res.data && res.data.status === "disabled") { msg.textContent = L.disabled; return; }
        if (!res.data || res.data.status !== "updated") throw new Error("Unexpected response");
        item.rating = Number(rating.value); item.review_text = value; item.moderation_status = "pending";
        paint(); form.hidden = true; editBtn.hidden = false; msg.textContent = L.saved;
      } catch (e) {
        console.warn("[R-EX] Edit review:", e); msg.textContent = L.failed;
      } finally { save.disabled = false; }
    });

    row.append(name, meta, body, editBtn, form, msg);
    return row;
  }

  function mount(details) {
    if (details.dataset.rexMyReviews) return;
    details.dataset.rexMyReviews = "1";
    var sb = client(); if (!sb || !sb.rpc) return;
    var block = el("section", null, "margin:12px 0;padding:14px 0;border-top:1px solid rgba(128,128,128,.3)");
    block.className = "rexV2MyReviewsPanel";
    var heading = el("h4", L.title); heading.className = "rex-rewards-level-name";
    var list = el("div", null, "margin-top:6px;font-size:13px"); list.setAttribute("role", "status");
    var retry = el("button", L.retry, BTN); retry.type = "button"; retry.hidden = true;

    async function load() {
      retry.hidden = true; list.textContent = L.loading;
      try {
        var res = await sb.rpc("rex_v2_my_reviews");
        if (res.error) throw res.error;
        var rows = res.data || [];
        list.replaceChildren();
        if (!rows.length) { list.textContent = L.empty; return; }
        var names = {};
        var ids = Array.from(new Set(rows.map(function (r) { return r.product_id; }).filter(Boolean)));
        if (ids.length) {
          try {
            var p = await sb.from("products").select("id,name,name_ar").in("id", ids);
            (p.data || []).forEach(function (x) { names[x.id] = (AR && x.name_ar) ? x.name_ar : x.name; });
          } catch (e) { /* names are optional */ }
        }
        rows.forEach(function (r) { list.append(renderRow(sb, r, names)); });
      } catch (e) {
        console.warn("[R-EX] My reviews:", e); list.textContent = L.error; retry.hidden = false;
      }
    }
    retry.addEventListener("click", load);
    block.append(heading, list, retry);
    details.append(block);
    load();
  }

  function watch() {
    var found = document.getElementById("rexRewardsDetails");
    if (found) { mount(found); return; }
    var obs = new MutationObserver(function () {
      var d = document.getElementById("rexRewardsDetails");
      if (d) { obs.disconnect(); mount(d); }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { obs.disconnect(); }, 30000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch, { once: true });
  else watch();
})();
