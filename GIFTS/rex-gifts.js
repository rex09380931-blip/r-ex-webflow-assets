/* R-EX Gifts v1.0.3 — customer + admin gift experience.
   Approved for production 2026-12-10 (r-exllc.com + webflow.io staging).
   Depends on the global `rexSupabase` client already loaded by the site. */
(() => {
  "use strict";
  const host = location.hostname;
  if (!(host.endsWith(".webflow.io") || host === "r-exllc.com" || host === "www.r-exllc.com" || window.REX_GIFTS_LIVE === true)) return;
  if (window.__rexGiftsV1) return; window.__rexGiftsV1 = true;

  const path = location.pathname.replace(/\/+$/, "") || "/";
  const AR = /^\/ar(-|$)/.test(path);
  const T = AR ? {
    gift: "هدية مجانية", free: "هدية مجانية", title: "هداياك من R-EX", qty: "الكمية",
    note: "تُضاف الهدية تلقائياً إلى طلبك عند تأكيد الدفع، حسب التوفر. لا تُحتسب ضمن قيمة الطلب.",
    reserved: "محجوزة لطلبك", delivered: "تم التسليم", inOrder: "هدية ضمن هذا الطلب",
    types: { welcome: "هدية الترحيب", birthday: "هدية عيد الميلاد", gold_upgrade: "هدية المستوى الذهبي", platinum_upgrade: "هدية المستوى البلاتيني" }
  } : {
    gift: "Complimentary gift", free: "Complimentary", title: "Your R-EX gifts", qty: "Qty",
    note: "Added to your order automatically once payment is confirmed, subject to availability. Not part of your order value.",
    reserved: "Reserved for your order", delivered: "Delivered", inOrder: "Included with this order",
    types: { welcome: "Welcome gift", birthday: "Birthday gift", gold_upgrade: "Gold level gift", platinum_upgrade: "Platinum level gift" }
  };

  const css = `
  .rexg{margin:18px 0;padding:18px;border:1px solid #d9cfbf;background:linear-gradient(180deg,#fbf8f2,#f6f1e8);color:#171715;box-sizing:border-box;position:relative}
  .rexg *{box-sizing:border-box}
  .rexg-h{display:flex;align-items:center;gap:10px;margin:0 0 14px;font:600 10px/1.2 "DM Sans",Montserrat,Arial,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#8a7553}
  .rexg-h:before{content:"";width:18px;height:1px;background:#C3A482}
  [dir=rtl] .rexg-h,.rexg[dir=rtl] .rexg-h{letter-spacing:0;font-family:"IBM Plex Sans Arabic",Arial,sans-serif;font-size:12px}
  .rexg-row{display:grid;grid-template-columns:76px 1fr auto;gap:14px;align-items:center;padding:12px 0;border-top:1px solid rgba(195,164,130,.35)}
  .rexg-row:first-of-type{border-top:0}
  .rexg-img{width:76px;height:76px;background:#efe8dc center/cover no-repeat;border:1px solid #e3d9ca}
  .rexg-tag{display:inline-block;margin-bottom:5px;font:600 9px/1 "DM Sans",Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#8a7553}
  .rexg[dir=rtl] .rexg-tag{letter-spacing:0;font:600 11px/1.3 "IBM Plex Sans Arabic",Arial,sans-serif}
  .rexg-name{display:block;font:500 22px/1.2 "Cormorant Garamond",Cardo,Georgia,serif;letter-spacing:.02em;color:#171715}
  .rexg[dir=rtl] .rexg-name{font:700 17px/1.5 Amiri,"IBM Plex Sans Arabic",serif;font-style:normal}
  .rexg-desc{margin:5px 0 0;font:400 12px/1.5 "DM Sans",Arial,sans-serif;color:#5f5a52}
  .rexg[dir=rtl] .rexg-desc{font-family:"IBM Plex Sans Arabic",Arial,sans-serif}
  .rexg-price{text-align:end;font:600 11px/1.4 "DM Sans",Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#171715;white-space:nowrap}
  .rexg-zero{display:block;color:#9b9488;font-weight:400;letter-spacing:.04em;margin-top:3px}
  .rexg-status{display:block;margin-top:4px;color:#8a7553;letter-spacing:.08em}
  .rexg-note{margin:12px 0 0;font:400 11px/1.55 "DM Sans",Arial,sans-serif;color:#6f685d}
  .rexg[dir=rtl] .rexg-note,.rexg[dir=rtl] .rexg-price{font-family:"IBM Plex Sans Arabic",Arial,sans-serif;letter-spacing:0}
  #rexCartGifts{display:none!important}
  @media(max-width:520px){.rexg-row{grid-template-columns:60px 1fr;}.rexg-img{width:60px;height:60px}.rexg-price{grid-column:2;text-align:start}}
  `;
  const style = document.createElement("style"); style.textContent = css; document.head.append(style);

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const money = v => (AR ? "AED " : "AED ") + Number(v || 0).toFixed(2);
  const nameOf = g => (AR ? g.name_ar : g.name_en) || g.name_en || g.name_ar || T.types[g.gift_type] || g.gift_type;
  const descOf = g => { const d = ((AR ? g.description_ar : g.description_en) || "").trim(); return d && d.toLowerCase() !== String(nameOf(g)).trim().toLowerCase() ? d : ""; };
  const safeImg = u => typeof u === "string" && u.startsWith("https://duokcqcxgveudjtpomho.supabase.co/storage/v1/object/public/rex-gift-images/") ? u : "";

  function giftBlock(gifts, opts = {}) {
    const box = el("section", "rexg"); box.dir = AR ? "rtl" : "ltr"; box.dataset.rexGifts = opts.key || "1";
    box.append(el("p", "rexg-h", opts.title || T.title));
    for (const g of gifts) {
      const row = el("div", "rexg-row");
      const img = el("div", "rexg-img"); const src = safeImg(g.image_url);
      if (src) { img.style.backgroundImage = `url("${src}")`; img.setAttribute("role", "img"); img.setAttribute("aria-label", nameOf(g)); }
      const mid = el("div");
      mid.append(el("span", "rexg-tag", T.types[g.gift_type] || T.gift), el("strong", "rexg-name", nameOf(g)));
      if (descOf(g)) mid.append(el("p", "rexg-desc", descOf(g)));
      const price = el("div", "rexg-price");
      price.append(document.createTextNode(T.free), el("span", "rexg-zero", money(0)));
      if (opts.showQty) price.append(el("span", "rexg-status", `${T.qty} ${g.quantity || 1}`));
      if (g.status) price.append(el("span", "rexg-status", g.status === "delivered" ? T.delivered : T.reserved));
      row.append(img, mid, price); box.append(row);
    }
    if (opts.note !== false) box.append(el("p", "rexg-note", opts.note || T.note));
    return box;
  }

  function waitForClient(cb, tries = 0) {
    if (typeof rexSupabase !== "undefined" && rexSupabase?.rpc) return cb();
    if (tries < 80) setTimeout(() => waitForClient(cb, tries + 1), 150);
  }
  async function signedIn() { try { const { data } = await rexSupabase.auth.getUser(); return !!data?.user; } catch { return false; } }
  const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
  const parseMoney = t => Number(String(t || "").replace(/[^0-9.\-]/g, "")) || 0;

  /* ---------- Cart ---------- */
  function cartNet() {
    const cart = readJSON("rexCart", []); if (!Array.isArray(cart) || !cart.length) return 0;
    const sub = cart.reduce((s, i) => s + Number(i.price || 0) * Math.max(1, Number(i.quantity || 1)), 0);
    const promo = readJSON("rexAppliedPromo", null);
    return Math.max(0, sub - Math.min(sub, Number(promo?.discount_amount || 0)));
  }
  let cartSeq = 0;
  async function renderCartGifts(anchor, netFn, key) {
    const seq = ++cartSeq;
    const old = document.querySelector(`[data-rex-gifts="${key}"]`);
    if (!(await signedIn())) { old?.remove(); return; }
    const { data, error } = await rexSupabase.rpc("rex_v2_my_cart_gift_details");
    if (seq !== cartSeq) return;
    const net = netFn();
    const list = error ? [] : (data || []).filter(g => g.gift_type !== "welcome" || net >= 250);
    document.querySelector(`[data-rex-gifts="${key}"]`)?.remove();
    if (!list.length || net <= 0) return;
    anchor().after(giftBlock(list, { key }));
  }
  function initCart() {
    const run = () => {
      const panel = document.getElementById("rexCartGifts");
      const anchor = () => document.getElementById("rexCartGifts") || document.querySelector(".cart-items, #cartItems");
      if (!anchor()) return;
      renderCartGifts(anchor, cartNet, "cart");
      if (panel && !panel.__rexObs) { panel.__rexObs = new MutationObserver(() => renderCartGifts(anchor, cartNet, "cart")); panel.__rexObs.observe(panel, { childList: true, attributes: true }); }
    };
    let n = 0; const iv = setInterval(() => { if (document.getElementById("rexCartGifts") || ++n > 40) { clearInterval(iv); run(); } }, 250);
    window.addEventListener("storage", e => { if (e.key === "rexCart" || e.key === "rexAppliedPromo") run(); });
  }

  /* ---------- Checkout ---------- */
  function initCheckout() {
    const items = document.getElementById("checkoutSummaryItems"); const total = document.getElementById("checkoutTotal");
    if (!items || !total) return;
    const go = () => renderCartGifts(() => document.getElementById("checkoutSummaryItems"), () => parseMoney(document.getElementById("checkoutTotal")?.textContent), "checkout");
    let t; const debounced = () => { clearTimeout(t); t = setTimeout(go, 250); };
    new MutationObserver(debounced).observe(total, { childList: true, characterData: true, subtree: true });
    go();
  }

  /* ---------- Order confirmation ---------- */
  function initSuccess() {
    const orderId = (new URLSearchParams(location.search).get("order") || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) return;
    let tries = 0;
    const tick = async () => {
      tries++;
      const paid = document.querySelector('[data-payment-state="paid"]');
      if (paid && (await signedIn())) {
        const { data } = await rexSupabase.rpc("rex_v2_my_order_gifts", { p_order: orderId });
        if (data && data.length) {
          document.querySelector('[data-rex-gifts="success"]')?.remove();
          const anchor = document.querySelector('[data-rex-success-shipping]') || document.querySelector(".order-success-details");
          anchor?.after(giftBlock(data, { key: "success", title: T.inOrder, note: false, showQty: true }));
          return;
        }
      }
      if (tries < 12) setTimeout(tick, paid ? 2500 : 1200);
    };
    tick();
  }

  /* ---------- My orders ---------- */
  function initOrders() {
    let gifts = null;
    const apply = () => {
      if (!gifts) return;
      document.querySelectorAll(".account-order-card[data-rex-order-id]").forEach(card => {
        const list = gifts.filter(g => g.order_id === card.dataset.rexOrderId);
        if (!list.length || card.querySelector('[data-rex-gifts="order"]')) return;
        const target = card.querySelector(".account-order-items") || card.querySelector(".account-order-details") || card;
        target.after ? target.after(giftBlock(list, { key: "order", title: T.inOrder, note: false, showQty: true })) : target.append(giftBlock(list, { key: "order" }));
      });
    };
    (async () => {
      if (!(await signedIn())) return;
      const { data } = await rexSupabase.rpc("rex_v2_my_order_gifts", { p_order: null });
      gifts = data || []; apply();
    })();
    let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(apply, 200); }).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- Admin ---------- */
  const TYPE_EN = { welcome: "Welcome", birthday: "Birthday", gold_upgrade: "Gold level-up", platinum_upgrade: "Platinum level-up" };
  const BUCKET = "rex-gift-images";
  function adminCss() {
    const s = document.createElement("style"); s.textContent = `
    #rexGiftStudio{--gs-ink:var(--ac-ink,#1c1d19);--gs-panel:var(--ac-panel,#fffcf7);--gs-paper:var(--ac-paper,#f5f2ed);--gs-line:var(--ac-line,#d9d1c6);--gs-muted:var(--ac-muted,#766f66);--gs-gold:var(--ac-gold,#aa8b64);--gs-green:var(--ac-green,#32574a);--gs-red:var(--ac-red,#a64f43);
      margin:0 0 36px;padding:clamp(18px,3vw,34px);border:1px solid var(--gs-line);background:var(--gs-panel);color:var(--gs-ink);font-family:var(--rex-sans,'DM Sans',Montserrat,Arial,sans-serif)}
    #rexGiftStudio *{box-sizing:border-box}
    .gs-away{display:none!important}
    #rexGiftStudio.gs-on{display:block!important}
    #rexGiftStudio .gs-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:18px;padding-bottom:22px;border-bottom:1px solid var(--gs-line)}
    #rexGiftStudio .gs-eyebrow{margin:0 0 8px;font-size:11px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:var(--gs-gold)}
    #rexGiftStudio h2{margin:0;font:400 clamp(28px,3vw,38px)/1.05 var(--rex-serif,'Cormorant Garamond',Georgia,serif);letter-spacing:0;text-transform:none}
    #rexGiftStudio .gs-sub{margin:8px 0 0;max-width:620px;color:var(--gs-muted);font-size:13px;line-height:1.6}
    #rexGiftStudio button{min-height:42px;padding:0 18px;border:1px solid var(--gs-ink);background:var(--gs-ink);color:#fff;font:600 11px/1 inherit;letter-spacing:.16em;text-transform:uppercase;cursor:pointer;transition:opacity .2s}
    #rexGiftStudio button:hover{opacity:.85}
    #rexGiftStudio button.gs-ghost{background:transparent;color:var(--gs-ink);border-color:var(--gs-line)}
    #rexGiftStudio button.gs-link{min-height:auto;padding:0;border:0;background:none;color:var(--gs-ink);text-decoration:underline;text-underline-offset:4px;letter-spacing:.12em}
    #rexGiftStudio button.gs-link.danger{color:var(--gs-red)}
    #rexGiftStudio button:disabled{opacity:.45;cursor:wait}
    #rexGiftStudio .gs-slots{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:24px 0}
    #rexGiftStudio .gs-slot{display:flex;flex-direction:column;border:1px solid var(--gs-line);background:#fff;min-width:0}
    #rexGiftStudio .gs-slot.is-empty{background:var(--gs-paper);border-style:dashed}
    #rexGiftStudio .gs-slot-img{aspect-ratio:4/3;background:#efe9df center/cover no-repeat;position:relative}
    #rexGiftStudio .gs-slot-img span{position:absolute;inset:auto 10px 10px auto;padding:4px 8px;background:rgba(28,29,25,.82);color:#fff;font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase}
    #rexGiftStudio .gs-slot-img span.warn{background:var(--gs-red)}
    #rexGiftStudio .gs-slot-body{padding:14px;display:grid;gap:5px;flex:1}
    #rexGiftStudio .gs-type{font-size:10px;font-weight:600;letter-spacing:.2em;text-transform:uppercase;color:var(--gs-gold)}
    #rexGiftStudio .gs-name{font:500 19px/1.2 var(--rex-serif,'Cormorant Garamond',Georgia,serif);overflow-wrap:anywhere}
    #rexGiftStudio .gs-ar{font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif;font-size:13px;color:var(--gs-muted)}
    #rexGiftStudio .gs-meta{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:6px;font-size:12px;color:var(--gs-muted)}
    #rexGiftStudio .gs-meta b{color:var(--gs-ink);font-weight:600}
    #rexGiftStudio .gs-slot-actions{display:flex;gap:18px;padding:0 14px 14px}
    #rexGiftStudio .gs-empty{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:12px;padding:22px 16px;flex:1;color:var(--gs-muted);font-size:13px}
    #rexGiftStudio .gs-tag{display:inline-block;margin-inline-start:6px;padding:2px 6px;border:1px solid currentColor;font-size:9px;letter-spacing:.14em;vertical-align:middle}
    #rexGiftStudio .gs-tag.test{color:#a36a12}
    #rexGiftStudio .gs-tag.off{color:var(--gs-muted)}
    #rexGiftStudio .gs-tag.on{color:var(--gs-green)}
    #rexGiftStudio .gs-list-h{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:30px 0 8px}
    #rexGiftStudio .gs-list-h h3,#rexGiftStudio .gs-cost h3{margin:0;font-size:11px;font-weight:600;letter-spacing:.2em;text-transform:uppercase}
    #rexGiftStudio .gs-list-h label{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--gs-muted)}
    #rexGiftStudio .gs-row{display:grid;grid-template-columns:56px minmax(0,1.6fr) repeat(3,minmax(0,.7fr)) auto;gap:14px;align-items:center;padding:12px 0;border-top:1px solid var(--gs-line);font-size:13px}
    #rexGiftStudio .gs-row.is-off{opacity:.6}
    #rexGiftStudio .gs-thumb{width:56px;height:56px;background:#efe9df center/cover no-repeat;border:1px solid var(--gs-line)}
    #rexGiftStudio .gs-row small{display:block;color:var(--gs-muted);font-size:11px}
    #rexGiftStudio .gs-row .gs-acts{display:flex;gap:16px;justify-content:flex-end}
    #rexGiftStudio .gs-msg{min-height:20px;margin:12px 0 0;font-size:13px;color:var(--gs-red)}
    #rexGiftStudio .gs-msg.ok{color:var(--gs-green)}
    #rexGiftStudio form{display:grid;grid-template-columns:220px minmax(0,1fr);gap:24px;margin:24px 0;padding:24px;background:var(--gs-paper);border:1px solid var(--gs-line)}
    #rexGiftStudio .gs-form-title{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center}
    #rexGiftStudio .gs-form-title strong{font:500 24px/1.1 var(--rex-serif,'Cormorant Garamond',Georgia,serif)}
    #rexGiftStudio .gs-media{display:grid;gap:10px;align-content:start}
    #rexGiftStudio .gs-preview{aspect-ratio:1/1;background:#efe9df center/cover no-repeat;border:1px solid var(--gs-line);display:flex;align-items:center;justify-content:center;color:var(--gs-muted);font-size:11px;letter-spacing:.12em;text-transform:uppercase}
    #rexGiftStudio .gs-file{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;min-height:40px;border:1px solid var(--gs-ink);font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;background:#fff}
    #rexGiftStudio .gs-file input{position:absolute;inset:0;opacity:0;cursor:pointer}
    #rexGiftStudio .gs-hint{font-size:11px;color:var(--gs-muted);line-height:1.5}
    #rexGiftStudio .gs-fields{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px;align-content:start}
    #rexGiftStudio .gs-fields .full{grid-column:1/-1}
    #rexGiftStudio .gs-fields label{display:grid;gap:6px;font-size:10px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--gs-muted)}
    #rexGiftStudio .gs-fields label[dir=rtl]{letter-spacing:0;font-size:12px;font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif}
    #rexGiftStudio input:not([type=checkbox]):not([type=file]),#rexGiftStudio select,#rexGiftStudio textarea{width:100%;min-height:42px;padding:10px 12px;border:1px solid var(--gs-line);background:#fff;color:var(--gs-ink);font:400 14px/1.4 inherit;letter-spacing:0;text-transform:none;border-radius:0}
    #rexGiftStudio textarea{min-height:76px;resize:vertical}
    #rexGiftStudio input:focus,#rexGiftStudio select:focus,#rexGiftStudio textarea:focus{outline:none;border-color:var(--gs-ink)}
    #rexGiftStudio .gs-check{display:flex!important;align-items:center;gap:10px;font-size:13px!important;letter-spacing:0!important;text-transform:none!important;color:var(--gs-ink)!important;font-weight:500!important}
    #rexGiftStudio .gs-check input{width:18px;height:18px;accent-color:var(--gs-green)}
    #rexGiftStudio .gs-form-actions{grid-column:1/-1;display:flex;gap:12px;padding-top:16px;border-top:1px solid var(--gs-line)}
    #rexGiftStudio .gs-cost{margin-top:30px;padding-top:20px;border-top:1px solid var(--gs-line)}
    #rexGiftStudio .gs-cost-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:14px}
    #rexGiftStudio .gs-kpi{padding:14px;border:1px solid var(--gs-line);background:#fff}
    #rexGiftStudio .gs-kpi span{display:block;font-size:10px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--gs-muted)}
    #rexGiftStudio .gs-kpi strong{display:block;margin-top:8px;font:500 22px/1 var(--rex-serif,'Cormorant Garamond',Georgia,serif)}
    #rexGiftStudio .gs-kpi small{display:block;margin-top:6px;font-size:11px;color:var(--gs-muted)}
    .rex-admin-gifts{font-family:var(--rex-sans,'DM Sans',Arial,sans-serif);margin-top:14px;padding:14px;border:1px solid #d9c8ad;background:#fbf7ef}
    .rex-admin-gifts strong.t{display:block;margin-bottom:8px;font-size:10px;font-weight:600;letter-spacing:.18em;color:#8a7553}
    .rex-admin-gift{display:grid;grid-template-columns:54px 1fr;gap:12px;align-items:center;padding:6px 0}
    .rex-admin-gift .i{width:54px;height:54px;background:#efe8dc center/cover no-repeat;border:1px solid #e0d6c6}
    .rex-admin-gift small{display:block;color:#6b665e;font-size:11px}
    .rex-admin-pack{margin-top:10px;padding:9px 12px;background:#1c1d19;color:#fff;font-size:11px;font-weight:600;letter-spacing:.08em}
    @media(max-width:1100px){#rexGiftStudio .gs-slots,#rexGiftStudio .gs-cost-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:760px){#rexGiftStudio form{grid-template-columns:1fr}#rexGiftStudio .gs-fields{grid-template-columns:1fr}#rexGiftStudio .gs-row{grid-template-columns:48px 1fr auto}#rexGiftStudio .gs-row .gs-col{display:none}#rexGiftStudio .gs-thumb{width:48px;height:48px}}
    @media(max-width:480px){#rexGiftStudio .gs-slots,#rexGiftStudio .gs-cost-grid{grid-template-columns:1fr}}
    `; document.head.append(s);
  }
  function giftLine(g, withCost) {
    const row = el("div", "rex-admin-gift"); const i = el("div", "i"); const src = safeImg(g.image_url); if (src) i.style.backgroundImage = `url("${src}")`;
    const b = el("div"); b.append(el("b", null, `${g.quantity || 1} × ${g.name_en || g.internal_name}`), el("small", null, `${g.name_ar || ""} · ${TYPE_EN[g.gift_type]} · entitlement ${g.entitlement_key}`));
    const st = el("small", null, `Status: ${g.status}${g.release_reason ? " (" + g.release_reason.replace(/_/g, " ") + ")" : ""} · AED 0.00 to customer${withCost ? " · cost AED " + Number(g.unit_cost).toFixed(2) : ""}${g.is_test ? " · TEST" : ""}`);
    b.append(st); row.append(i, b); return row;
  }
  function initAdminOrders() {
    let byNumber = new Map(); let loaded = false;
    let interval = null, generation = 0, loading = false, reconcileTimer, renderTimer;
    const pageAuthorized = () => document.getElementById("adminPage")?.dataset.rexAdminAuthorized === "true";
    const clearGiftRows = () => document.querySelectorAll(".rex-admin-gifts").forEach(box => box.remove());
    const stop = () => {
      generation++; loading = false; loaded = false; byNumber = new Map();
      if (interval !== null) { clearInterval(interval); interval = null; }
      clearGiftRows();
    };
    // Browser gating only avoids unnecessary reads. RLS remains the security boundary.
    const authorized = async () => {
      if (!pageAuthorized()) return false;
      const { data, error } = await rexSupabase.auth.getSession();
      if (error || !data?.session) return false;
      const assurance = await rexSupabase.auth.mfa.getAuthenticatorAssuranceLevel();
      return !assurance.error && assurance.data?.currentLevel === "aal2" && pageAuthorized();
    };
    const load = async () => {
      if (loading) return;
      const run = generation; loading = true;
      try {
        const allowed = await authorized();
        if (run !== generation) return;
        if (!allowed) { stop(); return; }
        const { data, error } = await rexSupabase.from("order_gift_snapshots").select("order_id,gift_type,entitlement_key,internal_name,name_en,name_ar,image_url,quantity,unit_cost,status,release_reason,is_test,orders(order_number)").order("reserved_at", { ascending: false }).limit(1000);
        if (run !== generation || !pageAuthorized()) return;
        if (error) { if (error.code === "42501" || error.code === "PGRST301") stop(); return; }
        byNumber = new Map();
        for (const g of data || []) { const k = g.orders?.order_number || g.order_id; if (!byNumber.has(k)) byNumber.set(k, []); byNumber.get(k).push(g); }
        loaded = true; apply();
      } catch (_) {
        if (run === generation) stop();
      } finally {
        if (run === generation) loading = false;
      }
    };
    const apply = () => {
      if (!loaded || !pageAuthorized()) return;
      document.querySelectorAll(".admin-order-card").forEach(card => {
        const num = card.querySelector(".admin-order-number")?.textContent.trim(); const list = byNumber.get(num) || [];
        const sig = list.map(g => g.status).join(",");
        const prev = card.querySelector(".rex-admin-gifts");
        if (!list.length) { prev?.remove(); return; }
        if (prev && prev.dataset.sig === sig) return; prev?.remove();
        const box = el("div", "rex-admin-gifts"); box.dataset.sig = sig; box.append(el("strong", "t", "COMPLIMENTARY GIFTS (NOT INVOICED)"));
        list.forEach(g => box.append(giftLine(g, true)));
        const toPack = list.filter(g => g.status === "reserved");
        if (toPack.length) box.append(el("div", "rex-admin-pack", "PACK WITH THIS ORDER (FREE GIFT): " + toPack.map(g => `${g.quantity} × ${g.name_en || g.internal_name}`).join(", ")));
        (card.querySelector(".admin-order-items") || card.querySelector(".admin-order-details") || card).after(box);
      });
    };
    const reconcile = async () => {
      if (!pageAuthorized()) { stop(); return; }
      if (interval !== null) return;
      const run = generation;
      try {
        const allowed = await authorized();
        if (run !== generation || interval !== null) return;
        if (!allowed) { stop(); return; }
        interval = setInterval(load, 60000);
        load();
      } catch (_) { if (run === generation) stop(); }
    };
    const schedule = () => { clearTimeout(reconcileTimer); reconcileTimer = setTimeout(reconcile, 0); };
    new MutationObserver(() => {
      clearTimeout(renderTimer); renderTimer = setTimeout(apply, 250);
    }).observe(document.body, { childList: true, subtree: true });
    new MutationObserver(() => {
      if (!pageAuthorized()) stop();
      else schedule();
    }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["data-rex-admin-authorized"] });
    rexSupabase.auth.onAuthStateChange((event, session) => {
      // Never call async auth methods from inside the auth callback.
      stop(); clearTimeout(reconcileTimer);
      if (event !== "SIGNED_OUT" && session) schedule();
    });
    schedule();
  }

  function initGiftStudio() {
    const page = document.getElementById("adminPage");
    const TYPES = ["welcome", "birthday", "gold_upgrade", "platinum_upgrade"];
    const hideOldInventoryTab = () => {
      document.querySelectorAll("#rexLoyaltyV2Management .rex-loyalty-tab").forEach(b => {
        if (/^\s*Gift Inventory/i.test(b.textContent)) { b.hidden = true; if (b.getAttribute("aria-pressed") === "true") [...b.parentNode.children].find(x => !x.hidden)?.click(); }
      });
    };
    const mount = () => {
      hideOldInventoryTab();
      const panel = page?.querySelector('[data-admin-panel="loyalty"]');
      if (!panel || page.dataset.rexAdminAuthorized !== "true" || document.getElementById("rexGiftStudio")) return;
      const root = el("section"); root.id = "rexGiftStudio";
      const head = el("div", "gs-head"); const ht = el("div");
      ht.append(el("p", "gs-eyebrow", "R-EX Rewards"), el("h2", null, "Gift Studio"),
        el("p", "gs-sub", "One gift per reward type. Free to the customer, never counted in sales, points or cashback. Cost is recorded per order."));
      const add = el("button", null, "Add gift"); head.append(ht, add);
      const msg = el("p", "gs-msg"); const formSlot = el("div"); const slots = el("div", "gs-slots");
      const listH = el("div", "gs-list-h"); const chkL = el("label"); const chk = el("input"); chk.type = "checkbox"; chkL.append(chk, document.createTextNode("Show archived"));
      listH.append(el("h3", null, "All gifts"), chkL);
      const list = el("div"); const cost = el("div", "gs-cost");
      root.append(head, msg, formSlot, slots, listH, list, cost);
      root.classList.add("gs-away");
      panel.append(root);
      const say = (t, ok) => { msg.textContent = t || ""; msg.className = "gs-msg" + (ok ? " ok" : ""); };

      const load = async () => {
        const { data, error } = await rexSupabase.from("loyalty_gift_inventory").select("*").order("created_at");
        if (error) { say("Could not load gifts. Refresh the page."); return; }
        const all = data || [];
        slots.replaceChildren(...TYPES.map(t => slot(t, all.filter(g => g.gift_type === t && !g.archived_at))));
        list.replaceChildren();
        const rows = all.filter(g => chk.checked || !g.archived_at);
        if (!rows.length) list.append(el("p", "gs-sub", "No gifts yet."));
        rows.forEach(g => list.append(row(g)));
        loadCost();
      };
      function slot(type, gifts) {
        const live = gifts.filter(g => !g.is_test);
        const g = live.find(x => x.is_active && x.stock_quantity > 0) || live.find(x => x.is_active) || live[0] || gifts[0];
        const box = el("article", "gs-slot" + (g ? "" : " is-empty"));
        if (!g) {
          const e = el("div", "gs-empty"); e.append(el("span", "gs-type", TYPE_EN[type]), el("span", null, "No gift set for this reward."));
          const b = el("button", "gs-ghost", "Add " + TYPE_EN[type].toLowerCase() + " gift"); b.onclick = () => openForm(null, type); e.append(b); box.append(e); return box;
        }
        const img = el("div", "gs-slot-img"); if (safeImg(g.image_url)) img.style.backgroundImage = `url("${g.image_url}")`;
        const badge = !g.is_active ? ["Inactive", "warn"] : g.stock_quantity <= 0 ? ["Out of stock", "warn"] : g.stock_quantity <= 3 ? [`Low · ${g.stock_quantity} left`, "warn"] : [`${g.stock_quantity} in stock`, ""];
        img.append(el("span", badge[1], badge[0]));
        const b = el("div", "gs-slot-body"); const t = el("span", "gs-type", TYPE_EN[type]); if (g.is_test) t.append(el("span", "gs-tag test", "TEST"));
        const ar = el("span", "gs-ar", g.name_ar || "Arabic name missing"); ar.dir = "rtl";
        const meta = el("div", "gs-meta"); meta.append(el("span"), el("span")); meta.children[0].append("Stock ", el("b", null, String(g.stock_quantity))); meta.children[1].append("Cost ", el("b", null, "AED " + Number(g.unit_cost).toFixed(2)));
        b.append(t, el("span", "gs-name", g.name_en || g.name), ar, meta);
        const a = el("div", "gs-slot-actions"); const e = el("button", "gs-link", "Edit"); e.onclick = () => openForm(g); a.append(e);
        box.append(img, b, a); return box;
      }
      function row(g) {
        const r = el("div", "gs-row" + (g.is_active && !g.archived_at ? "" : " is-off"));
        const th = el("div", "gs-thumb"); if (safeImg(g.image_url)) th.style.backgroundImage = `url("${g.image_url}")`;
        const n = el("div"); const nm = el("span", null, g.name_en || g.name);
        nm.append(el("span", "gs-tag " + (g.archived_at ? "off" : g.is_active ? "on" : "off"), g.archived_at ? "ARCHIVED" : g.is_active ? "ACTIVE" : "INACTIVE"));
        if (g.is_test) nm.append(el("span", "gs-tag test", "TEST"));
        n.append(nm, el("small", null, `${TYPE_EN[g.gift_type]} · ${g.name}`));
        const c1 = el("div", "gs-col"); c1.append(el("small", null, "Stock"), document.createTextNode(String(g.stock_quantity)));
        const c2 = el("div", "gs-col"); c2.append(el("small", null, "Unit cost"), document.createTextNode("AED " + Number(g.unit_cost).toFixed(2)));
        const c3 = el("div", "gs-col"); c3.append(el("small", null, "Updated"), document.createTextNode((d => isNaN(d) ? "—" : d.toLocaleDateString("en-GB"))(new Date(g.updated_at || g.created_at))));
        const acts = el("div", "gs-acts");
        if (!g.archived_at) {
          const e = el("button", "gs-link", "Edit"); e.onclick = () => openForm(g);
          const d = el("button", "gs-link danger", "Delete"); d.onclick = () => remove(g, d); acts.append(e, d);
        }
        r.append(th, n, c1, c2, c3, acts); return r;
      }
      async function remove(g, btn) {
        if (!confirm(`Delete "${g.name_en || g.name}"?\n\nIf it was ever reserved or delivered with an order, it will be archived instead so order history stays intact.`)) return;
        btn.disabled = true; const { data, error } = await rexSupabase.rpc("rex_v2_admin_delete_gift", { p_id: g.id });
        if (error) { say("Delete failed: " + error.message); btn.disabled = false; return; }
        if (data?.result === "deleted" && data.image_path) await rexSupabase.storage.from(BUCKET).remove([data.image_path]);
        say(data?.result === "archived" ? "Archived — this gift is linked to past orders." : "Gift deleted.", true); load();
      }
      const loadCost = async () => {
        const now = new Date(); const from = new Date(now.getFullYear(), now.getMonth(), 1);
        const { data, error } = await rexSupabase.rpc("rex_v2_admin_gift_cost_summary", { p_from: from.toISOString(), p_to: new Date(now.getTime() + 864e5).toISOString(), p_include_test: false });
        cost.replaceChildren(el("h3", null, "Gift cost · " + now.toLocaleString("en-GB", { month: "long", year: "numeric" })));
        if (error) { cost.append(el("p", "gs-sub", "Unavailable.")); return; }
        const grid = el("div", "gs-cost-grid");
        TYPES.forEach(t => {
          const r = (data || []).find(x => x.gift_type === t) || { delivered_count: 0, delivered_cost: 0, reserved_count: 0 };
          const k = el("div", "gs-kpi"); k.append(el("span", null, TYPE_EN[t]), el("strong", null, "AED " + Number(r.delivered_cost).toFixed(2)), el("small", null, `${r.delivered_count} delivered · ${r.reserved_count} to pack`)); grid.append(k);
        });
        cost.append(grid);
      };
      function openForm(g, presetType) {
        formSlot.replaceChildren(); say("");
        const f = el("form"); const title = el("div", "gs-form-title");
        title.append(el("strong", null, g ? "Edit gift" : "New gift"), el("span", "gs-type", g ? TYPE_EN[g.gift_type] + (g.is_test ? " · TEST" : "") : ""));
        const media = el("div", "gs-media"); const prev = el("div", "gs-preview", "No image");
        const fileL = el("label", "gs-file", "Upload image"); const file = el("input"); file.type = "file"; file.accept = "image/jpeg,image/png,image/webp"; fileL.append(file);
        const rm = el("button", "gs-link danger", "Remove image"); rm.type = "button";
        media.append(prev, fileL, rm, el("p", "gs-hint", "Square JPG, PNG or WebP, up to 5 MB. Shown to customers in cart, checkout and their orders."));
        const fields = el("div", "gs-fields");
        const field = (label, type = "text", val = "", cls = null, attrs = {}) => {
          const l = el("label", cls, label); const i = type === "textarea" ? el("textarea") : el("input"); if (type !== "textarea") i.type = type;
          i.value = val ?? ""; Object.assign(i, attrs); if (attrs.dir) l.dir = attrs.dir; l.append(i); fields.append(l); return i;
        };
        let type = null, pool = null;
        if (!g) {
          const l = el("label", null, "Reward type"); type = el("select"); TYPES.forEach(k => { const o = el("option", null, TYPE_EN[k]); o.value = k; type.append(o); }); if (presetType) type.value = presetType; l.append(type); fields.append(l);
          const l2 = el("label", null, "Stock pool"); pool = el("select"); [["false", "Live — real customers"], ["true", "Test — test-lane orders only"]].forEach(([v, t]) => { const o = el("option", null, t); o.value = v; pool.append(o); }); l2.append(pool); fields.append(l2);
        }
        const nEn = field("Customer name · English", "text", g?.name_en, null, { maxLength: 120, required: true });
        const nAr = field("اسم الهدية · عربي", "text", g?.name_ar, null, { maxLength: 120, dir: "rtl", required: true });
        const dEn = field("Description · English (optional)", "textarea", g?.description_en, null, { maxLength: 600 });
        const dAr = field("الوصف · عربي (اختياري)", "textarea", g?.description_ar, null, { maxLength: 600, dir: "rtl" });
        const stock = field("Stock", "number", g?.stock_quantity ?? 0, null, { min: 0, step: 1, required: true });
        const costI = field("Unit cost (AED)", "number", g?.unit_cost ?? 0, null, { min: 0, step: "0.01", required: true });
        const internal = field("Internal reference (admin only)", "text", g?.name, "full", { maxLength: 120, placeholder: "e.g. Welcome pouch · batch Dec 2026" });
        const actL = el("label", "full gs-check"); const act = el("input"); act.type = "checkbox"; act.checked = g ? !!g.is_active : true; actL.append(act, document.createTextNode("Active — offer to eligible customers while in stock")); fields.append(actL);
        let imgPath = g?.image_path || null, imgUrl = g?.image_url || null, pending = null;
        const show = u => { prev.style.backgroundImage = u ? `url("${u}")` : "none"; prev.textContent = u ? "" : "No image"; rm.hidden = !u; };
        show(imgUrl);
        file.onchange = () => { const fl = file.files[0]; if (!fl) return; if (!/^image\/(jpeg|png|webp)$/.test(fl.type) || fl.size > 5242880) { say("Use a JPG, PNG or WebP under 5 MB."); file.value = ""; return; } pending = fl; show(URL.createObjectURL(fl)); };
        rm.onclick = () => { pending = null; imgPath = null; imgUrl = null; file.value = ""; show(null); };
        const acts = el("div", "gs-form-actions"); const save = el("button", null, "Save gift"); save.type = "submit"; const cancel = el("button", "gs-ghost", "Cancel"); cancel.type = "button"; cancel.onclick = () => formSlot.replaceChildren();
        acts.append(save, cancel);
        f.append(title, media, fields, acts);
        f.onsubmit = async ev => {
          ev.preventDefault(); say(""); save.disabled = true;
          try {
            if (pending) {
              const gt = g?.gift_type || type.value; const ext = pending.type === "image/png" ? "png" : pending.type === "image/webp" ? "webp" : "jpg";
              const p = `gifts/${gt}/${crypto.randomUUID()}.${ext}`;
              const up = await rexSupabase.storage.from(BUCKET).upload(p, pending, { contentType: pending.type, upsert: false, cacheControl: "31536000" });
              if (up.error) throw new Error("Image upload failed: " + up.error.message);
              imgPath = p; imgUrl = rexSupabase.storage.from(BUCKET).getPublicUrl(p).data.publicUrl; pending = null;
            }
            const payload = { name: internal.value.trim() || nEn.value.trim(), stock_quantity: Number(stock.value), unit_cost: Number(costI.value), is_active: act.checked,
              name_en: nEn.value, name_ar: nAr.value, description_en: dEn.value, description_ar: dAr.value, image_path: imgPath, image_url: imgUrl };
            if (g) payload.expected_stock = g.stock_quantity; else { payload.gift_type = type.value; payload.is_test = pool.value === "true"; }
            const { error } = await rexSupabase.rpc("rex_v2_admin_save_gift", { p_id: g?.id || null, p: payload });
            if (error) throw new Error(error.message);
            formSlot.replaceChildren(); say("Gift saved.", true); load();
          } catch (e) { say(e.message || "Save failed."); } finally { save.disabled = false; }
        };
        formSlot.append(f); f.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      add.onclick = () => openForm(null); chk.onchange = load;
      load();
    };
    const KEY = "rexGiftStudioTab";
    const setStudio = on => {
      const studio = document.getElementById("rexGiftStudio"); if (!studio) return;
      const view = studio.parentElement; const bar = view.querySelector(":scope > .rexl-tabs");
      try { localStorage.setItem(KEY, on ? "1" : "0"); } catch {}
      [...view.children].forEach(c => {
        if (c === studio || c === bar || c.classList.contains("admin-section-header")) return;
        c.classList.toggle("gs-away", on);
      });
      studio.classList.toggle("gs-away", !on); studio.classList.toggle("gs-on", on);
      if (on) studio.classList.remove("rexl-hide");
      bar?.querySelectorAll(".rexl-tab").forEach(t => t.setAttribute("aria-selected", String(on ? t.dataset.gs === "1" : t.dataset.gs !== "1" && t.getAttribute("aria-selected") === "true")));
    };
    const ensureTab = () => {
      const studio = document.getElementById("rexGiftStudio"); if (!studio) return;
      const bar = studio.parentElement.querySelector(":scope > .rexl-tabs");
      if (!bar) { studio.classList.remove("gs-away"); return; }
      if (bar.querySelector('[data-gs="1"]')) return;
      bar.querySelectorAll(".rexl-tab").forEach(t => { if (!t.__gs) { t.__gs = 1; t.addEventListener("click", () => setStudio(false), true); } });
      const b = document.createElement("button"); b.type = "button"; b.className = "rexl-tab"; b.setAttribute("role", "tab"); b.dataset.gs = "1"; b.textContent = "Gift Studio";
      b.addEventListener("click", () => setStudio(true));
      bar.append(b);
      let on = false; try { on = localStorage.getItem(KEY) === "1"; } catch {}
      setStudio(on);
    };
    const tick = () => { mount(); ensureTab(); };
    new MutationObserver(tick).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-rex-admin-authorized"] });
    tick();
  }

  waitForClient(() => {
    if (path === "/cart" || path === "/ar-cart") initCart();
    else if (path === "/checkout" || path === "/ar-checkout") initCheckout();
    else if (path === "/order-success" || path === "/ar-order-success") initSuccess();
    else if (path === "/account-orders" || path === "/ar-account-orders") initOrders();
    else if (path === "/admin") { adminCss(); initGiftStudio(); initAdminOrders(); }
  });
})();
