/* R-EX Gifts v1.0.1 — customer + admin gift experience.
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
    #rexGiftStudio{margin-top:32px;padding:24px;border:1px solid #d5cec4;background:#fffdf9;color:#262621;font:13px/1.5 Arial,sans-serif}
    #rexGiftStudio h2{margin:0 0 4px;font-size:20px;letter-spacing:.06em}
    #rexGiftStudio .gs-sub{margin:0 0 18px;color:#6b665e;font-size:12px}
    #rexGiftStudio .gs-bar label{display:flex;align-items:center;gap:6px;font-size:12px}
    #rexGiftStudio .gs-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:16px}
    #rexGiftStudio button{padding:10px 14px;border:1px solid #242621;background:#242621;color:#fff;font:600 11px Arial;letter-spacing:.08em;cursor:pointer}
    #rexGiftStudio button.gs-ghost{background:transparent;color:#242621}
    #rexGiftStudio button.gs-danger{background:transparent;color:#8b2c22;border-color:#8b2c22}
    #rexGiftStudio button:disabled{opacity:.5;cursor:wait}
    #rexGiftStudio .gs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
    #rexGiftStudio .gs-card{border:1px solid #e0d8cc;background:#fff;display:flex;flex-direction:column}
    #rexGiftStudio .gs-card.is-off{opacity:.62}
    #rexGiftStudio .gs-img{aspect-ratio:1/1;background:#f1ede6 center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#9a948a;font-size:11px}
    #rexGiftStudio .gs-body{padding:12px;display:grid;gap:4px}
    #rexGiftStudio .gs-pill{display:inline-block;padding:2px 7px;margin-inline-end:5px;border:1px solid #cfc6b9;font-size:10px;text-transform:uppercase;letter-spacing:.06em}
    #rexGiftStudio .gs-pill.test{border-color:#b7791f;color:#b7791f}
    #rexGiftStudio .gs-pill.low{border-color:#8b2c22;color:#8b2c22}
    #rexGiftStudio .gs-actions{display:flex;gap:8px;padding:0 12px 12px}
    #rexGiftStudio form{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:18px;margin:0 0 18px;background:#f5f2ed;border:1px solid #d5cec4}
    #rexGiftStudio form .full{grid-column:1/-1}
    #rexGiftStudio label{display:grid;gap:5px;font-size:12px;font-weight:600}
    #rexGiftStudio input:not([type=checkbox]):not([type=file]),#rexGiftStudio select,#rexGiftStudio textarea{width:100%;padding:9px;border:1px solid #c9c1b7;background:#fff;color:#222;box-sizing:border-box;font:13px Arial}
    #rexGiftStudio textarea{min-height:64px;resize:vertical}
    #rexGiftStudio label:has(>input[type=checkbox]){display:flex;align-items:center;gap:8px}
    #rexGiftStudio .gs-tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    #rexGiftStudio .gs-preview{width:140px;height:140px;background:#efe8dc center/cover no-repeat;border:1px solid #ddd3c4}
    #rexGiftStudio .gs-msg{min-height:18px;color:#8b2c22;font-size:12px}
    #rexGiftStudio .gs-cost{margin-top:22px;border-top:1px solid #e0d8cc;padding-top:14px}
    #rexGiftStudio table{width:100%;border-collapse:collapse;font-size:12px}
    #rexGiftStudio td,#rexGiftStudio th{padding:8px;border-bottom:1px solid #eee5d9;text-align:left}
    .rex-admin-gifts{font-family:Arial,sans-serif;margin-top:12px;padding:12px;border:1px dashed #b89a6e;background:#fbf7ef}
    .rex-admin-gifts strong.t{display:block;margin-bottom:8px;font:700 11px Arial;letter-spacing:.12em;color:#8a7553}
    .rex-admin-gift{display:grid;grid-template-columns:54px 1fr;gap:10px;align-items:center;padding:6px 0}
    .rex-admin-gift .i{width:54px;height:54px;background:#efe8dc center/cover no-repeat;border:1px solid #e0d6c6}
    .rex-admin-gift small{display:block;color:#6b665e}
    .rex-admin-pack{margin-top:8px;padding:8px 10px;background:#242621;color:#fff;font:600 11px Arial;letter-spacing:.05em}
    @media(max-width:700px){#rexGiftStudio form{grid-template-columns:1fr}}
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
    const load = async () => {
      const { data, error } = await rexSupabase.from("order_gift_snapshots").select("order_id,gift_type,entitlement_key,internal_name,name_en,name_ar,image_url,quantity,unit_cost,status,release_reason,is_test,orders(order_number)").order("reserved_at", { ascending: false }).limit(1000);
      if (error) return; byNumber = new Map();
      for (const g of data || []) { const k = g.orders?.order_number || g.order_id; if (!byNumber.has(k)) byNumber.set(k, []); byNumber.get(k).push(g); }
      loaded = true; apply();
    };
    const apply = () => {
      if (!loaded) return;
      document.querySelectorAll(".admin-order-card").forEach(card => {
        const num = card.querySelector(".admin-order-number")?.textContent.trim(); const list = byNumber.get(num) || [];
        const sig = list.map(g => g.status).join(",");
        const prev = card.querySelector(".rex-admin-gifts");
        if (!list.length || (prev && prev.dataset.sig === sig)) return; prev?.remove();
        const box = el("div", "rex-admin-gifts"); box.dataset.sig = sig; box.append(el("strong", "t", "COMPLIMENTARY GIFTS (NOT INVOICED)"));
        list.forEach(g => box.append(giftLine(g, true)));
        const toPack = list.filter(g => g.status === "reserved");
        if (toPack.length) box.append(el("div", "rex-admin-pack", "PACK WITH THIS ORDER (FREE GIFT): " + toPack.map(g => `${g.quantity} × ${g.name_en || g.internal_name}`).join(", ")));
        (card.querySelector(".admin-order-items") || card.querySelector(".admin-order-details") || card).after(box);
      });
    };
    let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(apply, 250); }).observe(document.body, { childList: true, subtree: true });
    load(); setInterval(load, 60000);
  }

  function initGiftStudio() {
    const page = document.getElementById("adminPage");
    const mount = () => {
      const panel = page?.querySelector('[data-admin-panel="loyalty"]');
      if (!panel || page.dataset.rexAdminAuthorized !== "true" || document.getElementById("rexGiftStudio")) return;
      const root = el("section"); root.id = "rexGiftStudio";
      root.append(el("h2", null, "GIFT STUDIO"), el("p", "gs-sub", "Gift images, bilingual names, stock and cost. Gifts are free to the customer and never count in sales, points or cashback. TEST stock is used only by test-lane orders."));
      const bar = el("div", "gs-bar"); const add = el("button", null, "ADD GIFT"); const showArch = el("label"); const chk = el("input"); chk.type = "checkbox"; showArch.append(chk, document.createTextNode(" Show archived"));
      const refresh = el("button", "gs-ghost", "REFRESH"); bar.append(add, refresh, showArch); root.append(bar);
      const formSlot = el("div"); const grid = el("div", "gs-grid"); const msg = el("p", "gs-msg"); root.append(formSlot, msg, grid);
      const cost = el("div", "gs-cost"); root.append(cost);
      panel.prepend(root);
      const load = async () => {
        msg.textContent = "";
        const { data, error } = await rexSupabase.from("loyalty_gift_inventory").select("*").order("gift_type").order("created_at");
        if (error) { msg.textContent = "Could not load gifts."; return; }
        grid.replaceChildren();
        (data || []).filter(g => chk.checked || !g.archived_at).forEach(g => grid.append(card(g)));
        if (!grid.children.length) grid.append(el("p", null, "No gifts yet. Add one per gift type (Welcome, Birthday, Gold level-up, Platinum level-up)."));
        loadCost();
      };
      const loadCost = async () => {
        const now = new Date(); const from = new Date(now.getFullYear(), now.getMonth(), 1);
        const { data, error } = await rexSupabase.rpc("rex_v2_admin_gift_cost_summary", { p_from: from.toISOString(), p_to: new Date(now.getTime() + 864e5).toISOString(), p_include_test: false });
        cost.replaceChildren(el("strong", null, "GIFT COST THIS MONTH (live orders)"));
        if (error) { cost.append(el("p", null, "Unavailable.")); return; }
        const tb = el("table"); const h = el("tr"); ["Type", "Delivered", "Delivered cost", "Reserved (to pack)", "Reserved cost"].forEach(x => h.append(el("th", null, x))); tb.append(h);
        let tot = 0; (data || []).forEach(r => { tot += Number(r.delivered_cost); const tr = el("tr"); [TYPE_EN[r.gift_type], r.delivered_count, "AED " + Number(r.delivered_cost).toFixed(2), r.reserved_count, "AED " + Number(r.reserved_cost).toFixed(2)].forEach(x => tr.append(el("td", null, String(x)))); tb.append(tr); });
        const tr = el("tr"); ["Total", "", "AED " + tot.toFixed(2), "", ""].forEach(x => tr.append(el("td", null, x))); tb.append(tr); cost.append(tb);
      };
      function card(g) {
        const c = el("article", "gs-card" + (g.is_active ? "" : " is-off")); const im = el("div", "gs-img", safeImg(g.image_url) ? "" : "NO IMAGE");
        if (safeImg(g.image_url)) im.style.backgroundImage = `url("${g.image_url}")`;
        const b = el("div", "gs-body"); const pills = el("div");
        pills.append(el("span", "gs-pill", TYPE_EN[g.gift_type]));
        if (g.is_test) pills.append(el("span", "gs-pill test", "TEST"));
        pills.append(el("span", "gs-pill" + (g.stock_quantity <= 2 ? " low" : ""), `Stock ${g.stock_quantity}`));
        pills.append(el("span", "gs-pill", g.archived_at ? "Archived" : g.is_active ? "Active" : "Inactive"));
        b.append(pills, el("strong", null, g.name_en || g.name), el("span", null, g.name_ar || "— Arabic name missing"), el("small", null, `Internal: ${g.name} · Cost AED ${Number(g.unit_cost).toFixed(2)}`));
        c.append(im, b);
        if (!g.archived_at) {
          const a = el("div", "gs-actions"); const e = el("button", "gs-ghost", "EDIT"); const d = el("button", "gs-danger", "DELETE");
          e.onclick = () => openForm(g);
          d.onclick = async () => {
            if (!confirm(`Delete "${g.name_en || g.name}"? If it was ever given to a customer it will be archived instead, keeping order history.`)) return;
            d.disabled = true; const { data, error } = await rexSupabase.rpc("rex_v2_admin_delete_gift", { p_id: g.id });
            if (error) { msg.textContent = "Delete failed: " + error.message; d.disabled = false; return; }
            if (data?.result === "deleted" && data.image_path) await rexSupabase.storage.from(BUCKET).remove([data.image_path]);
            msg.textContent = data?.result === "archived" ? "Gift archived (it is linked to past orders)." : "Gift deleted."; load();
          };
          a.append(e, d); c.append(a);
        }
        return c;
      }
      function openForm(g) {
        formSlot.replaceChildren(); msg.textContent = "";
        const f = el("form"); const field = (label, name, type = "text", val = "", full = false, attrs = {}) => {
          const l = el("label", full ? "full" : null, label); const i = type === "textarea" ? el("textarea") : el("input"); if (type !== "textarea") i.type = type;
          i.name = name; i.value = val ?? ""; Object.assign(i, attrs); l.append(i); f.append(l); return i;
        };
        f.append(el("strong", "full", g ? `Edit gift · ${TYPE_EN[g.gift_type]}${g.is_test ? " · TEST" : ""}` : "New gift"));
        const internal = field("Internal name (admin only)", "name", "text", g?.name, true, { required: true, maxLength: 120 });
        let type = null, pool = null;
        if (!g) {
          const l = el("label", null, "Gift type"); type = el("select"); Object.entries(TYPE_EN).forEach(([k, v]) => { const o = el("option", null, v); o.value = k; type.append(o); }); l.append(type); f.append(l);
          const l2 = el("label", null, "Stock pool"); pool = el("select"); [["false", "LIVE — real customers"], ["true", "TEST — test-lane orders only"]].forEach(([v, t]) => { const o = el("option", null, t); o.value = v; pool.append(o); }); l2.append(pool); f.append(l2);
        }
        const nEn = field("Name (English)", "name_en", "text", g?.name_en, false, { maxLength: 120 });
        const nAr = field("الاسم (عربي)", "name_ar", "text", g?.name_ar, false, { maxLength: 120, dir: "rtl" });
        const dEn = field("Description (English)", "description_en", "textarea", g?.description_en, false, { maxLength: 600 });
        const dAr = field("الوصف (عربي)", "description_ar", "textarea", g?.description_ar, false, { maxLength: 600, dir: "rtl" });
        const stock = field("Stock quantity", "stock", "number", g?.stock_quantity ?? 0, false, { min: 0, step: 1, required: true });
        const costI = field("Unit cost (AED)", "unit_cost", "number", g?.unit_cost ?? 0, false, { min: 0, step: "0.01", required: true });
        const imgL = el("label", "full", "Gift image (JPG, PNG or WebP, up to 5 MB)"); const prev = el("div", "gs-preview"); const file = el("input"); file.type = "file"; file.accept = "image/jpeg,image/png,image/webp";
        const rm = el("button", "gs-ghost", "REMOVE IMAGE"); rm.type = "button";
        let imgPath = g?.image_path || null, imgUrl = g?.image_url || null, pending = null;
        const show = u => { prev.style.backgroundImage = u ? `url("${u}")` : "none"; };
        show(imgUrl);
        file.onchange = () => { const fl = file.files[0]; if (!fl) return; if (!/^image\/(jpeg|png|webp)$/.test(fl.type) || fl.size > 5242880) { msg.textContent = "Use a JPG, PNG or WebP under 5 MB."; file.value = ""; return; } pending = fl; show(URL.createObjectURL(fl)); };
        rm.onclick = () => { pending = null; imgPath = null; imgUrl = null; file.value = ""; show(null); };
        const tools = el("div", "gs-tools"); tools.append(file, rm); imgL.append(prev, tools); f.append(imgL);
        const actL = el("label", "full"); const act = el("input"); act.type = "checkbox"; act.checked = !!g?.is_active; actL.append(act, document.createTextNode(" Active (shown to eligible customers when in stock)")); f.append(actL);
        const save = el("button", null, "SAVE GIFT"); save.type = "submit"; const cancel = el("button", "gs-ghost", "CANCEL"); cancel.type = "button"; cancel.onclick = () => formSlot.replaceChildren();
        const btns = el("div", "full"); btns.style.cssText = "display:flex;gap:10px"; btns.append(save, cancel); f.append(btns);
        f.onsubmit = async ev => {
          ev.preventDefault(); msg.textContent = ""; save.disabled = true;
          try {
            if (pending) {
              const gt = g?.gift_type || type.value; const ext = pending.type === "image/png" ? "png" : pending.type === "image/webp" ? "webp" : "jpg";
              const p = `gifts/${gt}/${crypto.randomUUID()}.${ext}`;
              const up = await rexSupabase.storage.from(BUCKET).upload(p, pending, { contentType: pending.type, upsert: false, cacheControl: "31536000" });
              if (up.error) throw new Error("Image upload failed: " + up.error.message);
              imgPath = p; imgUrl = rexSupabase.storage.from(BUCKET).getPublicUrl(p).data.publicUrl;
            }
            const payload = { name: internal.value, stock_quantity: Number(stock.value), unit_cost: Number(costI.value), is_active: act.checked,
              name_en: nEn.value, name_ar: nAr.value, description_en: dEn.value, description_ar: dAr.value, image_path: imgPath, image_url: imgUrl };
            if (g) payload.expected_stock = g.stock_quantity; else { payload.gift_type = type.value; payload.is_test = pool.value === "true"; }
            const { error } = await rexSupabase.rpc("rex_v2_admin_save_gift", { p_id: g?.id || null, p: payload });
            if (error) throw new Error(error.message);
            formSlot.replaceChildren(); load();
          } catch (e) { msg.textContent = e.message || "Save failed."; } finally { save.disabled = false; }
        };
        formSlot.append(f); f.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      add.onclick = () => openForm(null); refresh.onclick = load; chk.onchange = load;
      load();
    };
    new MutationObserver(mount).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-rex-admin-authorized"] });
    mount();
  }

  waitForClient(() => {
    if (path === "/cart" || path === "/ar-cart") initCart();
    else if (path === "/checkout" || path === "/ar-checkout") initCheckout();
    else if (path === "/order-success" || path === "/ar-order-success") initSuccess();
    else if (path === "/account-orders" || path === "/ar-account-orders") initOrders();
    else if (path === "/admin") { adminCss(); initGiftStudio(); initAdminOrders(); }
  });
})();
