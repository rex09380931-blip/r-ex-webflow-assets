/* R-EX Pre-Order | Delivery details before secure checkout + refined customer copy (EN/AR). v1.2.0
   Adds a delivery form (phone, emirate, city, address) above the invitation's
   "Continue to secure checkout" button, blocks the click until the form is valid,
   and attaches the details to the existing prepare-checkout request.
   The server (rex_preorder_validate_shipping) remains the source of truth. */
(function () {
  "use strict";
  if (window.__rexPreorderCheckout) return;
  window.__rexPreorderCheckout = true;

  var AR = /^\/ar(?:-|\/|$)/.test(location.pathname);
  var EMIRATES = [
    ["Abu Dhabi", "أبوظبي"], ["Dubai", "دبي"], ["Sharjah", "الشارقة"], ["Ajman", "عجمان"],
    ["Umm Al Quwain", "أم القيوين"], ["Ras Al Khaimah", "رأس الخيمة"], ["Fujairah", "الفجيرة"]
  ];
  var T = AR ? {
    title: "تفاصيل التوصيل", phone: "رقم الموبايل", emirate: "الإمارة", choose: "اختر الإمارة",
    city: "المدينة / المنطقة", address: "العنوان (الشارع، المبنى)", apartment: "رقم الشقة / الفيلا (اختياري)",
    note: "التوصيل داخل الإمارات: مجاني للطلبات من 200 درهم فما فوق ولأعضاء المستوى البلاتيني، وغير ذلك 20 درهماً. المبلغ النهائي يظهر بصفحة الدفع.",
    invalid: "رجاءً عبّي رقم موبايل صحيح، والإمارة، والمدينة، والعنوان قبل المتابعة."
  } : {
    title: "Delivery details", phone: "Mobile number", emirate: "Emirate", choose: "Choose emirate",
    city: "City / area", address: "Address (street, building)", apartment: "Apartment / villa (optional)",
    note: "UAE delivery: free on orders of AED 200 or more and for Platinum members; otherwise AED 20. The final amount is shown on the payment page.",
    invalid: "Please enter a valid mobile number, emirate, city and address before continuing."
  };
  var PAY_TEXT = /CONTINUE TO SECURE CHECKOUT|الانتقال إلى الدفع الآمن/;
  var form = null;

  function client() { return window.rexSupabase || (typeof rexSupabase !== "undefined" ? rexSupabase : null); }

  function field(label, input) {
    var wrap = document.createElement("label");
    wrap.style.cssText = "display:block;margin:10px 0;font-size:13px";
    var span = document.createElement("span");
    span.textContent = label;
    span.style.cssText = "display:block;margin-bottom:5px;opacity:.85";
    input.style.cssText = "width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #8c8371;background:#fffdf8;color:#161716;font:14px Arial,Tahoma,sans-serif";
    wrap.append(span, input);
    return wrap;
  }
  function input(name, type, max, auto) {
    var i = document.createElement("input");
    i.name = name; i.type = type; i.maxLength = max; if (auto) i.autocomplete = auto;
    return i;
  }

  function values() {
    var get = function (n) { var el = form.querySelector("[name='" + n + "']"); return el ? el.value.trim() : ""; };
    return { phone: get("phone"), emirate: get("emirate"), city: get("city"), address: get("address"), apartment: get("apartment") };
  }
  function valid(v) {
    var digits = v.phone.replace(/[\s\-()]/g, "");
    return /^\+?[0-9]{7,15}$/.test(digits) && EMIRATES.some(function (e) { return e[0] === v.emirate; }) &&
      v.city.length >= 2 && v.city.length <= 80 && v.address.length >= 5 && v.address.length <= 300 && v.apartment.length <= 120;
  }

  async function prefill() {
    try {
      var sb = client(); if (!sb) return;
      var s = await sb.auth.getSession(); var uid = s && s.data && s.data.session && s.data.session.user && s.data.session.user.id;
      if (!uid) return;
      var r = await sb.from("profiles").select("phone,city").eq("id", uid).maybeSingle();
      if (r.data) {
        var p = form.querySelector("[name='phone']"), c = form.querySelector("[name='city']");
        if (p && !p.value && r.data.phone) p.value = r.data.phone;
        if (c && !c.value && r.data.city) c.value = r.data.city;
      }
    } catch (e) { /* optional */ }
  }

  function build(button) {
    form = document.createElement("div");
    form.id = "rexPreorderDelivery";
    form.style.cssText = "margin:18px 0 6px;padding:16px;border:1px solid rgba(214,189,143,.55);text-align:" + (AR ? "right" : "left");
    form.dir = AR ? "rtl" : "ltr";
    var h = document.createElement("p");
    h.textContent = T.title;
    h.style.cssText = "margin:0 0 6px;font-weight:bold;letter-spacing:1px";
    var select = document.createElement("select");
    select.name = "emirate";
    var first = document.createElement("option"); first.value = ""; first.textContent = T.choose; select.append(first);
    EMIRATES.forEach(function (e) { var o = document.createElement("option"); o.value = e[0]; o.textContent = AR ? e[1] : e[0]; select.append(o); });
    var phone = input("phone", "tel", 20, "tel"); phone.inputMode = "tel"; phone.placeholder = "+971 5X XXX XXXX"; phone.dir = "ltr";
    var note = document.createElement("p");
    note.textContent = T.note;
    note.style.cssText = "margin:10px 0 0;font-size:12px;opacity:.8;line-height:1.7";
    var err = document.createElement("p");
    err.id = "rexPreorderDeliveryError"; err.hidden = true; err.setAttribute("role", "alert");
    err.style.cssText = "margin:8px 0 0;font-size:13px;color:#e8a48f";
    form.append(h, field(T.phone, phone), field(T.emirate, select), field(T.city, input("city", "text", 80, "address-level2")),
      field(T.address, input("address", "text", 300, "street-address")), field(T.apartment, input("apartment", "text", 120)), note, err);
    button.insertAdjacentElement("beforebegin", form);
    prefill();
  }

  function scan() {
    if (form && document.body.contains(form)) return;
    var buttons = document.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      if (!b.disabled && PAY_TEXT.test(b.textContent || "")) { build(b); return; }
    }
  }

  // Block the payment click until delivery details are valid (capture phase runs before the page handler).
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("button") : null;
    if (!b || !form || !PAY_TEXT.test(b.textContent || "")) return;
    var ok = valid(values());
    var err = document.getElementById("rexPreorderDeliveryError");
    if (!ok) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (err) { err.textContent = T.invalid; err.hidden = false; }
      form.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (err) { err.hidden = true; }
  }, true);

  // Attach the delivery details to the prepare-checkout request.
  var nativeFetch = window.fetch.bind(window);
  window.fetch = function (resource, init) {
    try {
      var url = typeof resource === "string" ? resource : (resource && resource.url) || "";
      if (form && /\/functions\/v1\/rex-preorder-invitation(?:\?|$)/.test(url) && init && typeof init.body === "string") {
        var body = JSON.parse(init.body);
        if (body && body.op === "prepare-checkout") {
          var v = values();
          if (form) form.querySelectorAll("input,select").forEach(function (el) { el.disabled = true; });
          body.shipping = v;
          init = Object.assign({}, init, { body: JSON.stringify(body) });
        }
      }
    } catch (e) { /* leave the request untouched */ }
    return nativeFetch(resource, init);
  };


  // v1.1.0: refined, shorter customer-facing copy. Technical notes are hidden; nothing changes server-side.
  var COPY = [
    // reservation submitted
    [/^افتح إيميلك لتأكيد الحجز بالسعر المعروض\./, "تم استلام حجزك. أكّده من الرابط المرسل إلى بريدك — تُثبَّت القطعة عند إتمام الدفع فقط."],
    [/^Check your email to verify your priced reservation\./, "Reservation received. Confirm it from the link in your email — your piece is secured only once payment is completed."],
    [/^افتح إيميلك لتأكيد تسجيل اهتمامك المجاني\./, "تم تسجيل اهتمامك. أكّده من الرابط المرسل إلى بريدك — الحجز لا يضمن القطعة."],
    [/^Check your email for a verification link\./, "Interest received. Confirm it from the link in your email — registering does not guarantee the piece."],
    // email verified
    [/^تم تأكيد بريدك وحجز اهتمامك المجاني\. رقم الحجز: (.+)$/, function (m) { return "تم تأكيد حجزك · رقم الحجز " + m[1] + ". ستصلك دعوة خاصة عند فتح الطلب، وتُثبَّت القطعة عند إتمام الدفع."; }],
    [/^Email verified! Your free reservation is confirmed\. Reference: (.+)$/, function (m) { return "Your reservation is confirmed · Ref. " + m[1] + ". Your private invitation follows when ordering opens; the piece is secured once payment is completed."; }],
    // product card notes
    [/^السعر معروض\. الحجز اليوم بدون دفع/, "احجز الآن بدون دفع. تُثبَّت القطعة عند إتمام الدفع عبر دعوتك الخاصة."],
    [/^Price displayed\. Reservation is free today/, "Reserve now with no payment. Your piece is secured when you complete payment through your private invitation."],
    [/^لا يوجد سعر أو دفع بهذه المرحلة\./, "سجّل اهتمامك مجاناً لتكون أول من يعلم. التسجيل لا يضمن القطعة."],
    [/^No price or payment at this stage\./, "Register your interest for free and be the first to know. Registering does not guarantee the piece."],
    // empty catalogue (was an internal admin sentence)
    [/^لم يتم اختيار أي منتجات PRE-ORDER/, "لا توجد قطع متاحة للحجز حالياً. الإصدار القادم قريباً."],
    [/^No PRE-ORDER products have been selected/, "No pieces are open for reservation right now. The next drop is coming soon."],
    // hero badge
    [/^مجاني · بدون دفع · لا يضمن التوفر$/, "مجاني · بدون دفع · تُثبَّت القطعة عند الدفع"],
    [/^FREE · NO PAYMENT · AVAILABILITY NOT GUARANTEED$/, "FREE · NO PAYMENT · SECURED AT CHECKOUT"],
    // invitation page
    [/^هذه دعوة مخصصة لصاحب الحجز فقط\./, "دعوة خاصة باسمك. سجّل دخولك بنفس البريد لإكمال الطلب."],
    [/^This invitation belongs to one verified reservation\./, "A private invitation in your name. Sign in with the same email to complete your order."],
    [/^تم التحقق من الدعوة\. لا يزال الدفع مغلقاً/, "دعوتك جاهزة. أكمل بيانات التوصيل — تُثبَّت القطعة لك عند إتمام الدفع."],
    [/^Invitation verified\. Payment remains disabled/, "Your invitation is ready. Add your delivery details — the piece is secured for you once payment is completed."],
    [/^الدفع المسبق غير متاح حالياً$/, "الطلب غير متاح حالياً."],
    [/^Pre-order payment is not available yet$/, "Ordering is not open yet."],
    // hidden technical lines
    [/^الكمية لا تُحجز بهذه المعاينة/, null],
    [/^Viewing this invitation does not reserve stock/, null],
    [/^العودة إلى الحجوزات$/, null],
    [/^(Back to reservations|BACK TO RESERVATIONS)$/, null]
  ];
  var HIDE_ROWS = /^(صلاحية الدعوة|Invitation expires)\s*:/;
  var copyBusy = false;
  function polish() {
    if (copyBusy) return; copyBusy = true;
    try {
      var root = document.getElementById("rexPreorderPage") || document.querySelector("main") || document.body;
      var nodes = root.querySelectorAll("p,div,span,a,button,strong,small,h1,h2,h3");
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (el.closest && el.closest("#rexPreorderDelivery")) continue;
        if (el.children.length) {
          if (el.tagName === "P" && el.children.length === 1 && el.firstElementChild.tagName === "STRONG" && HIDE_ROWS.test(el.textContent.trim())) el.style.display = "none";
          continue;
        }
        var text = (el.textContent || "").trim();
        if (!text || el.dataset.rexCopy === text) continue;
        if (el.dataset.rexCopy) { el.style.display = ""; delete el.dataset.rexCopy; } // the page reused this element for new text
        for (var k = 0; k < COPY.length; k++) {
          var m = text.match(COPY[k][0]);
          if (!m) continue;
          var rep = COPY[k][1];
          if (rep === null) { el.style.display = "none"; el.dataset.rexCopy = text; }
          else { var out = typeof rep === "function" ? rep(m) : rep; el.textContent = out; el.dataset.rexCopy = out; }
          break;
        }
      }
    } finally { copyBusy = false; }
  }

  var observer = new MutationObserver(function () { scan(); polish(); });
  function start() { scan(); polish(); observer.observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
