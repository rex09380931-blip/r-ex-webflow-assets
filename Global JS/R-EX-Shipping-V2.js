/* R-EX Rewards V2 | Cart + Checkout shipping display (EN/AR). v1.0.0
   Mirrors the server rule in rex_v2_create_pending_order_staged:
   Platinum (elite) ships free; otherwise free when the product value after discounts
   (before cashback) is AED 200 or more, else AED 20. The server remains the source of truth.
   Works on top of the existing page scripts without changing them: it watches the
   total element and adds the shipping amount the page currently omits. */
(function () {
  "use strict";
  if (window.__rexShippingV2) return;
  window.__rexShippingV2 = true;

  var AR = /^\/ar(?:-|\/|$)/.test(location.pathname);
  var THRESHOLD = 200, FEE = 20;
  var tier = null;

  function client() { return window.rexSupabase || (typeof rexSupabase !== "undefined" ? rexSupabase : null); }
  function money(n) { return "AED " + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(text) {
    var m = String(text || "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/g);
    return m ? Number(m[m.length - 1]) : 0;
  }
  var NOTE = AR
    ? "التوصيل مجاني داخل الإمارات للطلبات من 200 درهم فما فوق بعد الخصومات، وأعضاء المستوى البلاتيني يحصلون على توصيل مجاني دائماً. غير ذلك رسوم التوصيل 20 درهماً. يتم تأكيد المبلغ النهائي عند الدفع."
    : "Free UAE delivery on orders of AED 200 or more after discounts; Platinum members always ship free. Otherwise delivery is AED 20. Final charges are verified at checkout.";
  var FREE = AR ? "مجاناً" : "FREE";

  function setup(kind) {
    var totalEl = document.getElementById(kind === "cart" ? "cartTotal" : "checkoutTotal");
    var subEl = document.getElementById(kind === "cart" ? "cartSubtotal" : "checkoutSubtotal");
    if (!totalEl || !subEl || totalEl.dataset.rexShipV2) return false;
    totalEl.dataset.rexShipV2 = "1";
    var root = totalEl.closest("section, aside, form, .cart-summary, .checkout-summary") || document.body;
    var lastWritten = null, busy = false;

    function promoDiscount() {
      var row = root.querySelector("[data-rex-promo-discount]");
      if (!row || row.hidden || row.style.display === "none") return 0;
      var strong = row.querySelector("strong");
      return Math.abs(num(strong ? strong.textContent : ""));
    }

    function apply() {
      if (busy) return;
      var shown = totalEl.textContent;
      if (shown === lastWritten) return;
      busy = true;
      try {
        var pageTotal = num(shown);                  // page total currently excludes shipping
        var subtotal = num(subEl.textContent);
        var discounted = kind === "cart" ? pageTotal : Math.max(0, subtotal - promoDiscount());
        var shipping = (subtotal <= 0 || tier === "elite" || discounted >= THRESHOLD) ? 0 : FEE;
        var out = money(pageTotal + shipping);
        lastWritten = out;
        totalEl.textContent = out;

        var row = root.querySelector("[data-rex-shipping-promotion]");
        if (row) {
          var oldPrice = row.querySelector(".rex-shipping-old-price");
          var price = row.querySelector(".rex-shipping-free-price");
          if (oldPrice) oldPrice.hidden = shipping > 0;
          if (price) price.textContent = shipping > 0 ? money(shipping) : FREE;
        }
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        var node;
        while ((node = walker.nextNode())) {
          if (/complimentary|مجاني|مجانا/i.test(node.nodeValue) && /shipping|delivery|الشحن|التوصيل/i.test(node.nodeValue) && node.nodeValue.length > 40) {
            node.nodeValue = NOTE;
          }
        }
      } finally { busy = false; }
    }

    new MutationObserver(function () { apply(); })
      .observe(root, { childList: true, subtree: true, characterData: true });
    apply();
    window.__rexShippingV2Refresh = function () { lastWritten = null; apply(); };
    return true;
  }

  async function loadTier() {
    try {
      var sb = client(); if (!sb || !sb.auth) return;
      var s = await sb.auth.getSession();
      var uid = s && s.data && s.data.session && s.data.session.user && s.data.session.user.id;
      if (!uid) return;
      var r = await sb.from("loyalty_accounts").select("current_tier").eq("user_id", uid).maybeSingle();
      tier = r && r.data ? r.data.current_tier : null;
      if (window.__rexShippingV2Refresh) window.__rexShippingV2Refresh();
    } catch (e) { /* tier unknown: threshold rule still applies */ }
  }

  function start() {
    var kind = document.getElementById("cartTotal") ? "cart" : (document.getElementById("checkoutTotal") ? "checkout" : null);
    if (!kind) return;
    if (!setup(kind)) {
      var tries = 0, t = setInterval(function () { if (setup(kind) || ++tries > 40) clearInterval(t); }, 250);
    }
    loadTier();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
