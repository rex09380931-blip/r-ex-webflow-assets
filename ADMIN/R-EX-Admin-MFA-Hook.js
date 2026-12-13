/* R-EX Admin MFA (TOTP) gate | 2026-12-14 | enrollment mode (no enforcement unless window.REX_ADMIN_MFA_ENFORCE === true)
 * Loaded only on the /admin page. Tested on R-EX Staging (Phase 00, S1).
 * Usage (inside verifyAdminAccess, after the role check):
 *   const ok = await window.RexAdminMFA.gate(rexSupabase, user, { enforce: true });
 *   if (!ok) { showAccessDenied("Two-step verification is required."); return; }
 * Customers never reach this code: it runs only on the admin page after the admin role check.
 */
(function () {
  "use strict";
  if (window.RexAdminMFA) return;

  var CSS = [
    ".rexmfa{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:#030303;color:#fff;overflow-y:auto;font-family:inherit;-webkit-font-smoothing:antialiased}",
    ".rexmfa *{box-sizing:border-box}",
    ".rexmfa-card{width:min(100%,520px);margin:auto;padding:46px 36px 34px;text-align:center;background:linear-gradient(145deg,rgba(8,8,8,.98),rgba(0,0,0,.9));border:1px solid rgba(67,109,93,.38);box-shadow:0 25px 70px rgba(0,0,0,.55)}",
    ".rexmfa-brand{margin:0;font-size:26px;font-weight:800;letter-spacing:7px;color:#436d5d}",
    ".rexmfa-eyebrow{margin:10px 0 0;font-size:9px;letter-spacing:3px;color:rgba(255,255,255,.38)}",
    ".rexmfa h1{margin:28px 0 12px;font-size:clamp(22px,5vw,30px);font-weight:500;letter-spacing:3px;line-height:1.25}",
    ".rexmfa p{margin:0 auto 18px;max-width:400px;color:rgba(255,255,255,.58);font-size:13px;line-height:1.75}",
    ".rexmfa-qr{display:inline-block;margin:6px auto 14px;padding:12px;background:#fff;line-height:0}",
    ".rexmfa-qr img{width:176px;height:176px}",
    ".rexmfa-secret{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;margin:0 auto 18px;font-size:11px;letter-spacing:1.5px;color:rgba(255,255,255,.7);word-break:break-all}",
    ".rexmfa-secret code{padding:8px 10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);font-family:ui-monospace,Menlo,Consolas,monospace;user-select:all}",
    ".rexmfa-code{display:block;width:100%;max-width:260px;margin:6px auto 14px;padding:15px 12px;text-align:center;font-size:26px;letter-spacing:12px;color:#fff;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.16);border-radius:0;outline:none;font-family:ui-monospace,Menlo,Consolas,monospace}",
    ".rexmfa-code:focus{border-color:#436d5d;box-shadow:0 0 0 1px #436d5d}",
    ".rexmfa-select{display:block;width:100%;max-width:260px;margin:0 auto 12px;padding:11px;background:#0b0b0b;color:#fff;border:1px solid rgba(255,255,255,.16);font-size:12px;letter-spacing:1px}",
    ".rexmfa-btn{display:block;width:100%;max-width:260px;margin:0 auto 10px;padding:15px 18px;font-size:11px;font-weight:700;letter-spacing:2.6px;text-transform:uppercase;cursor:pointer;border:1px solid #32574a;background:#32574a;color:#fff;border-radius:0;min-height:48px}",
    ".rexmfa-btn:hover{background:#436d5d}",
    ".rexmfa-btn[disabled]{opacity:.5;cursor:default}",
    ".rexmfa-btn.ghost{background:transparent;color:rgba(255,255,255,.75);border-color:rgba(255,255,255,.18)}",
    ".rexmfa-btn.ghost:hover{border-color:rgba(255,255,255,.4)}",
    ".rexmfa-link{display:inline-block;margin-top:8px;padding:8px;background:none;border:0;color:rgba(255,255,255,.45);font-size:10px;letter-spacing:2px;text-transform:uppercase;cursor:pointer}",
    ".rexmfa-link:hover{color:#fff}",
    ".rexmfa-msg{min-height:20px;margin:0 auto 12px;font-size:12px;line-height:1.6;color:#d9a3a3}",
    ".rexmfa-msg.ok{color:#9fc5b4}",
    ".rexmfa-steps{margin:0 auto 20px;padding:0;max-width:400px;list-style:none;text-align:left;font-size:12px;line-height:1.7;color:rgba(255,255,255,.6)}",
    ".rexmfa-steps li{padding:6px 0 6px 26px;position:relative;border-bottom:1px solid rgba(255,255,255,.06)}",
    ".rexmfa-steps li span{position:absolute;left:0;top:6px;color:#436d5d;font-weight:700}",
    "@media (max-width:480px){.rexmfa-card{padding:34px 20px 26px}.rexmfa-qr img{width:160px;height:160px}.rexmfa-code{font-size:22px;letter-spacing:9px}}"
  ].join("");

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function friendlyError(err) {
    var m = String((err && (err.message || err.code)) || err || "");
    var s = err && err.status;
    if (s === 429 || /rate|too many/i.test(m)) return "Too many attempts. Wait a minute, then try again.";
    if (/invalid.*(code|totp)|code.*invalid|mfa_verification_failed/i.test(m) || s === 422) return "That code is not valid. Check the time on your phone and enter the newest code.";
    if (/expired/i.test(m)) return "The code expired. Enter the newest code from your app.";
    if (/aal2|insufficient/i.test(m) || s === 403) return "Verify your existing device first.";
    if (/fetch|network|failed to/i.test(m)) return "Connection problem. Check your internet and try again.";
    return "Verification could not be completed. Try again.";
  }

  function codeInput() {
    var i = el("input", { class: "rexmfa-code", type: "text", inputmode: "numeric", autocomplete: "one-time-code", pattern: "[0-9]*", maxlength: "6", "aria-label": "6-digit verification code", placeholder: "000000" });
    i.addEventListener("input", function () { i.value = i.value.replace(/\D/g, "").slice(0, 6); });
    return i;
  }

  var active = null;

  function gate(client, user, opts) {
    if (active) return active;
    opts = opts || {};
    var enforce = opts.enforce !== false;
    active = run(client, user, enforce).finally(function () { active = null; });
    return active;
  }

  async function run(client, user, enforce) {
    var mfa = client && client.auth && client.auth.mfa;
    if (!mfa) return !enforce;
    var aal = await mfa.getAuthenticatorAssuranceLevel();
    if (aal.error) throw aal.error;
    if (aal.data.currentLevel === "aal2") {
      var f0 = await mfa.listFactors();
      var verified0 = ((f0.data && f0.data.totp) || []).filter(function (f) { return f.status === "verified"; });
      if (verified0.length < 2 && !sessionStorage.getItem("rexmfa_backup_later")) {
        await new Overlay(client, user).backupPrompt();
      }
      return true;
    }
    var list = await mfa.listFactors();
    if (list.error) throw list.error;
    var verified = ((list.data && list.data.totp) || []).filter(function (f) { return f.status === "verified"; });
    var ov = new Overlay(client, user);
    if (verified.length) return ov.challenge(verified);
    return ov.enroll({ first: true, enforce: enforce });
  }

  function Overlay(client, user) {
    this.client = client; this.user = user;
    if (!document.getElementById("rexmfa-style")) document.head.appendChild(el("style", { id: "rexmfa-style", text: CSS }));
    this.root = el("div", { class: "rexmfa", role: "dialog", "aria-modal": "true", "aria-labelledby": "rexmfa-title" });
    this.card = el("div", { class: "rexmfa-card" });
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
    this.prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
  }
  Overlay.prototype.close = function () {
    document.documentElement.style.overflow = this.prevOverflow || "";
    this.root.remove();
  };
  Overlay.prototype.frame = function (title, intro) {
    this.card.innerHTML = "";
    this.card.appendChild(el("p", { class: "rexmfa-brand", text: "R-EX" }));
    this.card.appendChild(el("p", { class: "rexmfa-eyebrow", text: "ADMINISTRATION · TWO-STEP VERIFICATION" }));
    this.card.appendChild(el("h1", { id: "rexmfa-title", text: title }));
    if (intro) this.card.appendChild(el("p", { text: intro }));
  };
  Overlay.prototype.signOutButton = function (resolve) {
    var self = this;
    var b = el("button", { class: "rexmfa-link", type: "button", text: "Sign out" });
    b.onclick = async function () { try { await self.client.auth.signOut(); } catch (e) {} self.close(); resolve(false); };
    return b;
  };

  Overlay.prototype.challenge = function (factors) {
    var self = this, mfa = this.client.auth.mfa;
    return new Promise(function (resolve) {
      self.frame("ENTER YOUR CODE", "Open your authenticator app and enter the 6-digit code for R-EX Admin.");
      var select = null;
      if (factors.length > 1) {
        select = el("select", { class: "rexmfa-select", "aria-label": "Device" });
        factors.forEach(function (f, i) { select.appendChild(el("option", { value: f.id, text: (f.friendly_name || ("Device " + (i + 1))) })); });
        self.card.appendChild(select);
      }
      var input = codeInput(), msg = el("div", { class: "rexmfa-msg", role: "alert" });
      var btn = el("button", { class: "rexmfa-btn", type: "button", text: "Verify" });
      self.card.appendChild(input); self.card.appendChild(msg); self.card.appendChild(btn);
      self.card.appendChild(el("p", { text: "Lost your phone? Choose your backup device above. If you have no device, the account owner resets two-step verification from the Supabase dashboard." }));
      self.card.appendChild(self.signOutButton(resolve));
      async function submit() {
        if (input.value.length !== 6) { msg.textContent = "Enter all 6 digits."; return; }
        btn.disabled = true; msg.className = "rexmfa-msg"; msg.textContent = "";
        var factorId = select ? select.value : factors[0].id;
        var r = await mfa.challengeAndVerify({ factorId: factorId, code: input.value });
        if (r.error) { msg.textContent = friendlyError(r.error); input.value = ""; input.focus(); btn.disabled = false; return; }
        self.close(); resolve(true);
      }
      btn.onclick = submit;
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
      setTimeout(function () { input.focus(); }, 30);
    });
  };

  Overlay.prototype.enroll = function (o) {
    var self = this, mfa = this.client.auth.mfa;
    o = o || {};
    return new Promise(async function (resolve) {
      self.frame(o.first ? "SECURE YOUR ADMIN ACCOUNT" : "ADD A BACKUP DEVICE",
        o.first ? "Administrator access now requires a code from an authenticator app. This takes about a minute."
                : "A second device keeps you in if your phone is lost. Use a different phone, a tablet or a password manager.");
      var msg = el("div", { class: "rexmfa-msg", role: "alert" });
      try {
        var existing = await mfa.listFactors();
        var stale = ((existing.data && existing.data.all) || []).filter(function (f) { return f.factor_type === "totp" && f.status !== "verified"; });
        for (var i = 0; i < stale.length; i++) { await mfa.unenroll({ factorId: stale[i].id }); }
        var name = (o.first ? "R-EX Admin" : "R-EX Admin backup") + " " + new Date().toISOString().slice(0, 10) + " " + Math.random().toString(36).slice(2, 6);
        var en = await mfa.enroll({ factorType: "totp", friendlyName: name, issuer: "R-EX Admin" });
        if (en.error) throw en.error;
      } catch (e) {
        self.card.appendChild(el("div", { class: "rexmfa-msg", role: "alert", text: friendlyError(e) }));
        var retry = el("button", { class: "rexmfa-btn", type: "button", text: "Try again" });
        retry.onclick = function () { self.close(); resolve(o.first ? run(self.client, self.user, o.enforce) : true); };
        self.card.appendChild(retry);
        if (!o.first) self.card.appendChild(laterBtn());
        self.card.appendChild(self.signOutButton(resolve));
        return;
      }
      var factorId = en.data.id;
      var steps = el("ol", { class: "rexmfa-steps" });
      [["1", "Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password)."],
       ["2", "Scan the code below, or enter the setup key by hand."],
       ["3", "Enter the 6-digit code the app shows."]].forEach(function (s) {
        var li = el("li"); li.appendChild(el("span", { text: s[0] })); li.appendChild(document.createTextNode(s[1])); steps.appendChild(li);
      });
      self.card.appendChild(steps);
      var qr = el("div", { class: "rexmfa-qr" }); qr.appendChild(el("img", { src: en.data.totp.qr_code, alt: "Authenticator setup QR code" }));
      self.card.appendChild(qr);
      var sec = el("div", { class: "rexmfa-secret" });
      sec.appendChild(el("code", { text: en.data.totp.secret.replace(/(.{4})/g, "$1 ").trim() }));
      var copy = el("button", { class: "rexmfa-link", type: "button", text: "Copy key" });
      copy.onclick = function () { try { navigator.clipboard.writeText(en.data.totp.secret); copy.textContent = "Copied"; } catch (e) {} };
      sec.appendChild(copy);
      self.card.appendChild(sec);
      var input = codeInput(), btn = el("button", { class: "rexmfa-btn", type: "button", text: "Confirm device" });
      self.card.appendChild(input); self.card.appendChild(msg); self.card.appendChild(btn);
      function laterBtn() {
        var b = el("button", { class: "rexmfa-btn ghost", type: "button", text: o.first ? "Set up later" : "Later" });
        b.onclick = async function () {
          try { await mfa.unenroll({ factorId: factorId }); } catch (e) {}
          if (!o.first) sessionStorage.setItem("rexmfa_backup_later", "1");
          self.close(); resolve(o.first ? false : true);
        };
        return b;
      }
      if (!o.first || o.enforce === false) self.card.appendChild(laterBtn());
      self.card.appendChild(self.signOutButton(resolve));
      async function submit() {
        if (input.value.length !== 6) { msg.textContent = "Enter all 6 digits."; return; }
        btn.disabled = true; msg.className = "rexmfa-msg"; msg.textContent = "";
        var r = await mfa.challengeAndVerify({ factorId: factorId, code: input.value });
        if (r.error) { msg.textContent = friendlyError(r.error); input.value = ""; input.focus(); btn.disabled = false; return; }
        msg.className = "rexmfa-msg ok"; msg.textContent = "Device confirmed.";
        self.close();
        if (o.first) { await new Overlay(self.client, self.user).backupPrompt(); }
        resolve(true);
      }
      btn.onclick = submit;
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
    });
  };

  Overlay.prototype.backupPrompt = function () {
    var self = this;
    return new Promise(function (resolve) {
      self.frame("ADD A BACKUP DEVICE", "Only one device is protecting this account. If it is lost, access depends on a manual reset by the account owner.");
      var add = el("button", { class: "rexmfa-btn", type: "button", text: "Add backup device" });
      var later = el("button", { class: "rexmfa-btn ghost", type: "button", text: "Remind me next time" });
      add.onclick = async function () { self.close(); await new Overlay(self.client, self.user).enroll({ first: false }); resolve(true); };
      later.onclick = function () { sessionStorage.setItem("rexmfa_backup_later", "1"); self.close(); resolve(true); };
      self.card.appendChild(add); self.card.appendChild(later);
    });
  };

  window.RexAdminMFA = { gate: gate, version: "2026-12-14-enroll" };
})();

;/* R-EX Admin MFA hook | enrollment mode | loaded only on /admin as a page-level registered script.
 * Runs after the existing admin access check (event "rex:admin-ready"); does not modify the admin panel code.
 * No enforcement here: enforcement is a separate, later step (database aal2 + REX_ADMIN_MFA_ENFORCE). */
(function(){
  "use strict";
  if (window.__rexAdminMfaHook) return; window.__rexAdminMfaHook = true;
  function client(){ try { return (typeof rexSupabase !== "undefined" && rexSupabase) || window.rexSupabase || null; } catch (e) { return window.rexSupabase || null; } }
  function start(user){
    var sb = client(); if (!sb || !sb.auth || !sb.auth.mfa || !window.RexAdminMFA) return;
    window.RexAdminMFA.gate(sb, user || null, { enforce: window.REX_ADMIN_MFA_ENFORCE === true })
      .catch(function(e){ console.error("[R-EX] Admin MFA:", e && e.message ? e.message : e); });
  }
  window.addEventListener("rex:admin-ready", function(ev){ start(ev && ev.detail ? ev.detail.user : null); });
  function already(){ var p = document.getElementById("adminPage"); if (p && p.dataset.rexAdminAuthorized === "true") start(null); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", already); else already();
})();
