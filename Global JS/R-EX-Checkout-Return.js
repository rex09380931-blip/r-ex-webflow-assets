/* R-EX Checkout | Message when a customer returns from Ziina without paying (EN/AR). v1.0.0
   Reads ?payment=cancelled|failed&order=<id> set by ziina-create-payment (cancel_url / failure_url).
   The cart is cleared before the redirect to Ziina, so without this the customer lands on an empty
   checkout. This shows the order's real state (read via RLS from the customer's own order) and offers
   "Complete payment" (same order, same reserved stock) instead of re-creating the cart. */
(function () {
  "use strict";
  if (window.__rexCheckoutReturn) return;
  window.__rexCheckoutReturn = true;

  var params = new URLSearchParams(location.search);
  var state = params.get("payment");
  var orderId = params.get("order") || "";
  if (!/^(cancelled|failed)$/.test(state || "")) return;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) orderId = "";
  var AR = /^\/ar(?:-|\/|$)/.test(location.pathname);
  var T = function (en, ar) { return AR ? ar : en; };
  var API = "https://duokcqcxgveudjtpomho.supabase.co/functions/v1/ziina-create-payment";

  function client() { return window.rexSupabase || (typeof rexSupabase !== "undefined" ? rexSupabase : null); }

  var box = document.createElement("div");
  box.id = "rexCheckoutReturn";
  box.setAttribute("role", "status");
  box.dir = AR ? "rtl" : "ltr";
  box.style.cssText = "margin:0 auto 28px;max-width:1100px;padding:22px 24px;border:1px solid #cdbb94;background:#191c19;color:#f5f2ea;font:14px/1.9 Arial,Tahoma,sans-serif;text-align:" + (AR ? "right" : "left");
  var kicker = document.createElement("p");
  kicker.style.cssText = "margin:0 0 6px;font-size:11px;letter-spacing:2px;color:#c8b58c";
  kicker.textContent = T("R-EX CHECKOUT", "إتمام الطلب R-EX");
  var title = document.createElement("p");
  title.style.cssText = "margin:0 0 4px;font:20px/1.5 Georgia,Tahoma,serif";
  var body = document.createElement("p");
  body.style.cssText = "margin:0;color:#dcd6cb;font-size:13px";
  var actions = document.createElement("div");
  actions.style.cssText = "display:flex;gap:10px;flex-wrap:wrap;margin-top:16px";
  box.append(kicker, title, body, actions);

  function set(t, b) { title.textContent = t; body.textContent = b; }
  function button(label, primary, onClick, href) {
    var el = document.createElement(href ? "a" : "button");
    if (href) el.href = href; else el.type = "button";
    el.textContent = label;
    el.style.cssText = "display:inline-block;padding:11px 18px;font:11px/1.2 Arial,Tahoma,sans-serif;letter-spacing:1.5px;text-decoration:none;cursor:pointer;border:1px solid #c8b58c;" +
      (primary ? "background:#c8b58c;color:#151715" : "background:transparent;color:#f5f2ea");
    if (onClick) el.addEventListener("click", onClick);
    actions.append(el);
    return el;
  }
  var ordersHref = AR ? "/ar-account-orders" : "/account-orders";
  var shopHref = AR ? "/ar-men" : "/men";

  set(state === "cancelled" ? T("Payment not completed", "لم تكتمل عملية الدفع")
                            : T("Payment could not be completed", "تعذّر إتمام الدفع"),
      T("No amount was charged. Checking your order…", "لم يُخصم أي مبلغ. جارٍ التحقق من طلبك…"));

  function mount() {
    if (document.getElementById("rexCheckoutReturn")) return;
    var host = document.getElementById("checkoutPage") || document.querySelector("main") || document.body;
    host.insertBefore(box, host.firstChild);
  }

  function fmtDate(v) {
    try { return new Date(v).toLocaleString(AR ? "ar-AE" : "en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return ""; }
  }

  async function pay(btn) {
    var original = btn.textContent;
    btn.disabled = true; btn.textContent = T("OPENING PAYMENT…", "جارٍ فتح الدفع…");
    try {
      var sb = client();
      var s = await sb.auth.getSession();
      var token = s && s.data && s.data.session && s.data.session.access_token;
      if (!token) throw new Error(T("Please sign in again to continue payment.", "يرجى تسجيل الدخول مجدداً لمتابعة الدفع."));
      var r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ orderId: orderId, locale: AR ? "ar" : "en" }) });
      var j = await r.json().catch(function () { return {}; });
      var url = j.redirectUrl || j.redirect_url;
      if (!r.ok || !url) throw new Error(j.error || T("Could not open payment.", "تعذّر فتح صفحة الدفع."));
      location.href = url;
    } catch (e) {
      btn.disabled = false; btn.textContent = original;
      body.textContent = (e && e.message) || T("Could not open payment.", "تعذّر فتح صفحة الدفع.");
    }
  }

  async function load() {
    var sb = client();
    if (!orderId || !sb || !sb.from) {
      body.textContent = T("No amount was charged. You can find your order in My Orders.", "لم يُخصم أي مبلغ. يمكنك متابعة طلبك من صفحة طلباتي.");
      button(T("MY ORDERS", "طلباتي"), true, null, ordersHref);
      return;
    }
    try {
      await sb.auth.getSession();
      var res = await sb.from("orders").select("order_number,payment_status,expires_at").eq("id", orderId).maybeSingle();
      var o = res && res.data;
      if (!o) {
        body.textContent = T("No amount was charged. Sign in to see your order in My Orders.", "لم يُخصم أي مبلغ. سجّل الدخول لمتابعة طلبك من صفحة طلباتي.");
        button(T("MY ORDERS", "طلباتي"), true, null, ordersHref);
        return;
      }
      var st = String(o.payment_status || "").toLowerCase();
      var live = st === "pending" && (!o.expires_at || new Date(o.expires_at).getTime() > Date.now());
      if (st === "paid") {
        set(T("Payment received", "تم استلام الدفع"), T("Order " + o.order_number + " is paid.", "تم دفع الطلب " + o.order_number + "."));
        button(T("VIEW ORDER", "عرض الطلب"), true, null, ordersHref);
      } else if (live) {
        body.textContent = T(
          "No amount was charged. Order " + o.order_number + " and its items are reserved for you until " + fmtDate(o.expires_at) + ".",
          "لم يُخصم أي مبلغ. الطلب " + o.order_number + " ومنتجاته محجوزة لك حتى " + fmtDate(o.expires_at) + ".");
        var b = button(T("COMPLETE PAYMENT", "إكمال الدفع"), true, function () { pay(b); });
        button(T("MY ORDERS", "طلباتي"), false, null, ordersHref);
      } else {
        set(T("Order no longer available", "الطلب لم يعد متاحاً"),
          T("No amount was charged. The reservation for order " + o.order_number + " has ended. You can shop again anytime.",
            "لم يُخصم أي مبلغ. انتهت مدة حجز الطلب " + o.order_number + ". يمكنك التسوق مجدداً في أي وقت."));
        button(T("CONTINUE SHOPPING", "متابعة التسوق"), true, null, shopHref);
      }
    } catch (e) {
      console.warn("[R-EX] Checkout return:", e);
      body.textContent = T("No amount was charged. You can find your order in My Orders.", "لم يُخصم أي مبلغ. يمكنك متابعة طلبك من صفحة طلباتي.");
      button(T("MY ORDERS", "طلباتي"), true, null, ordersHref);
    }
  }

  function start() {
    mount();
    var tries = 0;
    (function wait() {
      var sb = client();
      if (sb && sb.auth) { load(); return; }
      if (++tries > 40) { load(); return; }
      setTimeout(wait, 150);
    })();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
})();
