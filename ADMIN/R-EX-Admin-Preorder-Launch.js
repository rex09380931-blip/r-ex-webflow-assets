/* R-EX Admin | Pre-order launch controls. v1.1.0
   Shows each pre-order offer's launch checklist, the paid-checkout switch, and the
   invitation emails (send one / send all unsent). All checks are enforced server-side:
   rex_preorder_admin_launch_status, rex_preorder_admin_set_paid_checkout (admin only)
   and the rex-preorder-invitation-dispatch Edge Function (admin only, single send per audit). */
(function () {
  "use strict";
  if (window.__rexAdminPreorderLaunch) return;
  window.__rexAdminPreorderLaunch = true;

  var panel = null, busy = false;
  function sb() { return window.rexSupabase || (typeof rexSupabase !== "undefined" ? rexSupabase : null); }
  function el(tag, text, css) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (css) e.style.cssText = css; return e; }
  function btn(text, onClick, primary) {
    var b = el("button", text, "margin:4px 6px 4px 0;padding:8px 12px;border:1px solid #8c8371;cursor:pointer;font:600 11px Arial,sans-serif;letter-spacing:1px;" +
      (primary ? "background:#191c19;color:#fff" : "background:#f6f2eb;color:#191c19"));
    b.type = "button"; b.addEventListener("click", onClick); return b;
  }
  function say(msg, bad) { var s = panel && panel.querySelector("[data-status]"); if (s) { s.textContent = msg; s.style.color = bad ? "#9b3d2c" : "#315e49"; } }

  async function dispatchOne(auditId) {
    var r = await sb().functions.invoke("rex-preorder-invitation-dispatch", { body: { op: "send-one", audit_id: auditId } });
    if (r.error) {
      var detail = "";
      try { detail = (await r.error.context.json()).error || ""; } catch (e) { /* ignore */ }
      throw new Error(detail || r.error.message || "send_failed");
    }
    return r.data;
  }

  function checklist(o) {
    var items = [
      ["Product status = Pre-order", o.product_status === "preorder"],
      ["Stage 2 (priced) selected", o.phase === "priced"],
      ["Price > AED 0 (AED " + Number(o.price || 0).toFixed(2) + ")", Number(o.price) > 0],
      ["Expected delivery set", !!String(o.expected_delivery || "").trim()],
      ["Reservations open", !!o.reservations_open],
      ["Quantity limit on every size (" + o.variants_with_limit + "/" + o.variants_active + ")", o.variants_active > 0 && o.variants_with_limit === o.variants_active]
    ];
    var ul = el("ul", null, "margin:6px 0 10px;padding-inline-start:18px;font-size:12px;line-height:1.9");
    items.forEach(function (i) { ul.append(el("li", (i[1] ? "✓ " : "✗ ") + i[0], "color:" + (i[1] ? "#315e49" : "#9b3d2c"))); });
    return { ul: ul, ready: items.every(function (i) { return i[1]; }) };
  }

  function renderOffer(o) {
    var box = el("div", null, "border:1px solid #ded5c8;background:#fffcf7;padding:14px;margin:10px 0");
    box.append(el("p", (o.drop_code || "DROP") + " · " + o.product + " · " + (o.sku || ""), "margin:0;font-weight:700;font-size:14px"));
    var res = o.reservations || {};
    box.append(el("p", "Reservations: " + Object.keys(res).map(function (k) { return k + " " + res[k]; }).join(" · ") +
      " · Paid pre-orders: " + (o.paid_orders || 0), "margin:4px 0;font-size:12px;opacity:.8"));
    var c = checklist(o); box.append(c.ul);

    // Quantity limit per size (how many units of each size can be sold in this pre-order).
    var vars = o.variants || [];
    if (vars.length) {
      box.append(el("p", "QUANTITY LIMITS (units available per size)", "margin:8px 0 4px;font-weight:700;font-size:12px"));
      var grid = el("div", null, "display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px");
      vars.forEach(function (v) {
        var cell = el("div", null, "border:1px solid #ded5c8;padding:6px 8px;font-size:12px;background:#fff");
        cell.append(el("div", (v.size || "") + " · " + (v.color || ""), "font-weight:700"));
        cell.append(el("div", "Reserved " + v.reservations + " · Paid " + v.paid, "opacity:.75;font-size:11px"));
        var inp = el("input", null, "width:70px;padding:4px;margin-top:4px;border:1px solid #8c8371");
        inp.type = "number"; inp.min = "0"; inp.max = "100000"; inp.step = "1";
        inp.value = v.limit == null ? "" : String(v.limit); inp.placeholder = "Not set";
        cell.append(inp, btn("SAVE", async function () {
          var n = Number(inp.value);
          if (!inp.value.trim() || !Number.isInteger(n) || n < 0 || n > 100000) { say("Enter a whole number from 0 to 100000.", true); return; }
          if (busy) return; busy = true;
          try { var r = await sb().rpc("rex_preorder_admin_set_variant_limit", { p_offer: o.offer_id, p_variant: v.variant_id, p_quantity: n }); if (r.error) throw r.error; say("Saved " + v.size + " / " + v.color + ": " + n + " units."); }
          catch (e) { say("Limit not saved: " + (e.message || e), true); }
          finally { busy = false; await load(); }
        }));
        grid.append(cell);
      });
      box.append(grid);
    }

    var live = !!o.paid_checkout_enabled;
    box.append(el("p", "PAID CHECKOUT: " + (live ? "ON — invited customers can pay" : "OFF"),
      "margin:6px 0;font-weight:700;font-size:12px;color:" + (live ? "#315e49" : "#7a6a55")));
    box.append(btn(live ? "TURN PAID CHECKOUT OFF" : "TURN PAID CHECKOUT ON", async function () {
      if (busy) return;
      if (!live && !c.ready) { say("Complete the checklist first (Stage settings + quantity limits).", true); return; }
      if (!confirm(live ? "Turn paid checkout OFF for " + o.product + "? Customers mid-checkout will be sent to manual review." :
        "Turn paid checkout ON for " + o.product + "? Invited customers will be able to pay real money via Ziina.")) return;
      busy = true;
      try { var r = await sb().rpc("rex_preorder_admin_set_paid_checkout", { p_offer: o.offer_id, p_enabled: !live }); if (r.error) throw r.error; say("Paid checkout " + (live ? "OFF" : "ON") + "."); await load(); }
      catch (e) { say("Could not change paid checkout: " + (e.message || e), true); }
      finally { busy = false; }
    }, !live));

    var inv = o.invitations || [];
    var unsent = inv.filter(function (i) { return i.state === "not_sent"; });
    box.append(el("p", "INVITATIONS: " + inv.length + " drafted · " + unsent.length + " unsent · " +
      inv.filter(function (i) { return i.state === "sent"; }).length + " sent · " +
      inv.filter(function (i) { return i.state === "failed"; }).length + " failed", "margin:12px 0 4px;font-weight:700;font-size:12px"));
    box.append(el("p", "PREPARE INVITATIONS picks confirmed reservations in reservation order, up to each size's limit, and creates unsent email drafts. Nothing is sent until you press SEND.",
      "margin:0 0 6px;font-size:11px;opacity:.75"));
    box.append(btn("PREPARE INVITATIONS", async function () {
      if (busy) return;
      if (!c.ready) { say("Complete the checklist first (Stage 2, price, delivery, quantity limits).", true); return; }
      busy = true;
      try { var r = await sb().rpc("rex_preorder_admin_prepare_invitations", { p_offer: o.offer_id, p_max: 100 }); if (r.error) throw r.error;
        say("Prepared " + (r.data.prepared || 0) + " reservation(s). Unsent drafts: " + (r.data.total_drafts || 0) + ". No email sent yet."); }
      catch (e) { say("Could not prepare invitations: " + (e.message || e), true); }
      finally { busy = false; await load(); }
    }));
    if (unsent.length) {
      box.append(btn("SEND ALL " + unsent.length + " UNSENT INVITATIONS", async function () {
        if (busy || !live) { if (!live) say("Turn paid checkout ON before sending invitations.", true); return; }
        if (!confirm("Send " + unsent.length + " invitation email(s) to customers now? Each link is valid for 24 hours.")) return;
        busy = true; var sent = 0, failed = 0;
        for (var k = 0; k < unsent.length; k++) {
          say("Sending " + (k + 1) + " / " + unsent.length + "…");
          try { await dispatchOne(unsent[k].audit_id); sent++; } catch (e) { failed++; }
        }
        busy = false; say("Sent " + sent + ", failed " + failed + ". Failed ones need manual review (no automatic retry).", failed > 0); await load();
      }, true));
    }
    if (inv.length) {
      var table = el("table", null, "width:100%;border-collapse:collapse;font-size:12px;margin-top:6px");
      var head = el("tr"); ["Ref", "Customer", "Size / colour", "Account", "State", ""].forEach(function (h) { head.append(el("th", h, "text-align:start;padding:6px;border-bottom:1px solid #ded5c8")); });
      table.append(head);
      inv.forEach(function (i) {
        var tr = el("tr");
        [i.reference, (i.name || "") + " · " + (i.email || ""), (i.size || "") + " / " + (i.color || ""), i.linked ? "linked" : "not yet",
          i.state + (i.sent_at ? " · " + new Date(i.sent_at).toLocaleString("en-AE") : "")].forEach(function (v) {
          tr.append(el("td", v, "padding:6px;border-bottom:1px solid #eee5d8;overflow-wrap:anywhere"));
        });
        var td = el("td", null, "padding:6px;border-bottom:1px solid #eee5d8");
        if (i.state === "not_sent") td.append(btn("SEND", async function () {
          if (busy || !live) { if (!live) say("Turn paid checkout ON before sending invitations.", true); return; }
          if (!confirm("Send the invitation to " + i.email + "?")) return;
          busy = true;
          try { await dispatchOne(i.audit_id); say("Invitation sent to " + i.email + "."); }
          catch (e) { say("Not sent: " + e.message, true); }
          finally { busy = false; await load(); }
        }));
        tr.append(td); table.append(tr);
      });
      box.append(table);
    }
    return box;
  }

  async function load() {
    if (!panel) return;
    var list = panel.querySelector("[data-list]");
    try {
      var r = await sb().rpc("rex_preorder_admin_launch_status");
      if (r.error) throw r.error;
      list.replaceChildren();
      var offers = r.data || [];
      if (!offers.length) list.append(el("p", "No active pre-order offers. Add a product with status Pre-order, then save its Stage settings.", "font-size:12px;opacity:.8"));
      offers.forEach(function (o) { list.append(renderOffer(o)); });
    } catch (e) { list.replaceChildren(el("p", "Could not load pre-order launch status: " + (e.message || e), "color:#9b3d2c;font-size:12px")); }
  }

  function mount() {
    if (panel && document.body.contains(panel)) return true;
    var anchor = document.querySelector(".rex-padmin-save");
    if (!anchor) return false;
    var host = anchor.closest("section") || anchor.closest("[class*='padmin']") || anchor.parentElement;
    if (!host || !host.parentElement) return false;
    panel = el("section", null, "border:2px solid #191c19;background:#f2eee8;color:#191c19;padding:16px;margin:0 0 18px;font-family:Arial,sans-serif");
    panel.id = "rexPreorderLaunch";
    panel.append(el("h3", "PRE-ORDER LAUNCH CONTROLS", "margin:0 0 4px;font-size:15px;letter-spacing:2px"));
    panel.append(el("p", "1) Add Product → status Pre-order · 2) Stage settings: Stage 2, price, max reservations, delivery · 3) Quantity limit for every size (below) · 4) Paid checkout ON · 5) Prepare invitations · 6) Send invitations. Paid pre-orders appear in ORDERS with address and phone.",
      "margin:0 0 8px;font-size:11px;line-height:1.7;opacity:.85"));
    panel.append(btn("REFRESH", load));
    var status = el("p", "", "margin:6px 0;font-size:12px"); status.setAttribute("data-status", ""); status.setAttribute("role", "status");
    var list = el("div"); list.setAttribute("data-list", "");
    panel.append(status, list);
    host.parentElement.insertBefore(panel, host);
    load();
    return true;
  }

  var tries = 0;
  var observer = new MutationObserver(function () { if (mount() || ++tries > 400) { /* keep observing for re-renders */ } });
  function start() { mount(); observer.observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
