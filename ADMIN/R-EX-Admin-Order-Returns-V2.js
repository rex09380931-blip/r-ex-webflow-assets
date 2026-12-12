/* R-EX Admin | Returns & Refund inside each order (Orders tab). v1.0.2
   Flow: 1) refund the customer by hand in Ziina  2) REGISTER RETURN here
         3) VERIFY WITH ZIINA, or CONFIRM MANUALLY if Ziina cannot see the refund  4) SETTLE.
   Also shows the real shipping charged on each order (orders.shipping_amount).
   Uses existing admin-only RPCs; all text is set with textContent. No money is moved here. */
(function () {
  "use strict";
  if (window.__rexAdminOrderReturns) return;
  window.__rexAdminOrderReturns = true;

  var sb = function () { return window.rexSupabase || (typeof rexSupabase !== "undefined" ? rexSupabase : null); };
  var orders = {};      // order_number -> order row
  var attempts = {}; var returns = {};     // order_id -> [return events]
  var itemsCache = {};  // order_id -> [items]
  var loading = null;

  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function money(v) { return "AED " + Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function when(v) { try { return new Date(v).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" }); } catch (e) { return String(v || ""); } }
  function errText(e, fb) { var m = String((e && (e.message || (e.context && e.context.error))) || ""); return m && m.length < 220 ? m : fb; }
  var STATUS = { pending: "Pending — waiting for refund check", needs_review: "Needs review", applied: "Settled" };
  var REASON = {
    provider_refund_unverified: "Refund not verified yet",
    earned_cashback_already_spent: "Customer already spent the earned cashback (use SETTLE + WRITE OFF)",
    cashback_reserved_for_checkout: "Cashback is reserved by an open checkout — try again later",
    legacy_cashback_already_restored: "Cashback was already restored by the old system — review manually"
  };

  function css() {
    if (document.getElementById("rexOrderReturnsCss")) return;
    var s = document.createElement("style"); s.id = "rexOrderReturnsCss";
    s.textContent = ".rex-or-panel{grid-column:1/-1}.rex-or-steps{font-size:11px;color:#7a7266;line-height:1.7;margin:0 0 10px}" +
      ".rex-or-event{border:1px solid #ddd3c5;padding:12px;margin:10px 0;background:#faf8f4}.rex-or-event p{margin:4px 0;font-size:12px}" +
      ".rex-or-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.rex-or-actions button,.rex-or-form button{border:1px solid #191c19;background:#191c19;color:#fff;padding:9px 14px;font-size:10px;letter-spacing:1px;cursor:pointer}" +
      ".rex-or-actions button.alt,.rex-or-form button.alt{background:transparent;color:#191c19}.rex-or-form{display:grid;gap:8px;margin:10px 0;max-width:520px}" +
      ".rex-or-form input,.rex-or-form textarea{border:1px solid #cfc5b7;padding:8px;font:inherit}.rex-or-msg{font-size:12px;margin-top:8px;color:#4c473f}" +
      ".rex-or-item{display:flex;gap:10px;align-items:center;font-size:12px}.rex-or-item input{width:70px}";
    document.head.appendChild(s);
  }

  async function loadData(numbers) {
    var c = sb(); if (!c) return;
    var missing = numbers;
    for (var i = 0; i < missing.length; i += 100) {
      var r = await c.from("orders").select("id,order_number,user_id,payment_status,shipping_status,shipping_amount,total_amount,loyalty_rewards_credited_at").in("order_number", missing.slice(i, i + 100));
      (r.data || []).forEach(function (o) { orders[o.order_number] = o; });
    }
    var ids=Object.values(orders).map(o=>o.id); attempts={}; for(var j=0;j<ids.length;j+=100){var ar=await c.from("rex_ziina_refund_attempts").select("order_id,refund_id,state,amount_minor").in("order_id",ids.slice(j,j+100));if(ar.error)throw ar.error;(ar.data||[]).forEach(a=>attempts[a.order_id]=a);} var rr = await c.rpc("rex_v2_admin_returns", { p_status: null });if(rr.error)throw rr.error;
    returns = {};
    (rr.data || []).forEach(function (e) { (returns[e.order_id] = returns[e.order_id] || []).push(e); });
  }

  async function orderItems(orderId) {
    if (itemsCache[orderId]) return itemsCache[orderId];
    var r = await sb().from("order_items").select("product_id,product_name,size,color_name,quantity").eq("order_id", orderId);
    if (r.error) throw r.error;
    var agg = {};
    (r.data || []).forEach(function (i) {
      if (!i.product_id) return;
      var a = agg[i.product_id] = agg[i.product_id] || { product_id: i.product_id, name: i.product_name, qty: 0 };
      a.qty += Number(i.quantity || 0);
    });
    return (itemsCache[orderId] = Object.keys(agg).map(function (k) { return agg[k]; }));
  }

  function fixShipping(card, o) {
    var p = card.querySelector(".admin-order-shipping-price"); if (!p || !o) return;
    var amt = Number(o.shipping_amount || 0);
    var oldP = p.querySelector(".rex-shipping-old-price"), freeP = p.querySelector(".rex-shipping-free-price");
    if (amt > 0) { if (oldP) oldP.remove(); if (freeP && freeP.textContent.trim() !== money(amt)) freeP.textContent = money(amt); }
  }

  function deltaText(d) {
    d = d || {}; var parts = [];
    var pts = Number(d.base_points || 0) + Number(d.birthday_points || 0) + Number(d.review_points || 0);
    if (pts) parts.push(pts + " points to reverse");
    if (Number(d.cashback_earned || 0)) parts.push(money(d.cashback_earned) + " earned cashback to reverse");
    if (Number(d.cashback_used || 0)) parts.push(money(d.cashback_used) + " used cashback to give back");
    return parts.join(" · ") || "No rewards affected";
  }

  function render(card) {
    var num = (card.querySelector(".admin-order-number") || {}).textContent; num = num && num.trim();
    var o = orders[num]; if (!o) return;
    fixShipping(card, o);
    var grid = card.querySelector(".admin-order-details-grid"); if (!grid) return;
    var panel = grid.querySelector(".rex-or-panel");
    var evs = returns[o.id] || [];
    var attempt=attempts[o.id]; var eligible = ["paid", "refunded"].indexOf(o.payment_status) >= 0;
    if (!eligible && !evs.length) { if (panel) panel.remove(); return; }
    if (!panel) { panel = el("section", null, "admin-order-panel rex-or-panel"); grid.appendChild(panel); }
    panel.replaceChildren();
    panel.append(el("h3", "RETURNS & REFUND"));
    panel.append(el("p", "Full refund: use ISSUE REFUND via Ziina, or record an already completed manual refund. Do not use both. Stock is restored only when explicitly confirmed sellable.", "rex-or-steps"));
    var msg = el("div", "", "rex-or-msg"); msg.setAttribute("role", "status");
    if(attempt){panel.append(el("p","Ziina refund: "+attempt.state+" · "+money(attempt.amount_minor/100)+" · "+attempt.refund_id));if(attempt.state!=="finalized"){var check=el("button","CHECK REFUND STATUS");check.type="button";check.onclick=()=>directRefund(o,{action:"check",order_id:o.id},check,msg);panel.append(check);}panel.append(msg);return;}
    if(o.payment_status==="paid"&&!evs.length){var options=el("div",null,"rex-or-actions");var auto=el("button","ISSUE FULL REFUND VIA ZIINA");auto.type="button";auto.onclick=()=>fullForm(panel,o,msg,false);var manual=el("button","RECORD MANUAL FULL REFUND","alt");manual.type="button";manual.onclick=()=>fullForm(panel,o,msg,true);options.append(auto,manual);panel.append(options);}

    evs.forEach(function (e) {
      var box = el("div", null, "rex-or-event");
      box.append(el("p", "Return of " + when(e.created_at) + " — " + (STATUS[e.status] || e.status)));
      box.append(el("p", deltaText(e.reward_delta)));
      box.append(el("p", e.verified_refund ? ("Refund confirmed: " + money(e.verified_refund.amount) + " · ref " + e.verified_refund.reference) : "Refund: not confirmed yet"));
      if (e.status === "applied" && e.settlement) {
        var s = e.settlement, bits = [];
        if (Number(s.points_reversed)) bits.push(s.points_reversed + " points reversed");
        if (Number(s.cashback_reversed)) bits.push(money(s.cashback_reversed) + " cashback reversed");
        if (Number(s.cashback_restored)) bits.push(money(s.cashback_restored) + " cashback returned");
        if (s.tier_before !== s.tier_after) bits.push("tier " + s.tier_before + " → " + s.tier_after);
        box.append(el("p", "Settled: " + (bits.join(" · ") || "no changes")));
      } else if (e.settlement && e.settlement.reason) {
        box.append(el("p", "Note: " + (REASON[e.settlement.reason] || String(e.settlement.reason).replace(/_/g, " "))));
      }
      var acts = el("div", null, "rex-or-actions");
      if (e.status !== "applied" && !e.verified_refund) {
        var v = el("button", "VERIFY WITH ZIINA"); v.type = "button"; v.disabled = !e.payment_id; v.onclick = function () { verifyForm(box, e, msg); };
        var m = el("button", "CONFIRM MANUALLY", "alt"); m.type = "button"; m.disabled = !e.payment_id; m.onclick = function () { manualForm(box, e, msg); };
        acts.append(v, m);
      }
      if (e.status !== "applied" && e.verified_refund) {
        var st = el("button", "SETTLE"); st.type = "button"; st.onclick = function () { settle(e, false, st, msg); };
        acts.append(st);
        if (e.settlement && e.settlement.reason === "earned_cashback_already_spent") {
          var w = el("button", "SETTLE + WRITE OFF", "alt"); w.type = "button"; w.onclick = function () { settle(e, true, w, msg); };
          acts.append(w);
        }
      }
      if (acts.childNodes.length) box.append(acts);
      panel.append(box);
    });

    if (eligible && o.payment_status === "paid" && evs.length) {
      var reg = el("button", evs.length ? "REGISTER ANOTHER RETURN" : "REGISTER RETURN"); reg.type = "button";
      reg.onclick = function () { registerForm(panel, o, msg); };
      var wrap = el("div", null, "rex-or-actions"); wrap.append(reg); panel.append(wrap);
    }
    panel.append(msg);
  }

  function form(parent) { var f = el("form", null, "rex-or-form"); parent.querySelectorAll(":scope > .rex-or-form").forEach(function (x) { x.remove(); }); parent.append(f); return f; }
  function field(f, label, input) { var l = el("label", label); l.style.cssText = "display:grid;gap:4px;font-size:11px"; l.append(input); f.append(l); return input; }
  function buttons(f, okText) { var ok = el("button", okText); ok.type = "submit"; var c = el("button", "CANCEL", "alt"); c.type = "button"; c.onclick = function () { f.remove(); }; var w = el("div", null, "rex-or-actions"); w.append(ok, c); f.append(w); return ok; }

  async function directRefund(o,body,button,msg){
    button.disabled=true;msg.textContent="Checking refund...";
    try{var r=await sb().functions.invoke("rex-admin-ziina-refund",{body});if(r.error){var detail=await r.error.context?.json?.().catch(()=>null);throw new Error(detail?.error||r.error.message||"Request failed");}
    var data=r.data||{};var message=(data.status||"Unknown")+(data.message?" — "+data.message:"")+(data.reason?" — "+data.reason:"");
    alert(message);window.dispatchEvent(new CustomEvent("rex:admin-products-refresh"));await refreshAll();if(data.status==="finalized")window.location.reload();
    }catch(e){alert("Refund not confirmed: "+errText(e,"Check status before retrying.")+" Do not issue a second refund.");await refreshAll().catch(()=>{});}finally{button.disabled=false;}
  }
  function fullForm(panel,o,msg,manual){
    var f=form(panel);f.append(el("p",manual?"Only use this if the full refund was already completed outside R-EX.":"This sends a REAL refund to Ziina. Full order amount only. Confirm the item is sellable before restocking.","rex-or-steps"));
    f.append(el("strong",money(o.total_amount)));
    var note=field(f,"Reason / audit note (5–500 characters)",el("textarea"));note.required=true;note.minLength=5;note.maxLength=500;
    var stock=field(f,"Return item(s) to sellable stock / release capacity?",el("select"));stock.append(new Option("Choose explicitly",""),new Option("Yes — sellable / not shipped","yes"),new Option("No — not sellable","no"));stock.required=true;
    var ref=null;if(manual){ref=field(f,"Completed Ziina refund reference",el("input"));ref.required=true;ref.maxLength=200;}
    var ok=buttons(f,manual?"RECORD COMPLETED REFUND":"CONFIRM REAL REFUND · "+money(o.total_amount));
    f.onsubmit=async function(ev){ev.preventDefault();if(!f.reportValidity()||!["yes","no"].includes(stock.value)||note.value.trim().length<5)return;
    if(!confirm((manual?"Confirm that Ziina already refunded ":"Send real refund of ")+money(o.total_amount)+" for "+o.order_number+"?"))return;
    if(!manual){await directRefund(o,{action:"issue",order_id:o.id,amount:Number(o.total_amount),restock:stock.value==="yes",note:note.value.trim(),confirm:true},ok,msg);return;}
    ok.disabled=true;try{var r=await sb().rpc("rex_admin_finalize_full_refund",{p_order:o.id,p_reference:ref.value.trim(),p_amount:Number(o.total_amount),p_note:note.value.trim(),p_restock:stock.value==="yes"});if(r.error)throw r.error;alert(r.data?.status==="finalized"?"Refund recorded and settled.":JSON.stringify(r.data));window.dispatchEvent(new CustomEvent("rex:admin-products-refresh"));await refreshAll();if(r.data?.status==="finalized")window.location.reload();}catch(e){alert(errText(e,"Manual settlement failed."));ok.disabled=false;}
    };
  }
  async function registerForm(panel, o, msg) {
    var f = form(panel); f.append(el("p", "Quantities returned by the customer (only items that came back).", "rex-or-steps"));
    var items;
    try { items = await orderItems(o.id); } catch (e) { msg.textContent = "Could not load order items: " + errText(e, "try again."); f.remove(); return; }
    var inputs = items.map(function (it) {
      var row = el("div", null, "rex-or-item"); var q = el("input"); q.type = "number"; q.min = "0"; q.max = String(it.qty); q.step = "1"; q.value = "0";
      row.append(q, el("span", it.name + " (bought " + it.qty + ")")); f.append(row); return { it: it, q: q };
    });
    var note = field(f, "Note (optional)", el("textarea")); note.rows = 2; note.maxLength = 500;
    var ok = buttons(f, "REGISTER RETURN");
    f.onsubmit = async function (ev) {
      ev.preventDefault(); var qty = {};
      inputs.forEach(function (x) { var n = Math.floor(Number(x.q.value || 0)); if (n > 0) qty[x.it.product_id] = Math.min(n, x.it.qty); });
      if (!Object.keys(qty).length) { msg.textContent = "Enter at least one returned quantity."; return; }
      ok.disabled = true; msg.textContent = "Registering return...";
      try {
        var r = await sb().rpc("rex_v2_admin_register_return", { p_order: o.id, p_quantities: qty, p_note: note.value.trim() || null });
        if (r.error) throw r.error; f.remove(); await refreshAll(); msg.textContent = "Return registered. Next: verify or confirm the refund.";
      } catch (e) { msg.textContent = "Not registered: " + errText(e, "check the quantities."); ok.disabled = false; }
    };
  }

  function verifyForm(box, e, msg) {
    var f = form(box); f.append(el("p", "Paste the Ziina refund ID. The server reads the refund from Ziina and checks amount and payment.", "rex-or-steps"));
    var ref = field(f, "Ziina refund ID", el("input")); ref.required = true; ref.maxLength = 200;
    var ok = buttons(f, "VERIFY");
    f.onsubmit = async function (ev) {
      ev.preventDefault(); ok.disabled = true; msg.textContent = "Verifying with Ziina...";
      try {
        var r = await sb().functions.invoke("rex-loyalty-verify-refund", { body: { event_id: e.id, payment_id: e.payment_id, refund_reference: ref.value.trim() } });
        if (r.error || !(r.data && r.data.verified)) throw r.error || new Error("not verified");
        f.remove(); await refreshAll(); msg.textContent = "Refund verified by Ziina. You can settle now.";
      } catch (err) { msg.textContent = "Ziina could not verify this refund (dashboard refunds are often not visible to the API). If you refunded by hand, use CONFIRM MANUALLY."; ok.disabled = false; }
    };
  }

  function manualForm(box, e, msg) {
    var f = form(box); f.append(el("p", "Confirm a refund you already made by hand in the Ziina account. The amount must equal the amount expected for this return. Recorded under your name.", "rex-or-steps"));
    var ref = field(f, "Refund reference (from Ziina)", el("input")); ref.required = true; ref.maxLength = 200;
    var amt = field(f, "Refunded amount (AED)", el("input")); amt.type = "number"; amt.step = "0.01"; amt.min = "0.01"; amt.required = true;
    var note = field(f, "How you checked it (required)", el("textarea")); note.required = true; note.minLength = 5; note.maxLength = 500; note.rows = 2;
    var ok = buttons(f, "CONFIRM REFUND");
    f.onsubmit = async function (ev) {
      ev.preventDefault(); ok.disabled = true; msg.textContent = "Recording manual confirmation...";
      try {
        var r = await sb().rpc("rex_v2_admin_verify_refund_manual", { p_event: e.id, p_reference: ref.value.trim(), p_amount: Number(amt.value), p_note: note.value.trim() });
        if (r.error) throw r.error; f.remove(); await refreshAll(); msg.textContent = "Refund confirmed manually. You can settle now.";
      } catch (err) { msg.textContent = "Not confirmed: " + errText(err, "check the amount and note."); ok.disabled = false; }
    };
  }

  async function settle(e, writeOff, button, msg) {
    var note = null;
    if (writeOff) {
      note = window.prompt("The customer already spent part of the earned cashback. Settling writes it off (no debt is created). Note for the audit log:");
      if (!note || !note.trim()) return; note = note.trim().slice(0, 500);
    } else if (!window.confirm("Reverse the rewards for this return now?")) return;
    button.disabled = true; msg.textContent = "Settling...";
    try {
      var r = await sb().rpc("rex_v2_admin_settle_return", { p_event: e.id, p_allow_cashback_shortfall: writeOff, p_note: note });
      if (r.error) throw r.error; await refreshAll();
      msg.textContent = r.data && r.data.status === "applied" ? "Return settled. Rewards updated." : "Not settled: " + String((r.data && r.data.reason) || "needs review").replace(/_/g, " ") + ".";
    } catch (err) { msg.textContent = "Settlement failed: " + errText(err, "refresh and try again."); button.disabled = false; }
  }

  function cards() { return Array.prototype.slice.call(document.querySelectorAll("#adminOrdersList .admin-order-card")); }

  async function refreshAll() {
    var cs = cards(); if (!cs.length) return;
    var numbers = cs.map(function (c) { var n = c.querySelector(".admin-order-number"); return n ? n.textContent.trim() : ""; }).filter(Boolean);
    orders = {}; await loadData(numbers);
    cs.forEach(render);
  }

  function schedule() {
    if (loading) return;
    loading = setTimeout(async function () {
      try {
        var cs = cards(); if (!cs.length) return;
        var numbers = cs.map(function (c) { var n = c.querySelector(".admin-order-number"); return n ? n.textContent.trim() : ""; }).filter(Boolean);
        await loadData(numbers); cs.forEach(render);
      } catch (e) { console.warn("[R-EX] Order returns:", e); }
      finally { loading = null; }
    }, 400);
  }

  function start() {
    var list = document.getElementById("adminOrdersList");
    if (!list) { setTimeout(start, 500); return; }
    css();
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          if (added[j].nodeType === 1 && added[j].classList && added[j].classList.contains("admin-order-card")) { schedule(); return; }
        }
      }
    }).observe(list, { childList: true });
    schedule();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
