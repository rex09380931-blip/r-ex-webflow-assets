/* R-EX Rewards V2 | Account "My reviews" panel with edit + notifications with read state (EN/AR). v1.2.0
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
    states: { pending: "قيد المراجعة", published: "منشورة", approved: "منشورة", rejected: "غير منشورة", hidden: "غير منشورة" },
    product: "منتج"
  } : {
    title: "MY REVIEWS", empty: "No reviews yet.", loading: "Loading…",
    error: "Unable to load. Try again.", retry: "RETRY", edit: "EDIT",
    save: "SAVE CHANGES", cancel: "CANCEL", rating: "Rating", text: "Your review",
    saved: "Review updated. It will appear after moderation. Editing does not add points.",
    disabled: "Reviews are not available yet.", failed: "Unable to save your changes.",
    states: { pending: "Pending moderation", published: "Published", approved: "Published", rejected: "Not published", hidden: "Not published" },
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

  /* Notifications with read state: replaces the original panel's list (kept hidden, not removed). */
  var N = AR ? {
    title: "الإشعارات", empty: "لا توجد إشعارات بعد.", loading: "جارٍ التحميل…",
    error: "تعذّر تحميل الإشعارات.", retry: "إعادة المحاولة", fresh: "جديد", newCount: function (n) { return n + " جديد"; }
  } : {
    title: "NOTIFICATIONS", empty: "No notifications yet.", loading: "Loading…",
    error: "Unable to load notifications.", retry: "RETRY", fresh: "NEW", newCount: function (n) { return n + " NEW"; }
  };
  function mountNotifications(details) {
    if (details.dataset.rexNotifReadState) return;
    var sb = client(); if (!sb || !sb.rpc) return;
    details.dataset.rexNotifReadState = "1";
    var old = details.querySelector(".rexV2NotificationPanel");
    var block = el("section", null, "margin:12px 0;padding:14px 0;border-top:1px solid rgba(128,128,128,.3)");
    block.className = "rexV2NotificationPanelV2";
    var heading = el("h4", N.title); heading.className = "rex-rewards-level-name";
    var badge = el("span", null, "margin-inline-start:8px;padding:2px 7px;background:#111;color:#fff;font-size:9px;letter-spacing:1px");
    badge.hidden = true; heading.append(badge);
    var list = el("div", null, "margin-top:6px;font-size:13px"); list.setAttribute("role", "status");
    var retry = el("button", N.retry, BTN); retry.type = "button"; retry.hidden = true;
    block.append(heading, list, retry);
    if (old) { old.style.display = "none"; old.after(block); } else details.append(block);
    var unread = [];
    var fmt = new Intl.DateTimeFormat(AR ? "ar-AE" : "en-GB", { dateStyle: "medium", timeZone: "Asia/Dubai", numberingSystem: "latn" });

    async function markRead() {
      if (!unread.length || details.hidden) return;
      var ids = unread.slice(); unread = [];
      try {
        var res = await sb.rpc("rex_v2_mark_my_notifications_read", { p_ids: ids });
        if (res.error) throw res.error;
        badge.hidden = true;
      } catch (e) { unread = ids.concat(unread); console.warn("[R-EX] Mark notifications read:", e); }
    }
    async function load() {
      retry.hidden = true; list.textContent = N.loading;
      try {
        var res = await sb.rpc("rex_v2_my_notifications", { p_language: AR ? "ar" : "en" });
        if (res.error) throw res.error;
        var rows = res.data || [];
        list.replaceChildren();
        if (!rows.length) { list.textContent = N.empty; return; }
        unread = rows.filter(function (r) { return !r.read_at; }).map(function (r) { return r.id; });
        badge.textContent = N.newCount(unread.length); badge.hidden = !unread.length;
        rows.forEach(function (item) {
          var row = el("article", null, "padding:12px 0;border-bottom:1px solid rgba(128,128,128,.2)");
          var title = el("strong", item.subject);
          if (!item.read_at) {
            var tag = el("span", N.fresh, "margin-inline-start:8px;font-size:9px;letter-spacing:1px;border:1px solid currentColor;padding:1px 5px");
            title.append(tag);
          }
          var body = el("p", item.body, "margin:4px 0");
          var date = el("small", fmt.format(new Date(item.created_at)));
          row.append(title, body, date); list.append(row);
        });
        markRead();
      } catch (e) { console.warn("[R-EX] Notifications:", e); list.textContent = N.error; retry.hidden = false; }
    }
    retry.addEventListener("click", load);
    new MutationObserver(function () { if (!details.hidden) markRead(); }).observe(details, { attributes: true, attributeFilter: ["hidden"] });
    load();
  }

  /* Membership validity + renewal progress under the Rewards card; saves the page language for emails. */
  var TIERS = AR ? { member: "كلاسيك", matt: "فضي", matt_vip: "ذهبي", elite: "بلاتيني" } : { member: "CLASSIC", matt: "SILVER", matt_vip: "GOLD", elite: "PLATINUM" };
  function fmtNum(n) { return Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 }); }
  function fmtDate(v) { try { return new Intl.DateTimeFormat(AR ? "ar-AE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dubai", numberingSystem: "latn" }).format(new Date(v)); } catch (e) { return ""; } }
  async function mountMembership() {
    var sb = client(); if (!sb || !sb.rpc) return;
    var card = document.getElementById("rexRewardsToggle");
    if (!card || document.getElementById("rexMembershipStatus")) return;
    try { await sb.rpc("rex_v2_set_my_language", { p_language: AR ? "ar" : "en" }); } catch (e) { /* language save is best effort */ }
    var r; try { r = await sb.rpc("rex_v2_my_membership"); } catch (e) { return; }
    if (!r || r.error || !r.data || document.getElementById("rexMembershipStatus")) return;
    var m = r.data, name = TIERS[m.tier] || m.tier, text;
    if (m.tier === "member" || !m.tier_expires_at) {
      text = AR ? "مستوى كلاسيك بلا تاريخ انتهاء. النقاط الفعّالة هي المكتسبة خلال آخر 12 شهراً." : "Classic membership has no expiry date. Active points are those earned in the last 12 months.";
    } else if (m.renewal_on_track) {
      text = AR ? ("مستواك " + name + " صالح حتى " + fmtDate(m.tier_expires_at) + ". لديك " + fmtNum(m.active_points) + " نقطة فعّالة من " + fmtNum(m.renewal_points_required) + " مطلوبة للتجديد — أنت على المسار الصحيح.")
                : ("Your " + name + " level is valid until " + fmtDate(m.tier_expires_at) + ". You have " + fmtNum(m.active_points) + " of the " + fmtNum(m.renewal_points_required) + " active points needed to renew — you are on track.");
    } else {
      text = AR ? ("مستواك " + name + " صالح حتى " + fmtDate(m.tier_expires_at) + ". للتجديد تحتاج " + fmtNum(m.renewal_points_required) + " نقطة فعّالة من آخر 12 شهراً؛ لديك " + fmtNum(m.active_points) + " (ينقصك " + fmtNum(m.renewal_points_missing) + ").")
                : ("Your " + name + " level is valid until " + fmtDate(m.tier_expires_at) + ". To renew, you need " + fmtNum(m.renewal_points_required) + " active points from the last 12 months; you have " + fmtNum(m.active_points) + " (" + fmtNum(m.renewal_points_missing) + " more needed).");
    }
    var box = el("p", text, "margin:12px 0 0;padding:12px 14px;border:1px solid #d3c8ba;background:#f2eee6;color:#3a362f;font-size:12px;line-height:1.7");
    box.id = "rexMembershipStatus"; box.setAttribute("role", "status");
    var history = document.getElementById("rexPointsHistoryToggle");
    if (history && history.parentNode) history.parentNode.insertBefore(box, history); else card.after(box);
  }

  function mountAll(details) { mount(details); mountNotifications(details); mountMembership(); }

  function watch() {
    var found = document.getElementById("rexRewardsDetails");
    if (found) { mountAll(found); return; }
    var obs = new MutationObserver(function () {
      var d = document.getElementById("rexRewardsDetails");
      if (d) { obs.disconnect(); mountAll(d); }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { obs.disconnect(); }, 30000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch, { once: true });
  else watch();
})();
