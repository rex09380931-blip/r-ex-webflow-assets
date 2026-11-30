/* R-EX Pre-Order | Message on My Orders after returning from Ziina (EN/AR). v1.0.0
   Reads ?preorder_payment=success|cancelled|failed&order=<id> set by rex-preorder-ziina-checkout,
   shows one short message at the top of My Orders, and confirms "paid" from the customer's own order. */
(function () {
  "use strict";
  if (window.__rexPreorderReturn) return;
  window.__rexPreorderReturn = true;

  var params = new URLSearchParams(location.search);
  var state = params.get("preorder_payment");
  var orderId = params.get("order") || "";
  if (!/^(success|cancelled|failed)$/.test(state || "")) return;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) orderId = "";
  var AR = /^\/ar(?:-|\/|$)/.test(location.pathname);
  var T = function (en, ar) { return AR ? ar : en; };

  function client() { return window.rexSupabase || (typeof rexSupabase !== "undefined" ? rexSupabase : null); }

  var box = document.createElement("div");
  box.id = "rexPreorderReturn";
  box.setAttribute("role", "status");
  box.dir = AR ? "rtl" : "ltr";
  box.style.cssText = "margin:0 0 26px;padding:22px 24px;border:1px solid #cdbb94;background:#191c19;color:#f5f2ea;font:14px/1.9 Arial,Tahoma,sans-serif;text-align:" + (AR ? "right" : "left");
  var kicker = document.createElement("p");
  kicker.style.cssText = "margin:0 0 6px;font-size:11px;letter-spacing:2px;color:#c8b58c";
  kicker.textContent = T("R-EX PRE-ORDER", "الطلب المسبق R-EX");
  var title = document.createElement("p");
  title.style.cssText = "margin:0 0 4px;font:20px/1.5 Georgia,Tahoma,serif";
  var body = document.createElement("p");
  body.style.cssText = "margin:0;color:#dcd6cb;font-size:13px";
  box.append(kicker, title, body);

  function set(t, b) { title.textContent = t; body.textContent = b; }

  if (state === "success") {
    set(T("Confirming your payment…", "جارٍ تأكيد دفعتك…"), T("This takes a few seconds.", "يستغرق ذلك بضع ثوانٍ."));
  } else if (state === "cancelled") {
    set(T("Payment not completed", "لم تكتمل عملية الدفع"),
      T("No amount was charged. You can return to your invitation link while your reservation is held to complete the order.",
        "لم يُخصم أي مبلغ. يمكنك العودة إلى رابط الدعوة خلال مدة الحجز لإكمال الطلب."));
  } else {
    set(T("Payment could not be completed", "تعذّر إتمام الدفع"),
      T("No amount was charged. You can try again from your invitation link while your reservation is held.",
        "لم يُخصم أي مبلغ. يمكنك المحاولة مجدداً من رابط الدعوة خلال مدة الحجز."));
  }

  async function confirmPaid(attempt) {
    var sb = client();
    if (!sb || !orderId) { if (attempt < 20) return setTimeout(function () { confirmPaid(attempt + 1); }, 500); return fallback(); }
    try {
      var r = await sb.from("orders").select("order_number,payment_status").eq("id", orderId).maybeSingle();
      var o = r && r.data;
      if (o && o.payment_status === "paid") {
        set(T("Your pre-order is confirmed", "تم تأكيد طلبك المسبق"),
          T("Order " + o.order_number + ". Your piece is now secured — we will email you when it ships.",
            "رقم الطلب " + o.order_number + ". تم تثبيت قطعتك، وسنراسلك عند الشحن."));
        return;
      }
    } catch (e) { /* keep waiting */ }
    if (attempt < 12) setTimeout(function () { confirmPaid(attempt + 1); }, 2500); else fallback();
  }
  function fallback() {
    set(T("Payment received", "تم استلام دفعتك"),
      T("Your confirmation email is on its way. Your order will appear here shortly.",
        "رسالة التأكيد في طريقها إلى بريدك، وسيظهر طلبك هنا خلال لحظات."));
  }

  function mount() {
    var root = document.getElementById("accountOrdersPage") || document.querySelector("main") || document.body;
    var anchor = root.querySelector("h1, h2") || root.firstElementChild;
    if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(box, anchor); else root.prepend(box);
    try { history.replaceState(null, "", location.pathname); } catch (e) { /* ignore */ }
    if (state === "success") confirmPaid(0);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
