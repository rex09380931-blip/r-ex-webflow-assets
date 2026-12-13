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
;
function initAdminPage(){const page = document.getElementById("adminPage");if(!page||page.dataset.rexV2AdminBooted==="true")return;page.dataset.rexV2AdminBooted="true";const accessState =
document.getElementById("adminAccessState");const accessDenied =
document.getElementById("adminAccessDenied");const adminApp =
document.getElementById("adminApp");const adminUserEmail =
document.getElementById("adminUserEmail");const adminPageTitle =
document.getElementById("adminPageTitle");const logoutButton =
document.getElementById("adminLogoutBtn");const navigationButtons = Array.from(page.querySelectorAll("[data-admin-view]"));const openViewButtons = Array.from(page.querySelectorAll("[data-admin-open-view]"));const adminViews = Array.from(page.querySelectorAll("[data-admin-panel]"));const requiredElements =[accessState,accessDenied,adminApp,adminUserEmail,adminPageTitle,logoutButton];if(requiredElements.some(element => !element)){console.error("[R-EX] Admin HTML is incomplete.");return;}if(typeof rexSupabase === "undefined" ||
!rexSupabase?.auth){console.error("[R-EX] Supabase is unavailable on Admin page.");showAccessDenied("The administration service is currently unavailable.");return;}const VIEW_TITLES ={dashboard:"DASHBOARD",products:"PRODUCTS","add-product":"ADD PRODUCT",inventory:"INVENTORY",orders:"ORDERS",promos:"DISCOUNT CODES",loyalty:"R-EX REWARDS",customers:"CUSTOMERS"};
let currentAdminUser = null;let currentView = "dashboard";function showVerifyingAccess(){delete page.dataset.rexAdminAuthorized;accessState.hidden = false;accessDenied.hidden = true;adminApp.hidden = true;}function showAdminApp(user){page.dataset.rexAdminAuthorized="true";currentAdminUser = user;accessState.hidden = true;accessDenied.hidden = true;adminApp.hidden = false;adminUserEmail.textContent =
user?.email || "R-EX Admin";openAdminView(getRequestedView());window.__rexV2StartAuthorizedModules?.();if(typeof window.initAdminCoupons === "function"){window.initAdminCoupons(page);}if(typeof window.initAdminLoyalty === "function"){window.initAdminLoyalty(page);}}function showAccessDenied(messageText = ""){delete page.dataset.rexAdminAuthorized;accessState.hidden = true;adminApp.hidden = true;accessDenied.hidden = false;if(messageText){const deniedMessage =
accessDenied.querySelector("p:not(.admin-eyebrow)");if(deniedMessage){deniedMessage.textContent = messageText;}}}function normalizeView(viewName){const normalized =
String(viewName || "").trim().toLowerCase();return VIEW_TITLES[normalized]? normalized:"dashboard";}function getRequestedView(){const queryView =
new URLSearchParams(window.location.search).get("view");return normalizeView(queryView);}function updateAddressBar(viewName){const url =
new URL(window.location.href);if(viewName === "dashboard"){url.searchParams.delete("view");}else{url.searchParams.set("view",viewName);}window.history.replaceState({},document.title,url.pathname + url.search);}function openAdminView(viewName){const normalizedView =
normalizeView(viewName);currentView = normalizedView;navigationButtons.forEach(function(button){const isActive =
button.dataset.adminView === normalizedView;button.classList.toggle("active",isActive);button.setAttribute("aria-pressed",String(isActive));});adminViews.forEach(function(view){const isActive =
view.dataset.adminPanel === normalizedView;view.classList.toggle("active",isActive);view.hidden = !isActive;});adminPageTitle.textContent =
VIEW_TITLES[normalizedView];updateAddressBar(normalizedView);window.dispatchEvent(new CustomEvent("rex:admin-view-changed",{detail:{view:normalizedView}}));}async function getVerifiedUser(){
  const {data,error}=await rexSupabase.auth.getUser();
  if(error)throw error;
  return data?.user||null;
}async function getAdminProfile(userId){const{data,error}= await rexSupabase.from("profiles").select(`
id,email,role
`).eq("id",userId).maybeSingle();if(error){throw error;}return data || null;}async function verifyAdminAccess(){showVerifyingAccess();try{const user = await getVerifiedUser();if(!user){showAccessDenied("Please sign in with an administrator account.");return;}const profile =
await getAdminProfile(user.id);if(!profile ||
profile.role !== "admin"){showAccessDenied("This account does not have administrator permission.");return;}if(window.RexAdminMFA){const rexMfaOk=await window.RexAdminMFA.gate(rexSupabase,user,{enforce:window.REX_ADMIN_MFA_ENFORCE===true});if(!rexMfaOk){const {data:rexMfaSession}=await rexSupabase.auth.getSession();if(!rexMfaSession?.session||window.REX_ADMIN_MFA_ENFORCE===true){showAccessDenied("Two-step verification is required for administrator access.");return;}}}showAdminApp({...user,profile});window.dispatchEvent(new CustomEvent("rex:admin-ready",{detail:{user,profile}}));}catch(error){console.error("[R-EX] Admin access verification failed:",error);showAccessDenied("We could not verify your administrator access.");}}navigationButtons.forEach(function(button){button.addEventListener("click",function(){openAdminView(button.dataset.adminView);});});openViewButtons.forEach(function(button){button.addEventListener("click",function(){openAdminView(button.dataset.adminOpenView);});});logoutButton.addEventListener("click",async function(){logoutButton.disabled = true;const originalText =
logoutButton.innerHTML;logoutButton.innerHTML = `
<i class="fas fa-spinner fa-spin"></i>
<span>LOGGING OUT</span>
`;const{error}=
await rexSupabase.auth.signOut();if(error){console.error("[R-EX] Admin logout failed:",error);logoutButton.disabled = false;logoutButton.innerHTML =
originalText;return;}delete page.dataset.rexAdminAuthorized;currentAdminUser = null;window.location.href = "/";});rexSupabase.auth.onAuthStateChange(function(event,session){if(event === "SIGNED_OUT"){currentAdminUser = null;showAccessDenied("Your administrator session has ended.");return;}if(event === "SIGNED_IN" &&
session?.user){verifyAdminAccess();}});window.addEventListener("popstate",function(){if(!adminApp.hidden){openAdminView(getRequestedView());}});verifyAdminAccess();}function initAdminProducts(){const adminPage = document.getElementById("adminPage");if(!adminPage)return;const productsCount =
document.getElementById("adminProductsCount");const totalStock =
document.getElementById("adminTotalStock");const recentProducts =
document.getElementById("adminRecentProducts");const lowStockList =
document.getElementById("adminLowStockList");const productsTableBody =
document.getElementById("adminProductsTableBody");const inventoryTableBody =
document.getElementById("adminInventoryTableBody");const requiredElements =[productsCount,totalStock,recentProducts,lowStockList,productsTableBody,inventoryTableBody];if(requiredElements.some(element => !element)){console.error("[R-EX] Admin products HTML is incomplete.");return;}productsTableBody.addEventListener("click",async function(event){const editButton =
event.target.closest("[data-admin-edit-product]");if(editButton){const productId =
editButton.dataset.adminEditProduct;editButton.disabled = true;editButton.textContent = "LOADING...";try{const{data,error}=
await rexSupabase.from("products").select(`
*,product_images (
id,image_url,color_name,alt_text,sort_order,is_primary
),product_variants (
id,variant_sku,size,color_name,color_hex,stock_quantity,reserved_quantity,low_stock_threshold,is_active
)
`).eq("id",productId).single();if(error){throw error;}window.dispatchEvent(new CustomEvent("rex:admin-edit-product",{detail:{product:data}}));}catch(error){console.error("[R-EX] Could not load product for editing:",error);editButton.disabled = false;editButton.textContent = "EDIT";}return;}const deleteButton =
event.target.closest("[data-admin-delete-product]");if(!deleteButton)return;const productId =
deleteButton.dataset.adminDeleteProduct;const product =
products.find(item => item.id === productId);if(!product)return;const confirmed = window.confirm(`Delete "${product.name}" permanently?\n\nThis will also delete its images and inventory variants.`);if(!confirmed)return;deleteButton.disabled = true;deleteButton.textContent = "DELETING...";try{const{error}=
await rexSupabase.from("products").delete().eq("id",productId);if(error){throw error;}await refreshProducts();window.dispatchEvent(new CustomEvent("rex:admin-products-refresh"));console.info(`[R-EX] Product "${product.name}" deleted.`);}catch(error){console.error("[R-EX] Could not delete product:",error);deleteButton.disabled = false;deleteButton.textContent = "DELETE";window.alert(error?.message ||
"Could not delete the product.");}});if(typeof rexSupabase === "undefined" ||
!rexSupabase?.from){console.error("[R-EX] Supabase is unavailable for admin products.");return;}let products =[];function formatPrice(value){return `AED ${Number(value || 0).toLocaleString("en-US", {
minimumFractionDigits: 2,maximumFractionDigits: 2
})}`;}function escapeHtml(value){return String(value || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g, "&quot;")
.replace(/'/g, "&#039;");}
function getSortedImages(product) {
const images = Array.isArray(
product.product_images
)
? [...product.product_images]
: [];return images.sort(function (first, second) {
if (first.is_primary && !second.is_primary) {
return -1;}
if (!first.is_primary && second.is_primary) {
return 1;}
return (
Number(first.sort_order || 0) -
Number(second.sort_order || 0)
);});}
function getPrimaryImage(product) {
const images = getSortedImages(product);return images[0]?.image_url || "";}
function getVariants(product) {
return Array.isArray(product.product_variants)
? product.product_variants
: [];}
function getVariantAvailableStock(variant) {
const stock =
Number(variant.stock_quantity || 0);const reserved =
Number(variant.reserved_quantity || 0);return Math.max(0, stock - reserved);}
function getProductTotalStock(product) {
return getVariants(product).reduce(
function (total, variant) {
return total +
getVariantAvailableStock(variant);},0
);}
function getAllAvailableStock() {
return products.reduce(
function (total, product) {
return total +
getProductTotalStock(product);},0
);}
async function loadProducts() {
const {
data,error
} = await rexSupabase
.from("products")
.select(`
id,sku,slug,name,label,gender,category,price,currency,status,featured,created_at,sort_order,product_images (
id,image_url,color_name,alt_text,sort_order,is_primary
),product_variants (
id,variant_sku,size,color_name,color_hex,stock_quantity,reserved_quantity,low_stock_threshold,is_active
)
`)
.order("sort_order", {
ascending: true
})
.order("created_at", {
ascending: false
});if (error) {
throw error;}
products = Array.isArray(data)
? data
: [];}
function renderCounters() {
const activeProducts = products.filter(
product => product.status === "active"
);productsCount.textContent =
String(activeProducts.length);totalStock.textContent =
String(getAllAvailableStock());}
function renderRecentProducts() {
recentProducts.innerHTML = "";const recentItems = [...products]
.sort(function (first, second) {
return (
new Date(second.created_at).getTime() -
new Date(first.created_at).getTime()
);})
.slice(0, 5);if (!recentItems.length) {
recentProducts.innerHTML = `
<div class="admin-list-item">
<span>No products yet.</span>
</div>
`;return;}
recentItems.forEach(function (product) {
const item =
document.createElement("div");item.className = "admin-list-item";item.innerHTML = `
<div>
<strong>
${escapeHtml(product.name)}
</strong>
<small>
${escapeHtml(product.sku)}
</small>
</div>
<span>
${formatPrice(product.price)}
</span>
`;recentProducts.appendChild(item);});}
function renderLowStock() {
lowStockList.innerHTML = "";const lowStockVariants = [];products.forEach(function (product) {
getVariants(product).forEach(function (variant) {
if (variant.is_active === false) return;const available =
getVariantAvailableStock(variant);const threshold =
Number(
variant.low_stock_threshold || 0
);if (available <= threshold) {
lowStockVariants.push({
product,variant,available
});}
});});lowStockVariants.sort(function (first, second) {
return first.available - second.available;});const itemsToShow =
lowStockVariants.slice(0, 6);if (!itemsToShow.length) {
lowStockList.innerHTML = `
<div class="admin-list-item">
<span>No low-stock variants.</span>
</div>
`;return;}
itemsToShow.forEach(function (entry) {
const item =
document.createElement("div");item.className = "admin-list-item";item.innerHTML = `
<div>
<strong>
${escapeHtml(entry.product.name)}
</strong>
<small>
${escapeHtml(entry.variant.size)}
·
${escapeHtml(entry.variant.color_name)}
</small>
</div>
<span>
${entry.available} left
</span>
`;lowStockList.appendChild(item);});}
function renderProductsTable() {
productsTableBody.innerHTML = "";if (!products.length) {
productsTableBody.innerHTML = `
<tr>
<td colspan="7">
No products found.
</td>
</tr>
`;return;}
products.forEach(function (product) {
const row =
document.createElement("tr");const primaryImage =
getPrimaryImage(product);const productStock =
getProductTotalStock(product);row.innerHTML = `
<td>
<div class="admin-table-product">
${
primaryImage
? `
<img
src="${escapeHtml(primaryImage)}"
alt="${escapeHtml(product.name)}"
>
`
: `
<div
class="admin-table-product-placeholder">
</div>
`
}
<div>
<strong>
${escapeHtml(product.name)}
</strong>
<small>
${escapeHtml(product.label)}
</small>
</div>
</div>
</td>
<td>
${escapeHtml(product.sku)}
</td>
<td>
${escapeHtml(product.category)}
</td>
<td>
${formatPrice(product.price)}
</td>
<td>
<span class="admin-status ${escapeHtml(product.status)}">
${escapeHtml(product.status)}
</span>
</td>
<td>
${productStock}
</td>
<td>
<div class="admin-action-group">
<button
type="button"
class="admin-action-btn"
data-admin-edit-product="${escapeHtml(product.id)}">
EDIT
</button>
<button
type="button"
class="admin-action-btn danger"
data-admin-delete-product="${escapeHtml(product.id)}">
DELETE
</button>
</div>
</td>
`;productsTableBody.appendChild(row);});}
function showStockHistory(product,variant){
 const previous=document.getElementById("rexStockHistoryDialog");if(previous)previous.close();
 const d=document.createElement("dialog");d.id="rexStockHistoryDialog";d.style.cssText="width:min(920px,94vw);max-height:86vh;overflow:auto;padding:24px;border:1px solid #b9b1a4;background:#faf9f6;color:#1c211b;box-shadow:0 15px 60px #0003;font-family:inherit;box-sizing:border-box";
 const el=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n};
 const top=el("div");top.style.cssText="display:flex;justify-content:space-between;align-items:start;gap:12px";
 const heading=el("div");heading.append(el("h3","STOCK HISTORY"),el("p",product.name+" · "+variant.variant_sku+" · "+variant.size+" / "+variant.color_name));
 const btn=(t)=>{const b=el("button",t);b.type="button";b.style.cssText="padding:10px 14px;border:1px solid #1c211b;background:#1c211b;color:white;font:inherit;font-size:11px;cursor:pointer";return b};
 const close=btn("CLOSE");close.onclick=()=>d.close();top.append(heading,close);d.append(top);
 const summary=el("p","History shows recorded movements since the inventory audit was enabled.");summary.style.fontSize="12px";d.append(summary);
 const filter=el("select");for(const [v,t] of [["all","All movements"],["added","Stock added"],["removed","Stock removed"],["reserved","Reservations only"]])filter.append(new Option(t,v));filter.style.cssText="padding:8px;margin:8px 0;border:1px solid #b9b1a4;background:#fff";d.append(filter);
 const status=el("p","Loading…");status.setAttribute("role","status");d.append(status);
 const wrap=el("div");wrap.style.overflowX="auto";const table=el("table");table.style.cssText="width:100%;border-collapse:collapse;font-size:12px;text-align:left";
 const header=el("thead"),hr=el("tr");for(const t of ["DATE (UAE)","MOVEMENT","STOCK BEFORE","STOCK AFTER","RESERVED CHANGE","REASON"]) {const th=el("th",t);th.style.cssText="padding:10px 8px;border-bottom:1px solid #b9b1a4;white-space:nowrap";hr.append(th);}header.append(hr);const body=el("tbody");table.append(header,body);wrap.append(table);d.append(wrap);
 const more=btn("LOAD MORE");more.hidden=true;more.style.marginTop="12px";d.append(more);
 let offset=0,busy=false,hasMore=true,rows=[],generation=0;const pageSize=50;
 const signed=n=>n>0?"+"+n:String(n);
 function render(){body.replaceChildren();for(const m of rows){const delta=Number(m.stock_after)-Number(m.stock_before),rd=Number(m.reserved_after)-Number(m.reserved_before);const tr=el("tr");
 const vals=[new Date(m.created_at).toLocaleString("en-GB",{timeZone:"Asia/Dubai",dateStyle:"medium",timeStyle:"short"}),delta===0?"Reservation":signed(delta),m.stock_before,m.stock_after,signed(rd),m.reason];
 vals.forEach((v,i)=>{const td=el("td",String(v??"—"));td.style.cssText="padding:10px 8px;border-bottom:1px solid #ded9cf;vertical-align:top;overflow-wrap:anywhere";if(i===1){td.style.fontWeight="600";td.style.color=delta>0?"#20613b":delta<0?"#9b3030":"#625b50";}tr.append(td)});body.append(tr);}
 status.textContent=rows.length?"Showing "+rows.length+" recorded movement(s).":"No recorded movements for this filter.";more.hidden=!hasMore;
 }
 async function load(reset=false){if(reset){generation++;offset=0;rows=[];hasMore=true;busy=false;}if(busy||!hasMore)return;busy=true;more.disabled=true;status.textContent="Loading…";const g=generation;
 try{const r=await rexSupabase.from("rex_inventory_movements").select("id,created_at,stock_before,stock_after,reserved_before,reserved_after,reason").eq("variant_id",variant.id).order("id",{ascending:false}).range(offset,offset+pageSize-1);if(g!==generation||!d.open)return;if(r.error)throw r.error;const batch=r.data||[];offset+=batch.length;hasMore=batch.length===pageSize;
 const mode=filter.value;rows.push(...batch.filter(m=>mode==="all"||(mode==="added"&&m.stock_after>m.stock_before)||(mode==="removed"&&m.stock_after<m.stock_before)||(mode==="reserved"&&m.stock_after===m.stock_before&&m.reserved_after!==m.reserved_before)));render();if(hasMore&&!rows.length)status.textContent="No matches in this page. Load more to search earlier movements.";
 }catch(e){if(g===generation)status.textContent="Could not load history: "+(e.message||"Try again.");more.hidden=false;more.textContent="RETRY";}finally{if(g===generation){busy=false;more.disabled=false;}}}
 filter.onchange=()=>{more.textContent="LOAD MORE";load(true);};more.onclick=()=>{more.textContent="LOAD MORE";load();};d.addEventListener("close",()=>d.remove(),{once:true});document.body.append(d);d.showModal();load(true);
}
function renderInventoryTable() {
inventoryTableBody.innerHTML = "";const inventoryRows = [];products.forEach(function (product) {
getVariants(product).forEach(function (variant) {
inventoryRows.push({
product,variant
});});});if (!inventoryRows.length) {
inventoryTableBody.innerHTML = `
<tr>
<td colspan="7">
No inventory found.
</td>
</tr>
`;return;}
inventoryRows.forEach(function (entry) {
const product = entry.product;const variant = entry.variant;const stock =
Number(variant.stock_quantity || 0);const reserved =
Number(variant.reserved_quantity || 0);const available =
getVariantAvailableStock(variant);const row =
document.createElement("tr");row.innerHTML = `
<td>
${escapeHtml(product.name)}
</td>
<td>
${escapeHtml(variant.variant_sku)}
</td>
<td>
${escapeHtml(variant.size)}
</td>
<td>
${escapeHtml(variant.color_name)}
</td>
<td>
${stock}
</td>
<td>
${reserved}
</td>
<td>
${available}
<br><button type="button" data-rex-adjust>ADJUST STOCK</button><br><button type="button" data-rex-history style="margin-top:6px">STOCK HISTORY</button>
</td>
`;const adjust=row.querySelector("[data-rex-adjust]");adjust.addEventListener("click",async()=>{const raw=prompt("Stock change: positive to add, negative to remove");if(raw===null)return;const delta=Number(raw);if(!Number.isInteger(delta)||!delta)return;const reason=prompt("Reason for adjustment");if(!reason||reason.trim().length<3)return;adjust.disabled=true;try{const r=await rexSupabase.rpc("rex_admin_adjust_inventory",{p_variant:variant.id,p_delta:delta,p_expected_stock:stock,p_reason:reason.trim()});if(r.error)throw r.error;await refreshProducts();}catch(e){alert(e.message||"Adjustment failed");adjust.disabled=false;}});row.querySelector("[data-rex-history]").addEventListener("click",()=>showStockHistory(product,variant));inventoryTableBody.appendChild(row);});}
function renderAll() {
renderCounters();renderRecentProducts();renderLowStock();renderProductsTable();renderInventoryTable();}
async function initializeProducts() {
try {
await loadProducts();renderAll();console.info(
`[R-EX] Admin loaded ${products.length} product(s).`
);} catch (error) {
console.error(
"[R-EX]Could not load admin products:",error
);}
}
async function refreshProducts() {
try {
await loadProducts();renderAll();console.info(
"[R-EX]Admin product data refreshed."
);} catch (error) {
console.error(
"[R-EX]Could not refresh admin products:",error
);}
}
window.addEventListener(
"rex:admin-ready",initializeProducts,{
once: true
}
);window.addEventListener(
"rex:admin-products-refresh",refreshProducts
);window.addEventListener("rex:admin-view-changed",e=>{if(["inventory","products"].includes(e.detail?.view))refreshProducts();});}
function initAdminAddProduct() {
  function escapeHtml(value){return String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
const adminPage = document.getElementById("adminPage");const form = document.getElementById("adminProductForm");if (!adminPage || !form) return;const skuInput =
document.getElementById("adminProductSku");const nameInput =
document.getElementById("adminProductName");const slugInput =
document.getElementById("adminProductSlug");const labelInput =
document.getElementById("adminProductLabel");const genderInput =
document.getElementById("adminProductGender");const categoryInput =
document.getElementById("adminProductCategory");const priceInput =
document.getElementById("adminProductPrice");const statusInput =
document.getElementById("adminProductStatus");const descriptionInput =
document.getElementById("adminProductDescription");const longDescriptionInput =
document.getElementById(
"adminProductLongDescription"
);const materialsInput =
document.getElementById("adminProductMaterials");const featuredInput =
document.getElementById("adminProductFeatured");const addImageButton =
document.getElementById("adminAddImageField");const addVariantButton =
document.getElementById("adminAddVariantField");const imageFields =
document.getElementById("adminImageFields");const variantFields =
document.getElementById("adminVariantFields");const message =
document.getElementById(
"adminProductFormMessage"
);const submitButton =
form.querySelector('button[type="submit"]');const requiredElements = [
skuInput,nameInput,slugInput,labelInput,genderInput,categoryInput,priceInput,statusInput,descriptionInput,longDescriptionInput,materialsInput,featuredInput,addImageButton,addVariantButton,imageFields,variantFields,message,submitButton
];if (requiredElements.some(element => !element)) {
console.error(
"[R-EX]Add Product HTML is incomplete."
);return;}
if (
typeof rexSupabase === "undefined" ||
!rexSupabase?.from
) {
console.error(
"[R-EX]Supabase is unavailable."
);return;}
window.addEventListener(
"rex:admin-edit-product",function (event) {
const product =
event.detail?.product;if (product) {
loadProductIntoForm(product);}
}
);let imageFieldCount = 0;let variantFieldCount = 0;let editingProductId = null;let uploadBusy=false;let formEpoch=0;function normalizeSku(value) {
return String(value || "")
.trim()
.toUpperCase()
.replace(/\s+/g, "");}
function generateSlug(value) {
return String(value || "")
.trim()
.toLowerCase()
.replace(/&/g, "and")
.replace(/[^a-z0-9]+/g, "-")
.replace(/^-+|-+$/g, "");}
function normalizeSize(value) {
return String(value || "")
.trim()
.toUpperCase();}
function setMessage(text, type = "") {
message.textContent = text;message.classList.remove(
"success","error"
);if (type) {
message.classList.add(type);}
}
function setSubmitting(isSubmitting) {
submitButton.disabled = isSubmitting || uploadBusy;submitButton.textContent =
isSubmitting
? (editingProductId
? "UPDATING PRODUCT..."
: "SAVING PRODUCT...")
: (editingProductId
? "UPDATE PRODUCT"
: "SAVE PRODUCT");}
function createImageField(values = {}) {
imageFieldCount += 1;const row = document.createElement("div");row.className =
"admin-dynamic-row image-row";row.dataset.imageRow =
String(imageFieldCount);row.innerHTML = `
<label>
<span>IMAGE URL</span>
<input
type="url"
class="admin-image-url"
placeholder="https://..."
value="${escapeHtml(values.imageUrl || "")}"
required
>
</label>
<label>
<span>COLOR</span>
<input
type="text"
class="admin-image-color"
placeholder="Black"
value="${escapeHtml(values.colorName || "")}"
>
</label>
<label>
<span>SORT ORDER</span>
<input
type="number"
class="admin-image-order"
min="1"
value="${values.sortOrder || imageFieldCount}"
required
>
</label>
<label>
<span>PRIMARY</span>
<select class="admin-image-primary">
<option
value="false"
${values.isPrimary ? "" : "selected"}>
No
</option>
<option
value="true"
${values.isPrimary ? "selected" : ""}>
Yes
</option>
</select>
</label>
<button
type="button"
class="admin-remove-row-btn"
aria-label="Remove image">
×
</button>
`;const primarySelect =
row.querySelector(".admin-image-primary");const removeButton =
row.querySelector(".admin-remove-row-btn");primarySelect.addEventListener(
"change",function () {
if (primarySelect.value !== "true") {
return;}
imageFields
.querySelectorAll(".admin-image-primary")
.forEach(function (otherSelect) {
if (otherSelect !== primarySelect && otherSelect.parentElement.parentElement.querySelector(".admin-image-color")?.value.trim().toLowerCase() === row.querySelector(".admin-image-color").value.trim().toLowerCase()) {
otherSelect.value = "false";}
});}
);removeButton.addEventListener(
"click",function () {
row.remove();ensureAtLeastOneImage();}
);imageFields.appendChild(row);attachImagePreview(row);return row;}
function attachImagePreview(row){
const url=row.querySelector(".admin-image-url"),img=document.createElement("img");img.alt="Product image preview";img.loading="lazy";img.style.cssText="width:76px;height:94px;object-fit:contain;background:#eeeae1;display:none";row.appendChild(img);
function refresh(){try{const u=new URL(url.value);if(!["http:","https:"].includes(u.protocol))throw Error();img.src=u.href;img.style.display="block";}catch{img.removeAttribute("src");img.style.display="none";}}
img.addEventListener("error",()=>{img.style.display="none";});url.addEventListener("input",refresh);refresh();
}
const uploadPanel=document.createElement("div");uploadPanel.style.cssText="border:1px dashed #aaa396;padding:20px;margin:0 0 16px;text-align:center;background:#f5f3ed";
const uploadTitle=document.createElement("strong");uploadTitle.textContent="UPLOAD PRODUCT IMAGES";
const uploadHint=document.createElement("p");uploadHint.textContent="Drag and drop or select JPG, PNG, WEBP · up to 5 MB each";
const colorInput=document.createElement("select");colorInput.setAttribute("aria-label","Image color");colorInput.style.cssText="max-width:100%;margin:8px;padding:9px";
const chooser=document.createElement("input");chooser.type="file";chooser.accept="image/jpeg,image/png,image/webp";chooser.multiple=true;chooser.hidden=true;
const uploadBtn=document.createElement("button");uploadBtn.type="button";uploadBtn.textContent="SELECT IMAGES";uploadBtn.style.cssText="padding:12px 20px;background:#20251e;color:white;border:0;cursor:pointer";
const uploadStatus=document.createElement("p");uploadStatus.setAttribute("role","status");uploadStatus.setAttribute("aria-live","polite");
uploadPanel.append(uploadTitle,uploadHint,colorInput,uploadBtn,chooser,uploadStatus);imageFields.before(uploadPanel);addImageButton.textContent="+ ADD IMAGE URL";
function syncUploadColors(){const current=colorInput.value;const colors=[...new Set(Array.from(variantFields.querySelectorAll(".admin-variant-color")).map(e=>e.value.trim()).filter(Boolean))];colorInput.replaceChildren();for(const value of colors){const o=document.createElement("option");o.value=value;o.textContent=value;colorInput.append(o);}if(colors.includes(current))colorInput.value=current;}
variantFields.addEventListener("input",syncUploadColors);new MutationObserver(syncUploadColors).observe(variantFields,{childList:true});syncUploadColors();
uploadBtn.addEventListener("click",()=>{syncUploadColors();chooser.click();});
chooser.addEventListener("change",()=>{const files=Array.from(chooser.files||[]);chooser.value="";void uploadImages(files);});
uploadPanel.addEventListener("dragover",e=>e.preventDefault());
uploadPanel.addEventListener("drop",e=>{e.preventDefault();syncUploadColors();void uploadImages(Array.from(e.dataTransfer.files||[]));});
async function uploadImages(files){
if(uploadBusy||submitButton.disabled||!files.length)return;const color=colorInput.value;if(!color){uploadStatus.textContent="Set product colors in Sizes & Stock first.";return;}
const epoch=formEpoch,allowed={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};uploadBusy=true;uploadBtn.disabled=true;colorInput.disabled=true;submitButton.disabled=true;
let ok=0,errors=[];try{for(const file of files){
if(epoch!==formEpoch)break;if(!allowed[file.type]||file.size>5242880||file.size===0){errors.push(file.name+": invalid type or size");continue;}
uploadStatus.textContent="Uploading "+(ok+errors.length+1)+" of "+files.length+"…";
try{const path="products/"+crypto.randomUUID()+"."+allowed[file.type];const bucket=rexSupabase.storage.from("rex-product-images");
const {error}=await bucket.upload(path,file,{contentType:file.type,upsert:false,cacheControl:"3600"});if(error)throw error;
if(epoch!==formEpoch){errors.push(file.name+": form changed; upload not attached");break;}
const url=bucket.getPublicUrl(path).data.publicUrl;const rows=Array.from(imageFields.querySelectorAll("[data-image-row]"));let row=rows.find(r=>!r.querySelector(".admin-image-url").value.trim());
if(!row){row=createImageField({imageUrl:url,colorName:color,sortOrder:Math.max(0,...rows.map(r=>Number(r.querySelector(".admin-image-order").value)||0))+1,isPrimary:!rows.some(r=>r.querySelector(".admin-image-primary").value==="true"&&r.querySelector(".admin-image-color").value.trim().toLowerCase()===String(color||"").trim().toLowerCase())});}
else{const input=row.querySelector(".admin-image-url");input.value=url;row.querySelector(".admin-image-color").value=color;input.dispatchEvent(new Event("input",{bubbles:true}));}ok++;
}catch(e){errors.push(file.name+": "+(e.message||"upload failed"));}}}finally{uploadBusy=false;uploadBtn.disabled=false;colorInput.disabled=false;submitButton.disabled=false;uploadStatus.textContent=ok+" uploaded. "+(errors.length?errors.join(" | "):"Save product to keep the image links.");}}
function ensureAtLeastOneImage() {
if (!imageFields.children.length) {
createImageField({
isPrimary: true
});}
}
function getImagesFromForm() {
const rows = Array.from(
imageFields.querySelectorAll(
"[data-image-row]"
)
);return rows
.map(function (row, index) {
const imageUrl =
row
.querySelector(".admin-image-url")
?.value
.trim() || "";const colorName =
row
.querySelector(".admin-image-color")
?.value
.trim() || null;const sortOrder = Math.max(
1,Number(
row.querySelector(
".admin-image-order"
)?.value || index + 1
)
);const isPrimary =
row.querySelector(
".admin-image-primary"
)?.value === "true";return {
imageUrl,colorName,sortOrder,isPrimary
};})
.filter(image => image.imageUrl);}
function createVariantField(values = {}) {
variantFieldCount += 1;const row = document.createElement("div");if(values.expectedStock!=null)row.dataset.expectedStock=String(values.expectedStock);row.className = "admin-dynamic-row";row.dataset.variantRow =
String(variantFieldCount);row.innerHTML = `
<label>
<span>SIZE</span>
<input
type="text"
class="admin-variant-size"
placeholder="S"
value="${escapeHtml(values.size || "")}"
required
>
</label>
<label>
<span>COLOR</span>
<input
type="text"
class="admin-variant-color"
placeholder="Black"
value="${escapeHtml(values.colorName || "Black")}"
required
>
</label>
<label>
<span>COLOR HEX</span>
<input
type="text"
class="admin-variant-color-hex"
placeholder="#000000"
value="${escapeHtml(values.colorHex || "#000000")}"
>
</label>
<label>
<span>${values.expectedStock!=null?"CURRENT STOCK · MANAGE IN INVENTORY":"INITIAL STOCK"}</span>
<input
type="number"
class="admin-variant-stock"
min="0"
value="${values.stockQuantity ?? 0}"
${values.expectedStock!=null?"readonly":""}
required
>
</label>
<button
type="button"
class="admin-remove-row-btn"
aria-label="Remove size">
×
</button>
`;const removeButton =
row.querySelector(".admin-remove-row-btn");removeButton.addEventListener(
"click",function () {
row.remove();ensureAtLeastOneVariant();}
);variantFields.appendChild(row);}
function ensureAtLeastOneVariant() {
if (!variantFields.children.length) {
createVariantField({
size: "S"
});}
}
function getVariantsFromForm(productSku) {
const rows = Array.from(
variantFields.querySelectorAll(
"[data-variant-row]"
)
);return rows
.map(function (row) {
const size = normalizeSize(
row.querySelector(
".admin-variant-size"
)?.value
);const colorName =
row
.querySelector(
".admin-variant-color"
)
?.value
.trim() || "Default";const colorHex =
row
.querySelector(
".admin-variant-color-hex"
)
?.value
.trim() || null;const stockQuantity = Math.max(
0,Number(
row.querySelector(
".admin-variant-stock"
)?.value || 0
)
);const colorCode = colorName
.trim()
.toUpperCase()
.replace(/[^A-Z0-9]/g, "")
.slice(0, 3) || "DEF";return {
variantSku:
`${productSku}-${size}-${colorCode}`,size,colorName,colorHex,stockQuantity,expectedStock:row.dataset.expectedStock===undefined?null:Number(row.dataset.expectedStock)
};})
.filter(variant => variant.size);}
function resetProductForm() {
formEpoch++;form.reset();editingProductId = null;labelInput.value = "R-EX MEN";genderInput.value = "men";categoryInput.value = "t-shirts";statusInput.value = "draft";imageFields.innerHTML = "";variantFields.innerHTML = "";imageFieldCount = 0;variantFieldCount = 0;createImageField({
isPrimary: true
});["S", "M", "L", "XL"].forEach(
function (size) {
createVariantField({
size,colorName: "Black",colorHex: "#000000",stockQuantity: 0
});}
);submitButton.textContent = "SAVE PRODUCT";delete slugInput.dataset.editedManually;}
nameInput.addEventListener(
"input",function () {
if (
!slugInput.dataset.editedManually
) {
slugInput.value =
generateSlug(nameInput.value);}
}
);slugInput.addEventListener(
"input",function () {
slugInput.dataset.editedManually =
"true";slugInput.value =
generateSlug(slugInput.value);}
);skuInput.addEventListener(
"input",function () {
skuInput.value =
normalizeSku(skuInput.value);}
);addImageButton.addEventListener(
"click",function () {
createImageField({
isPrimary:
imageFields.children.length === 0
});}
);addVariantButton.addEventListener(
"click",function () {
createVariantField();}
);async function deleteProductIfCreated(
productId
) {
if (!productId) return;try {
await rexSupabase
.from("products")
.delete()
.eq("id", productId);} catch (error) {
console.error(
"[R-EX]Could not roll back product:",error
);}
}
function loadProductIntoForm(product) {
if (!product) return;formEpoch++;editingProductId = product.id;skuInput.value = product.sku || "";nameInput.value = product.name || "";slugInput.value = product.slug || "";labelInput.value = product.label || "R-EX MEN";genderInput.value = product.gender || "men";categoryInput.value = product.category || "t-shirts";priceInput.value = Number(product.price || 0);statusInput.value = product.status || "draft";descriptionInput.value =
product.description || "";longDescriptionInput.value =
product.long_description || "";materialsInput.value =
product.materials || "";featuredInput.checked =
Boolean(product.featured);slugInput.dataset.editedManually = "true";imageFields.innerHTML = "";variantFields.innerHTML = "";imageFieldCount = 0;variantFieldCount = 0;const images = Array.isArray(product.product_images)
? [...product.product_images].sort(function (a, b) {
return Number(a.sort_order || 0) -
Number(b.sort_order || 0);})
: [];images.forEach(function (image) {
createImageField({
imageUrl: image.image_url,colorName: image.color_name || "",sortOrder: image.sort_order,isPrimary: image.is_primary
});});if (!images.length) {
createImageField({
isPrimary: true
});}
const variants = Array.isArray(product.product_variants)
? product.product_variants.filter(v=>v.is_active!==false)
: [];variants.forEach(function (variant) {
createVariantField({
size: variant.size,colorName: variant.color_name,colorHex: variant.color_hex,stockQuantity: variant.stock_quantity,expectedStock:variant.stock_quantity
});});if (!variants.length) {
createVariantField({
size: "S",stockQuantity: 0
});}
submitButton.textContent = "UPDATE PRODUCT";setMessage(
`Editing ${product.name}`,"success"
);document
.querySelector('[data-admin-view="add-product"]')
?.click();window.scrollTo({
top: 0,behavior: "smooth"
});}
form.addEventListener(
"submit",async function (event) {
event.preventDefault();if(uploadBusy){setMessage("Wait for image uploads to finish.","error");return;}const sku =
normalizeSku(skuInput.value);const name =
nameInput.value.trim();const slug =
generateSlug(slugInput.value);const price =
Number(priceInput.value);const images =
getImagesFromForm();const variants =
getVariantsFromForm(sku);if (!sku || !name || !slug) {
setMessage(
"SKU,product name and slug are required.","error"
);return;}
if (
!Number.isFinite(price) ||
price < 0
) {
setMessage(
"Enter a valid product price.","error"
);return;}
if (!images.length) {
setMessage(
"Add at least one product image.","error"
);return;}
if (!variants.length) {
setMessage(
"Add at least one size and stock variant.","error"
);return;}
const groups=new Map();for(const image of images){const key=String(image.colorName||"").trim().toLowerCase();if(!groups.has(key))groups.set(key,[]);groups.get(key).push(image);}for(const group of groups.values()){const primary=group.filter(i=>i.isPrimary);if(primary.length>1){setMessage("Only one primary image per color.","error");return;}if(!primary.length)group.slice().sort((a,b)=>a.sortOrder-b.sortOrder)[0].isPrimary=true;}
const variantSkus =
variants.map(
variant => variant.variantSku
);const hasDuplicateVariants =
new Set(variantSkus).size !==
variantSkus.length;if (hasDuplicateVariants) {
setMessage(
"Duplicate size and color variants were found.","error"
);return;}
setSubmitting(true);setMessage(
"Creating product..."
);let createdProductId = null;try {
const productPayload = {
sku,slug,name,label:
labelInput.value.trim() ||
"R-EX",gender:
genderInput.value,category:
categoryInput.value,price,currency: "AED",description:
descriptionInput.value.trim() ||
null,long_description:
longDescriptionInput.value.trim() ||
null,materials:
materialsInput.value.trim() ||
null,status:
statusInput.value,featured:
featuredInput.checked
};
const imageRecords=images.map(i=>({image_url:i.imageUrl,color_name:i.colorName,alt_text:name+" product image",sort_order:i.sortOrder,is_primary:i.isPrimary}));
const variantRecords=variants.map(v=>({variant_sku:v.variantSku,size:v.size,color_name:v.colorName,color_hex:v.colorHex,stock_quantity:v.stockQuantity,expected_stock:v.expectedStock}));
const {data:savedId,error:saveError}=await rexSupabase.rpc("rex_admin_save_product_v3",{p_product_id:editingProductId,p_product:productPayload,p_images:imageRecords,p_variants:variantRecords});
if(saveError)throw saveError;
if(!savedId)throw new Error("Product save returned no ID.");
const wasEditing =
Boolean(editingProductId);setMessage(
wasEditing
? `${name} was updated successfully.`
: `${name} was created successfully.`,"success"
);window.dispatchEvent(
new CustomEvent(
"rex:admin-products-refresh"
)
);resetProductForm();setTimeout(function () {
const productsButton =
document.querySelector(
'[data-admin-view="products"]'
);if (productsButton) {
productsButton.click();}
}, 900);} catch (error) {
console.error(
"[R-EX]Product creation failed:",error
);const errorMessage =
error?.message ||
"Could not create the product.";setMessage(
errorMessage,"error"
);} finally {
setSubmitting(false);}
}
);resetProductForm();}
window.initAdminLoyalty = function initAdminLoyalty(page) {
if (!page || page.dataset.rexLoyaltyAdminInitialized === "true") return;page.dataset.rexLoyaltyAdminInitialized = "true";const body = page.querySelector("#adminLoyaltyTableBody");const search = page.querySelector("#adminLoyaltySearchInput");const refresh = page.querySelector("#adminLoyaltyRefreshBtn");const retry = page.querySelector("#adminLoyaltyRetryBtn");const loading = page.querySelector("#adminLoyaltyLoading");const errorBox = page.querySelector("#adminLoyaltyError");const errorMessage = page.querySelector("#adminLoyaltyErrorMessage");const empty = page.querySelector("#adminLoyaltyEmpty");const tableWrap = page.querySelector("#adminLoyaltyTableWrap");const memberCount = page.querySelector("#adminLoyaltyMemberCount");const pointsTotal = page.querySelector("#adminLoyaltyPointsTotal");const cashbackTotal = page.querySelector("#adminLoyaltyCashbackTotal");const detail = page.querySelector("#adminLoyaltyDetail");const closeDetail = page.querySelector("#adminLoyaltyCloseDetail");const copyIdButton = page.querySelector("#adminLoyaltyCopyId");const copyIdStatus = page.querySelector("#adminLoyaltyCopyStatus");const ledgerBody = page.querySelector("#adminLoyaltyLedgerBody");const ledgerLoading = page.querySelector("#adminLoyaltyLedgerLoading");const ledgerError = page.querySelector("#adminLoyaltyLedgerError");const ledgerEmpty = page.querySelector("#adminLoyaltyLedgerEmpty");const ledgerWrap = page.querySelector("#adminLoyaltyLedgerWrap");const adjustToggle = page.querySelector("#adminLoyaltyAdjustToggle");const adjustForm = page.querySelector("#adminLoyaltyAdjustForm");const adjustType = page.querySelector("#adminLoyaltyAdjustType");const adjustOperation = page.querySelector("#adminLoyaltyAdjustOperation");const adjustAmount = page.querySelector("#adminLoyaltyAdjustAmount");const adjustReason = page.querySelector("#adminLoyaltyAdjustReason");const adjustSubmit = page.querySelector("#adminLoyaltyAdjustSubmit");const adjustStatus = page.querySelector("#adminLoyaltyAdjustStatus");const couponToggle = page.querySelector("#adminLoyaltyCouponToggle");const couponForm = page.querySelector("#adminLoyaltyCouponForm");const couponAmount = page.querySelector("#adminLoyaltyCouponAmount");const couponDays = page.querySelector("#adminLoyaltyCouponDays");const couponReason = page.querySelector("#adminLoyaltyCouponReason");const couponSubmit = page.querySelector("#adminLoyaltyCouponSubmit");const couponStatus = page.querySelector("#adminLoyaltyCouponStatus");const tierToggle = page.querySelector("#adminLoyaltyTierToggle");const tierForm = page.querySelector("#adminLoyaltyTierForm");const tierSelect = page.querySelector("#adminLoyaltyTierSelect");const tierMonths = page.querySelector("#adminLoyaltyTierMonths");const tierReason = page.querySelector("#adminLoyaltyTierReason");const tierSubmit = page.querySelector("#adminLoyaltyTierSubmit");const tierStatus = page.querySelector("#adminLoyaltyTierStatus");const required = [
body, search, refresh, retry, loading, errorBox, errorMessage,empty, tableWrap, memberCount, pointsTotal, cashbackTotal,detail, closeDetail, copyIdButton, copyIdStatus, ledgerBody, ledgerLoading, ledgerError,ledgerEmpty, ledgerWrap, adjustToggle, adjustForm, adjustType,adjustOperation, adjustAmount, adjustReason, adjustSubmit, adjustStatus,couponToggle, couponForm, couponAmount, couponDays, couponReason,couponSubmit, couponStatus, tierToggle, tierForm, tierSelect,tierMonths, tierReason, tierSubmit, tierStatus
];if (required.some(function (node) { return !node; })) {
console.error("[R-EX]Rewards admin HTML is incomplete.");return;}
const state = { accounts: [], loading: false, selectedUserId: null };const tierLabels = {
member: "Classic",matt: "Silver",matt_vip: "Gold",elite: "Platinum"
};function tierSelectValue(value) {
const key = String(value || "member").toLowerCase().replace(/[^a-z0-9]/g, "");if (key.indexOf("elite") >= 0) return "elite";if (key.indexOf("vip") >= 0) return "matt_vip";if (key.indexOf("matt") >= 0) return "matt";return "member";}
function tierLabel(value) {
const key = String(value || "member").toLowerCase().replace(/[^a-z]/g, "");if (key.indexOf("elite") >= 0) return tierLabels.elite;if (key.indexOf("vip") >= 0) return tierLabels.matt_vip;if (key.indexOf("matt") >= 0) return tierLabels.matt;return tierLabels.member;}
function number(value) {
return Number(value || 0).toLocaleString("en-US");}
function money(value) {
return "AED " + Number(value || 0).toLocaleString("en-AE", {
minimumFractionDigits: 2,maximumFractionDigits: 2
});}
function addCell(row, value, className) {
const cell = document.createElement("td");if (className) cell.className = className;cell.textContent = value == null || value === "" ? "—" : String(value);row.appendChild(cell);return cell;}
function profileFor(userId) {
return state.accounts.find(function (account) {
return account.user_id === userId;}) || {};}
function cashbackFor(account) {
return Math.max(
0,(Number(account.cashback_balance) || 0) -
(Number(account.cashback_reserved) || 0)
);}
function renderMembers() {
const term = search.value.trim().toLowerCase();
body.replaceChildren();

if (!term) {
tableWrap.hidden = true;
empty.hidden = true;
detail.hidden = true;
state.selectedUserId = null;
return;
}

const matches = state.accounts.filter(function (account) {
const profile = profileFor(account.user_id);
const content = [
account.member_code,
account.user_id,
profile.full_name,
profile.email,
profile.phone,
account.current_tier
].join(" ").toLowerCase();
return content.indexOf(term) >= 0;
});

empty.hidden = matches.length !== 0;
tableWrap.hidden = matches.length === 0 || matches.length === 1;

if (matches.length === 1) {
const matchedUserId = matches[0].user_id;
if (state.selectedUserId !== matchedUserId) {
showMember(matchedUserId);
}
return;
}

detail.hidden = true;
state.selectedUserId = null;

matches.forEach(function (account) {
const profile = profileFor(account.user_id);
const row = document.createElement("tr");
addCell(row, account.member_code || "—");
addCell(row, profile.full_name || "R-EX Customer");
addCell(row, profile.email || "—");
const tierCell = addCell(row, tierLabel(account.current_tier));
const badge = document.createElement("span");
badge.className = "admin-loyalty-tier";
badge.textContent = tierLabel(account.current_tier);
tierCell.replaceChildren(badge);
addCell(row, number(account.points_balance));
addCell(row, money(cashbackFor(account)));

const actionCell = document.createElement("td");
const button = document.createElement("button");
button.type = "button";
button.className = "admin-loyalty-open";
button.dataset.loyaltyUserId = account.user_id;
button.textContent = "VIEW";
actionCell.appendChild(button);
row.appendChild(actionCell);
body.appendChild(row);
});
}
async function loadMembers() {
if (state.loading) return;state.loading = true;refresh.disabled = true;retry.disabled = true;loading.hidden = false;errorBox.hidden = true;empty.hidden = true;tableWrap.hidden = true;const accountsResult = await rexSupabase
.rpc("admin_list_loyalty_members");if (accountsResult.error) {
console.error("[R-EX]Could not load Rewards accounts:", accountsResult.error);errorMessage.textContent = accountsResult.error.message || "Rewards RPC failed.";loading.hidden = true;errorBox.hidden = false;state.loading = false;refresh.disabled = false;retry.disabled = false;return;}
state.accounts = (accountsResult.data || []).sort(function (a, b) {
return (Number(b.lifetime_points_earned) || 0) -
(Number(a.lifetime_points_earned) || 0);});memberCount.textContent = number(state.accounts.length);pointsTotal.textContent = number(state.accounts.reduce(function (sum, account) {
return sum + (Number(account.points_balance) || 0);}, 0));cashbackTotal.textContent = money(state.accounts.reduce(function (sum, account) {
return sum + cashbackFor(account);}, 0));loading.hidden = true;state.loading = false;refresh.disabled = false;retry.disabled = false;renderMembers();}
function readValue(record, keys) {
for (const key of keys) {
if (record[key] !== undefined && record[key] !== null && record[key] !== "") {
return record[key];}
}
return null;}
function displayDate(value) {
if (!value) return "—";const date = new Date(value);return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();}
async function showMember(userId) {
const account = state.accounts.find(function (item) {
return item.user_id === userId;});if (!account) return;const profile = profileFor(userId);state.selectedUserId = userId;adjustForm.hidden = true;adjustForm.reset();adjustStatus.textContent = "";couponForm.hidden = true;couponForm.reset();couponDays.value = "10";couponStatus.textContent = "";tierForm.hidden = true;tierForm.reset();tierMonths.value = "12";tierStatus.textContent = "";copyIdStatus.textContent = "";copyIdButton.textContent = "COPY";copyIdButton.disabled = !account.member_code;detail.hidden = false;page.querySelector("#adminLoyaltyDetailName").textContent =
profile.full_name || "R-EX Customer";page.querySelector("#adminLoyaltyDetailMeta").textContent =
profile.email || userId;page.querySelector("#adminLoyaltyDetailCode").textContent =
account.member_code || "—";page.querySelector("#adminLoyaltyDetailTier").textContent =
tierLabel(account.current_tier);page.querySelector("#adminLoyaltyDetailPoints").textContent =
number(account.points_balance);page.querySelector("#adminLoyaltyDetailCashback").textContent =
money(cashbackFor(account));ledgerBody.replaceChildren();ledgerWrap.hidden = true;ledgerError.hidden = true;ledgerEmpty.hidden = true;ledgerLoading.hidden = false;const result = await rexSupabase
.from("loyalty_ledger")
.select("*")
.eq("user_id", userId)
.order("created_at", { ascending: false });ledgerLoading.hidden = true;if (result.error) {
console.error("[R-EX]Could not load Rewards activity:", result.error);ledgerError.textContent =
"Could not load the ledger.Confirm the loyalty_ledger admin read policy and ledger columns.";ledgerError.hidden = false;return;}
const entries = result.data || [];entries.sort(function (a, b) {
const dateA = new Date(readValue(a, ["created_at", "inserted_at", "created_on"]) || 0).getTime();const dateB = new Date(readValue(b, ["created_at", "inserted_at", "created_on"]) || 0).getTime();return dateB - dateA;});ledgerEmpty.hidden = entries.length !== 0;ledgerWrap.hidden = entries.length === 0;entries.forEach(function (entry) {
const row = document.createElement("tr");const rewardType = String(entry.reward_type || "").toLowerCase();const amount = Number(entry.amount) || 0;const balanceAfter = Number(entry.balance_after) || 0;const amountText = rewardType === "points"
? ((amount > 0 ? "+" : "") + number(amount) + " pts")
: ((amount > 0 ? "+" : "") + money(amount));const balanceText = rewardType === "points"
? (number(balanceAfter) + " pts")
: money(balanceAfter);addCell(row, displayDate(entry.created_at));addCell(row, rewardType === "points" ? "POINTS" : rewardType === "cashback" ? "CASHBACK" : (entry.reward_type || "—"));addCell(row, entry.entry_type || "—");addCell(row, amountText);addCell(row, balanceText);addCell(row, entry.reason || "—");addCell(row, displayDate(entry.expires_at));addCell(row, entry.order_id || entry.source_key || "—");ledgerBody.appendChild(row);});ledgerWrap.hidden = entries.length === 0;detail.scrollIntoView({ behavior: "smooth", block: "start" });}
async function copyMemberId(value) {
if (navigator.clipboard && window.isSecureContext) {
await navigator.clipboard.writeText(value);return;}
const temporary = document.createElement("textarea");temporary.value = value;temporary.setAttribute("readonly", "");temporary.style.position = "fixed";temporary.style.opacity = "0";document.body.appendChild(temporary);temporary.select();const copied = document.execCommand("copy");temporary.remove();if (!copied) throw new Error("Copy is unavailable in this browser.");}
copyIdButton.addEventListener("click", async function () {
const memberId = page.querySelector("#adminLoyaltyDetailCode").textContent.trim();if (!memberId || memberId === "—") return;try {
await copyMemberId(memberId);copyIdButton.textContent = "COPIED";copyIdStatus.textContent = "Member ID copied";} catch (error) {
console.error("[R-EX]Could not copy member ID:", error);copyIdStatus.textContent = "Could not copy.Select the ID and copy it manually.";}
});adjustToggle.addEventListener("click", function () {
adjustForm.hidden = !adjustForm.hidden;adjustStatus.textContent = "";if (!adjustForm.hidden) adjustAmount.focus();});adjustType.addEventListener("change", function () {
const isPoints = adjustType.value === "points";adjustAmount.min = isPoints ? "1" : "0.01";adjustAmount.step = isPoints ? "1" : "0.01";adjustAmount.placeholder = isPoints ? "Whole points" : "0.00";adjustAmount.value = "";});adjustForm.addEventListener("submit", async function (event) {
event.preventDefault();const userId = state.selectedUserId;const amount = Number(adjustAmount.value);const reason = adjustReason.value.trim();if (!userId || !Number.isFinite(amount) || amount <= 0 || !reason) {
adjustStatus.textContent = "Enter a valid amount and reason.";return;}
if (adjustType.value === "points" && !Number.isInteger(amount)) {
adjustStatus.textContent = "Points must be a whole number.";return;}
const confirmed = window.confirm(
"Save this " + adjustOperation.value + " " + adjustType.value + " adjustment?"
);if (!confirmed) return;adjustSubmit.disabled = true;adjustStatus.textContent = "Saving adjustment...";try {
const result = await rexSupabase.rpc("admin_adjust_loyalty_balance", {
p_user_id: userId,p_reward_type: adjustType.value,p_operation: adjustOperation.value,p_amount: amount,p_reason: reason
});if (result.error) throw result.error;await loadMembers();await showMember(userId);adjustForm.hidden = false;adjustStatus.textContent = "Adjustment saved and added to the activity log.";} catch (error) {
console.error("[R-EX]Rewards adjustment failed:", error);adjustStatus.textContent = error?.message || "Could not save the adjustment.";} finally {
adjustSubmit.disabled = false;}
});tierToggle.addEventListener("click", function () {
tierForm.hidden = !tierForm.hidden;tierStatus.textContent = "";if (!tierForm.hidden) {
const account = state.accounts.find(function (item) {
return item.user_id === state.selectedUserId;});if (account?.current_tier) tierSelect.value = tierSelectValue(account.current_tier);tierReason.focus();}
});tierForm.addEventListener("submit", async function (event) {
event.preventDefault();const userId = state.selectedUserId;const validMonths = Number(tierMonths.value);const reason = tierReason.value.trim();const selectedTier = tierSelect.value;if (!userId || !Number.isInteger(validMonths) || validMonths < 1 || validMonths > 120 || !reason) {
tierStatus.textContent = "Choose a tier,validity from 1 to 120 months,and a reason.";return;}
if (!window.confirm("Set this customer to " + tierLabel(tierSelect.value) + " for " + validMonths + " months?")) return;tierSubmit.disabled = true;tierStatus.textContent = "Saving tier change...";try {
const result = await rexSupabase.rpc("admin_set_loyalty_tier", {
p_user_id: userId,p_tier_key: selectedTier,p_valid_months: validMonths,p_reason: reason
});if (result.error) throw result.error;await loadMembers();await showMember(userId);tierSelect.value = selectedTier;tierMonths.value = String(validMonths);tierForm.hidden = false;tierStatus.textContent = "Tier updated and recorded in the admin audit log.";} catch (error) {
console.error("[R-EX]Tier update failed:", error);tierStatus.textContent = error?.message || "Could not update the tier.";} finally {
tierSubmit.disabled = false;}
});couponToggle.addEventListener("click", function () {
couponForm.hidden = !couponForm.hidden;couponStatus.textContent = "";if (!couponForm.hidden) couponAmount.focus();});couponForm.addEventListener("submit", async function (event) {
event.preventDefault();const userId = state.selectedUserId;const amount = Number(couponAmount.value);const validDays = Number(couponDays.value);const reason = couponReason.value.trim();if (!userId || !Number.isFinite(amount) || amount <= 0 ||
!Number.isInteger(validDays) || validDays <= 0 || !reason) {
couponStatus.textContent = "Enter a valid cashback amount, valid days, and a reason.";return;}
if (!window.confirm("Add AED " + amount.toFixed(2) + " cashback for " + validDays + " days?")) return;couponSubmit.disabled = true;couponStatus.textContent = "Issuing cashback coupon...";try {
const result = await rexSupabase.rpc("admin_add_cashback_coupon", {
p_user_id: userId,p_amount: amount,p_valid_days: validDays,p_reason: reason
});if (result.error) throw result.error;await loadMembers();await showMember(userId);couponForm.hidden = false;couponStatus.textContent = "Cashback coupon issued. AED " + amount.toFixed(2) + " expires after " + validDays + " days.";} catch (error) {
console.error("[R-EX]Cashback coupon issue failed:", error);couponStatus.textContent = error?.message || "Could not issue the cashback coupon.";} finally {
couponSubmit.disabled = false;}
});body.addEventListener("click", function (event) {
const button = event.target.closest("[data-loyalty-user-id]");if (button) showMember(button.dataset.loyaltyUserId);});search.addEventListener("input", renderMembers);refresh.addEventListener("click", loadMembers);retry.addEventListener("click", loadMembers);closeDetail.addEventListener("click", function () {
detail.hidden = true;});loadMembers();};

/* ==========================================
   R-EX ADMIN ORDERS
========================================== */

function initAdminOrders() {
  const page = document.getElementById("adminPage");
  if (!page) return;

  const refreshButton =
    document.getElementById("adminOrdersRefreshBtn");

  const totalCount =
    document.getElementById("adminOrdersTotalCount");

  const pendingCount =
    document.getElementById("adminOrdersPendingCount");

  const paidCount =
    document.getElementById("adminOrdersPaidCount");

  const cancelledCount =
    document.getElementById("adminOrdersCancelledCount");

  const searchInput =
    document.getElementById("adminOrdersSearchInput");

  const paymentFilter =
    document.getElementById("adminOrdersPaymentFilter");

  const shippingFilter =
    document.getElementById("adminOrdersShippingFilter");

  const loadingState =
    document.getElementById("adminOrdersLoading");

  const errorState =
    document.getElementById("adminOrdersError");

  const errorMessage =
    document.getElementById("adminOrdersErrorMessage");

  const retryButton =
    document.getElementById("adminOrdersRetryBtn");

  const emptyState =
    document.getElementById("adminOrdersEmpty");

  const ordersList =
    document.getElementById("adminOrdersList");

  const dashboardOrdersCount =
    document.getElementById("adminOrdersCount");

  const dashboardRevenue =
    document.getElementById("adminRevenue");

  const requiredElements = [
    refreshButton,
    totalCount,
    pendingCount,
    paidCount,
    cancelledCount,
    searchInput,
    paymentFilter,
    shippingFilter,
    loadingState,
    errorState,
    errorMessage,
    retryButton,
    emptyState,
    ordersList,
    dashboardOrdersCount,
    dashboardRevenue
  ];

  if (requiredElements.some(element => !element)) {
    console.error("[R-EX] Admin Orders HTML is incomplete.");
    return;
  }

  if (
    typeof rexSupabase === "undefined" ||
    !rexSupabase?.from ||
    !rexSupabase?.rpc
  ) {
    console.error("[R-EX] Supabase is unavailable for Admin Orders.");
    showError("The order service is currently unavailable.");
    return;
  }

  let orders = [];
  let filteredOrders = [];
  let loadedOnce = false;


  /* ==========================================
     HELPERS
  ========================================== */

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function normalize(value) {
    return String(value || "")
      .trim()
      .toLowerCase();
  }

  function normalizeStatus(value) {
    return normalize(value)
      .replace(/[^a-z0-9_-]/g, "");
  }

  function formatPrice(value) {
    return `AED ${Number(value || 0).toFixed(2)}`;
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return new Intl.DateTimeFormat("en-AE", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  function getOrderItems(order) {
    return Array.isArray(order.order_items)
      ? order.order_items
      : [];
  }

  function formatAddress(address) {
    if (!address) return [];

    let parsedAddress = address;

    if (typeof address === "string") {
      try {
        parsedAddress = JSON.parse(address);
      } catch (error) {
        return [address];
      }
    }

    if (!parsedAddress || typeof parsedAddress !== "object") {
      return [];
    }

    return [
      parsedAddress.address,
      parsedAddress.apartment,
      parsedAddress.city,
      parsedAddress.emirate,
      parsedAddress.country,
      parsedAddress.postalCode
    ]
      .map(value => String(value || "").trim())
      .filter(Boolean);
  }


  /* ==========================================
     PAGE STATES
  ========================================== */

  function hideStates() {
    loadingState.hidden = true;
    errorState.hidden = true;
    emptyState.hidden = true;
    ordersList.hidden = true;
  }

  function showLoading() {
    hideStates();
    loadingState.hidden = false;
  }

  function showError(message) {
    hideStates();
    errorMessage.textContent =
      message || "Could not load orders.";
    errorState.hidden = false;
  }

  function showEmpty() {
    hideStates();
    emptyState.hidden = false;
  }

  function showList() {
    hideStates();
    ordersList.hidden = false;
  }


  /* ==========================================
     COUNTERS
  ========================================== */

  function renderCounters() {
    const pendingOrders = orders.filter(
      order =>
        normalizeStatus(order.payment_status) === "pending"
    );

    const paidOrders = orders.filter(
      order =>
        normalizeStatus(order.payment_status) === "paid"
    );

    const cancelledOrders = orders.filter(order => {
      const paymentStatus =
        normalizeStatus(order.payment_status);

      const shippingStatus =
        normalizeStatus(order.shipping_status);

      return [
        "expired",
        "cancelled",
        "failed",
        "refunded"
      ].includes(paymentStatus) ||
      shippingStatus === "cancelled";
    });

    const paidRevenue = paidOrders.reduce(
      (total, order) =>
        total + Number(order.total_amount || 0),
      0
    );

    totalCount.textContent = String(orders.length);
    pendingCount.textContent = String(pendingOrders.length);
    paidCount.textContent = String(paidOrders.length);
    cancelledCount.textContent = String(cancelledOrders.length);

    dashboardOrdersCount.textContent =
      String(orders.length);

    dashboardRevenue.textContent =
      formatPrice(paidRevenue);
  }


  /* ==========================================
     FILTERS
  ========================================== */

  function applyFilters() {
    const query = normalize(searchInput.value);
    const selectedPayment =
      normalizeStatus(paymentFilter.value);

    const selectedShipping =
      normalizeStatus(shippingFilter.value);

    filteredOrders = orders.filter(function (order) {
      const paymentStatus =
        normalizeStatus(order.payment_status);

      const shippingStatus =
        normalizeStatus(order.shipping_status);

      const haystack = normalize([
        order.order_number,
        order.customer_name,
        order.customer_email,
        order.customer_phone,
        order.id
      ].join(" "));

      const matchesSearch =
        !query || haystack.includes(query);

      const matchesPayment =
        selectedPayment === "all" ||
        paymentStatus === selectedPayment;

      const matchesShipping =
        selectedShipping === "all" ||
        shippingStatus === selectedShipping;

      return (
        matchesSearch &&
        matchesPayment &&
        matchesShipping
      );
    });

    renderOrders();
  }


  /* ==========================================
     ORDER CARD
  ========================================== */

  function createOrderCard(order) {
    const card = document.createElement("article");
    card.className = "admin-order-card";

    const paymentStatus =
      normalizeStatus(order.payment_status);

    const shippingStatus =
      normalizeStatus(order.shipping_status);

    const orderItems = getOrderItems(order);
    const addressLines =
      formatAddress(order.shipping_address);

    const itemsHtml = orderItems.length
      ? orderItems.map(function (item) {
          const quantity =
            Math.max(1, Number(item.quantity || 1));

          const itemTotal =
            Number(item.price || 0) * quantity;

          return `
            <div class="admin-order-item">
              <div>
                <strong>
                  ${escapeHtml(
                    item.product_name ||
                    item.sku ||
                    "R-EX Product"
                  )}
                </strong>

                <small>
                 SIZE: ${escapeHtml(item.size || "—")}
                 · COLOR: ${escapeHtml(item.color_name || "—")}
                 · QTY: ${quantity}
                 · SKU: ${escapeHtml(item.sku || "—")}
                </small>
              </div>

              <strong class="admin-order-item-price">
                ${formatPrice(itemTotal)}
              </strong>
            </div>
          `;
        }).join("")
      : `<p>No order items were found.</p>`;

    const addressHtml = addressLines.length
      ? addressLines
          .map(line => `<p>${escapeHtml(line)}</p>`)
          .join("")
      : `<p>Shipping address unavailable.</p>`;

    card.innerHTML = `
      <div class="admin-order-card-header">

        <div class="admin-order-field">
          <span>ORDER</span>
          <strong class="admin-order-number">
            ${escapeHtml(order.order_number || order.id)}
          </strong>
        </div>

        <div class="admin-order-field admin-order-customer">
          <span>CUSTOMER</span>
          <strong>
            ${escapeHtml(order.customer_name || "Guest")}
          </strong>
          <small>
            ${escapeHtml(order.customer_email || "—")}
            <br>
            ${escapeHtml(order.customer_phone || "—")}
          </small>
        </div>

        <div class="admin-order-field">
          <span>TOTAL</span>
          <strong>
            ${formatPrice(order.total_amount)}
          </strong>
        </div>

        <div class="admin-order-field">
          <span>PAYMENT</span>
          <strong class="admin-order-status ${escapeHtml(paymentStatus)}">
            ${escapeHtml(paymentStatus)}
          </strong>
        </div>

        <button
          type="button"
          class="admin-order-open-btn">
          OPEN
        </button>

      </div>

      <div class="admin-order-details">

        <div class="admin-order-details-grid">

          <section class="admin-order-panel">
            <h3>ORDER ITEMS</h3>

            <div class="admin-order-items">
              ${itemsHtml}
            </div>
          </section>

          <section class="admin-order-panel">
            <h3>CUSTOMER & </h3>

            <div class="admin-order-info-list">
              <p>
                <strong>Name:</strong>
                ${escapeHtml(order.customer_name || "—")}
              </p>

              <p>
                <strong>Email:</strong>
                ${escapeHtml(order.customer_email || "—")}
              </p>

              <p>
                <strong>Phone:</strong>
                ${escapeHtml(order.customer_phone || "—")}
              </p>

              <p>
                <strong>Created:</strong>
                ${escapeHtml(formatDate(order.created_at))}
              </p>

              <p>
                <strong>Delivery:</strong>
                ${escapeHtml(order.delivery_method || "Standard")}
              </p>

              ${
  order.discount_code
    ? `
      <p>
        <strong>Discount code:</strong>
        ${escapeHtml(order.discount_code)}
        <span class="rex-promo-applied">APPLIED</span>
      </p>

      <p>
        <strong>Promo discount:</strong>
        -${formatPrice(order.discount_amount)}
      </p>
    `
    : ""
}


              <p class="admin-order-shipping-price">
                <strong>Shipping:</strong>

                <span class="rex-shipping-old-price">
                  ${formatPrice(
                    order.shipping_original ?? 20
                  )}
                </span>

                <span class="rex-shipping-free-price">
                  FREE
                </span>
              </p>

              <p>
                <strong>Shipping discount:</strong>
                -${formatPrice(
                  order.shipping_discount ?? 20
                )}
              </p>

              <p>
                <strong>Charged shipping:</strong>
                ${formatPrice(
                  order.shipping_amount ?? 0
                )}
              </p>

              ${addressHtml}

              ${
                order.notes
                  ? `
                    <p>
                      <strong>Notes:</strong>
                      ${escapeHtml(order.notes)}
                    </p>
                  `
                  : ""
              }

              ${
                order.expires_at &&
                paymentStatus === "pending"
                  ? `
                    <p class="admin-order-expiry">
                      Reservation expires:
                      ${escapeHtml(
                        formatDate(order.expires_at)
                      )}
                    </p>
                  `
                  : ""
              }
            </div>

            <div class="admin-order-controls">

              <label class="admin-order-control">
                <span>PAYMENT STATUS</span>

                <select class="admin-order-payment-select">
                  ${[
                    "pending",
                    "paid",
                    "failed",
                    "expired",
                    "refunded"
                  ].map(status => `
                    <option
                      value="${status}"
                      ${
                        status === paymentStatus
                          ? "selected"
                          : ""
                      }>
                      ${status.toUpperCase()}
                    </option>
                  `).join("")}
                </select>
              </label>

              <label class="admin-order-control">
                <span>SHIPPING STATUS</span>

                <select class="admin-order-shipping-select">
                  ${[
                    "pending",
                    "processing",
                    "packed",
                    "shipped",
                    "delivered",
                    "cancelled"
                  ].map(status => `
                    <option
                      value="${status}"
                      ${
                        status === shippingStatus
                          ? "selected"
                          : ""
                      }>
                      ${status.toUpperCase()}
                    </option>
                  `).join("")}
                </select>
              </label>

              <button
                type="button"
                class="admin-primary-btn admin-order-save-btn">
                SAVE ORDER STATUS
              </button>

              <p class="admin-order-action-message"></p>

            </div>
          </section>

        </div>
      </div>
    `;

    const openButton =
      card.querySelector(".admin-order-open-btn");

    const details =
      card.querySelector(".admin-order-details");

    const paymentSelect =
      card.querySelector(".admin-order-payment-select");

    const shippingSelect =
      card.querySelector(".admin-order-shipping-select");

    const saveButton =
      card.querySelector(".admin-order-save-btn");

    const actionMessage =
      card.querySelector(".admin-order-action-message");

    openButton.addEventListener("click", function () {
      const active =
        details.classList.toggle("active");

      openButton.classList.toggle(
        "active",
        active
      );

      openButton.textContent =
        active ? "CLOSE" : "OPEN";
    });

    saveButton.addEventListener(
      "click",
      async function () {
        const nextPaymentStatus =
          normalizeStatus(paymentSelect.value);

        const nextShippingStatus =
          normalizeStatus(shippingSelect.value);

        saveButton.disabled = true;
        saveButton.textContent = "SAVING...";

        actionMessage.textContent =
          "Updating order...";

        actionMessage.className =
          "admin-order-action-message";

        try {
          const {
            data,
            error
          } = await rexSupabase.rpc(
            "admin_update_order_status",
            {
              p_order_id: order.id,
              p_payment_status:
                nextPaymentStatus,
              p_shipping_status:
                nextShippingStatus
            }
          );

          if (error) {
            throw error;
          }

          actionMessage.textContent =
            "Order updated successfully.";

          actionMessage.classList.add(
            "success"
          );

           let notificationType = null;

if (nextShippingStatus === "shipped") {
  notificationType = "order_shipped";
} else if (nextShippingStatus === "delivered") {
  notificationType = "order_delivered";
} else if (nextShippingStatus === "cancelled") {
  notificationType = "order_cancelled";
}

if (notificationType) {
  try {
    const { error: emailError } =
      await rexSupabase.functions.invoke(
        "order-status-email",
        {
          body: {
            orderId: order.id,
            notificationType
          }
        }
      );

    if (emailError) {
      console.error(
        "[R-EX] Status email failed:",
        emailError
      );
    }
  } catch (error) {
    console.error(
      "[R-EX] Status email failed:",
      error
    );
  }
}

          window.dispatchEvent(
            new CustomEvent(
              "rex:admin-orders-refresh"
            )
          );

          console.info(
            "[R-EX] Order status updated:",
            data
          );
        } catch (error) {
          console.error(
            "[R-EX] Could not update order:",
            error
          );

          actionMessage.textContent =
            error?.message ||
            "Could not update the order.";

          actionMessage.classList.add(
            "error"
          );
        } finally {
          saveButton.disabled = false;
          saveButton.textContent =
            "SAVE ORDER STATUS";
        }
      }
    );

    return card;
  }


  /* ==========================================
     RENDER
  ========================================== */

  function renderOrders() {
    ordersList.innerHTML = "";

    if (!filteredOrders.length) {
      showEmpty();
      return;
    }

    filteredOrders.forEach(function (order) {
      ordersList.appendChild(
        createOrderCard(order)
      );
    });

    showList();
  }


  /* ==========================================
     LOAD ORDERS
  ========================================== */

  async function loadOrders() {
    showLoading();

    try {
      const {
        data,
        error
      } = await rexSupabase
        .from("orders")
        .select(`
          id,
          order_number,
          user_id,
          total_amount,
          subtotal_amount,
          discount_code,
          discount_amount,
          shipping_original,
          shipping_discount,
          shipping_amount,
          currency,
          payment_status,
          shipping_status,
          customer_email,
          customer_name,
          customer_phone,
          shipping_address,
          delivery_method,
          notes,
          expires_at,
          created_at,

          order_items (
            id,
            product_id,
            variant_id,
            sku,
            product_name,
            size,
            color_name,
            quantity,
            price
          )
        `)
        .order("created_at", {
          ascending: false
        });

      if (error) {
        throw error;
      }

      orders =
        Array.isArray(data)
          ? data
          : [];

      loadedOnce = true;

      renderCounters();
      applyFilters();
    } catch (error) {
      console.error(
        "[R-EX] Could not load admin orders:",
        error
      );

      showError(
        error?.message ||
        "Could not load orders."
      );
    }
  }


  /* ==========================================
     EVENTS
  ========================================== */

  refreshButton.addEventListener(
    "click",
    loadOrders
  );

  retryButton.addEventListener(
    "click",
    loadOrders
  );

  searchInput.addEventListener(
    "input",
    applyFilters
  );

  paymentFilter.addEventListener(
    "change",
    applyFilters
  );

  shippingFilter.addEventListener(
    "change",
    applyFilters
  );

  window.addEventListener(
    "rex:admin-ready",
    loadOrders,
    {
      once: true
    }
  );

  window.addEventListener(
    "rex:admin-orders-refresh",
    loadOrders
  );

  window.addEventListener(
    "rex:admin-view-changed",
    function (event) {
      if (
        event.detail?.view === "orders" &&
        !loadedOnce
      ) {
        loadOrders();
      }
    }
  );
}

window.initAdminCoupons = function initAdminCoupons(page) {
  if (!page || page.dataset.promoCodesInitialized === "true") return;
  page.dataset.promoCodesInitialized = "true";

  const form = page.querySelector("#adminPromoForm");
  const codeInput = page.querySelector("#adminPromoCode");
  const typeInput = page.querySelector("#adminPromoType");
  const valueInput = page.querySelector("#adminPromoValue");
  const minimumInput = page.querySelector("#adminPromoMinimum");
  const maxUsesInput = page.querySelector("#adminPromoMaxUses");
  const startsInput = page.querySelector("#adminPromoStartsAt");
  const expiresInput = page.querySelector("#adminPromoExpiresAt");
  const activeInput = page.querySelector("#adminPromoActive");
  const message = page.querySelector("#adminPromoFormMessage");
  const saveButton = page.querySelector("#adminPromoSaveBtn");
  const newButton = page.querySelector("#adminPromoNewBtn");
  const refreshButton = page.querySelector("#adminPromoRefreshBtn");
  const tableBody = page.querySelector("#adminPromoTableBody");
  const emptyState = page.querySelector("#adminPromoEmpty");

  const required = [
    form, codeInput, typeInput, valueInput, minimumInput,
    maxUsesInput, startsInput, expiresInput, activeInput,
    message, saveButton, newButton, refreshButton, tableBody, emptyState
  ];

  if (required.some(element => !element)) {
    console.error("[R-EX] Discount code HTML is incomplete.");
    return;
  }

  // Loyalty eligibility controls are created here so the existing
  // Webflow form HTML does not need new element IDs or markup.
  const loyaltyControls = document.createElement("fieldset");
  loyaltyControls.dataset.promoLoyaltyControls = "true";
  loyaltyControls.style.cssText = [
    "border:1px solid rgba(0,194,122,.28)",
    "border-radius:8px",
    "padding:14px 16px",
    "margin:12px 0",
    "display:grid",
    "gap:10px",
    "width:100%",
    "box-sizing:border-box"
  ].join(";");
  loyaltyControls.innerHTML = `
    <legend style="padding:0 6px;font-size:11px;letter-spacing:1.5px;color:#00c27a;font-weight:700;">
      R-EX REWARDS ELIGIBILITY
    </legend>
    <label style="display:flex;align-items:center;gap:9px;font-size:13px;cursor:pointer;">
      <input type="checkbox" id="adminPromoAwardsPoints" checked>
      <span>Orders using this code earn loyalty points</span>
    </label>
    <label style="display:flex;align-items:center;gap:9px;font-size:13px;cursor:pointer;">
      <input type="checkbox" id="adminPromoCashbackEligible" checked>
      <span>Allow cashback with this code</span>
    </label>
    <small style="color:#999;font-size:11px;line-height:1.5;">
      The cashback setting controls cashback earning and combining wallet cashback with this discount code.
    </small>
  `;

  const loyaltyInsertTarget = saveButton.parentElement || form;
  loyaltyInsertTarget.insertBefore(loyaltyControls, saveButton);

  const awardsPointsInput = loyaltyControls.querySelector(
    "#adminPromoAwardsPoints"
  );
  const cashbackEligibleInput = loyaltyControls.querySelector(
    "#adminPromoCashbackEligible"
  );

  let editingId = null;
  let loading = false;

  function setMessage(text, isError = false) {
    message.textContent = text;
    message.dataset.state = isError ? "error" : "success";
  }

  function toLocalInput(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }

  function fromLocalInput(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  function resetForm() {
    editingId = null;
    form.reset();
    activeInput.checked = true;
    awardsPointsInput.checked = true;
    cashbackEligibleInput.checked = true;
    minimumInput.value = "0";
    saveButton.textContent = "SAVE CODE";
    setMessage("");
  }

  function addCell(row, text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    row.appendChild(cell);
    return cell;
  }

  function makeActionButton(label, action, id, className = "admin-secondary-btn") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.dataset.promoAction = action;
    button.dataset.promoId = id;
    return button;
  }

  function renderRows(rows) {
    tableBody.replaceChildren();
    emptyState.hidden = rows.length > 0;

    rows.forEach(promo => {
      const row = document.createElement("tr");
      row.dataset.promoRowId = promo.id;
      addCell(row, promo.code);
      addCell(
        row,
        promo.discount_type === "percentage"
          ? `${Number(promo.discount_value)}%`
          : `AED ${Number(promo.discount_value).toFixed(2)}`
      );
      addCell(row, `AED ${Number(promo.min_order_amount || 0).toFixed(2)}`);
      addCell(
        row,
        promo.max_uses == null
          ? `${promo.used_count || 0} / ∞`
          : `${promo.used_count || 0} / ${promo.max_uses}`
      );
      addCell(row, promo.is_active ? "ACTIVE" : "INACTIVE");

      const actions = document.createElement("td");
      actions.append(
        makeActionButton("EDIT", "edit", promo.id),
        makeActionButton(
          promo.is_active ? "DEACTIVATE" : "ACTIVATE",
          "toggle",
          promo.id
        ),
        makeActionButton("DELETE", "delete", promo.id, "admin-secondary-btn")
      );
      row.appendChild(actions);
      tableBody.appendChild(row);
    });
  }

  async function loadPromos() {
    if (loading) return;
    loading = true;
    refreshButton.disabled = true;

    const { data, error } = await rexSupabase
      .from("promo_codes")
      .select("*")
      .order("created_at", { ascending: false });

    loading = false;
    refreshButton.disabled = false;

    if (error) {
      console.error("[R-EX] Could not load discount codes:", error);
      setMessage(
        "Could not load codes. Check that the promo_codes SQL setup is complete and your account has admin access.",
        true
      );
      return;
    }

    renderRows(data || []);
  }

  function editPromo(promo) {
    editingId = promo.id;
    codeInput.value = promo.code || "";
    typeInput.value = promo.discount_type;
    valueInput.value = promo.discount_value;
    minimumInput.value = promo.min_order_amount ?? 0;
    maxUsesInput.value = promo.max_uses ?? "";
    startsInput.value = toLocalInput(promo.starts_at);
    expiresInput.value = toLocalInput(promo.expires_at);
    activeInput.checked = Boolean(promo.is_active);
    awardsPointsInput.checked = promo.awards_loyalty_points !== false;
    cashbackEligibleInput.checked = promo.cashback_eligible !== false;
    saveButton.textContent = "UPDATE CODE";
    setMessage(`Editing ${promo.code}.`);
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (loading) return;

    const code = codeInput.value.trim().toUpperCase();
    const discountType = typeInput.value;
    const discountValue = Number(valueInput.value);
    const minOrderAmount = Number(minimumInput.value || 0);
    const maxUses = maxUsesInput.value.trim()
      ? Number(maxUsesInput.value)
      : null;
    const startsAt = fromLocalInput(startsInput.value);
    const expiresAt = fromLocalInput(expiresInput.value);

    if (!/^[A-Z0-9_-]{2,40}$/.test(code)) {
      setMessage("Use 2–40 letters, numbers, hyphens or underscores for the code.", true);
      return;
    }
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      setMessage("Enter a discount value greater than zero.", true);
      return;
    }
    if (discountType === "percentage" && discountValue > 100) {
      setMessage("Percentage discount cannot exceed 100%.", true);
      return;
    }
    if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) {
      setMessage("Minimum order must be zero or higher.", true);
      return;
    }
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) {
      setMessage("Maximum uses must be a whole number greater than zero.", true);
      return;
    }
    if (startsAt && expiresAt && new Date(expiresAt) <= new Date(startsAt)) {
      setMessage("Expiry must be later than the start date.", true);
      return;
    }

    const payload = {
      code,
      discount_type: discountType,
      discount_value: discountValue,
      min_order_amount: minOrderAmount,
      max_uses: maxUses,
      starts_at: startsAt,
      expires_at: expiresAt,
      is_active: activeInput.checked,
      awards_loyalty_points: awardsPointsInput.checked,
      cashback_eligible: cashbackEligibleInput.checked,
      updated_at: new Date().toISOString()
    };

    loading = true;
    saveButton.disabled = true;
    saveButton.textContent = editingId ? "UPDATING..." : "SAVING...";
    setMessage("");

    let result;
    if (editingId) {
      result = await rexSupabase
        .from("promo_codes")
        .update(payload)
        .eq("id", editingId);
    } else {
      result = await rexSupabase
        .from("promo_codes")
        .insert(payload);
    }

    loading = false;
    saveButton.disabled = false;
    saveButton.textContent = editingId ? "UPDATE CODE" : "SAVE CODE";

    if (result.error) {
      console.error("[R-EX] Could not save discount code:", result.error);
      setMessage(
        result.error.code === "23505"
          ? "This code already exists. Choose a different code."
          : "Could not save the code. Check the Supabase table and admin policy.",
        true
      );
      return;
    }

    const wasEditing = Boolean(editingId);
    resetForm();
    setMessage(wasEditing ? "Discount code updated." : "Discount code created.");
    await loadPromos();
  });

  tableBody.addEventListener("click", async event => {
    const button = event.target.closest("[data-promo-action]");
    if (!button || loading) return;

    const promoId = button.dataset.promoId;
    const action = button.dataset.promoAction;
    const { data: promo, error: readError } = await rexSupabase
      .from("promo_codes")
      .select("*")
      .eq("id", promoId)
      .single();

    if (readError || !promo) {
      setMessage("Could not read this discount code. Refresh and try again.", true);
      return;
    }

    if (action === "edit") {
      editPromo(promo);
      return;
    }

    if (action === "delete") {
      const confirmed = window.confirm(
        `Permanently delete discount code ${promo.code}? This cannot be undone.`
      );
      if (!confirmed) return;

      loading = true;
      button.disabled = true;
      const { error } = await rexSupabase
        .from("promo_codes")
        .delete()
        .eq("id", promoId);
      loading = false;

      if (error) {
        console.error("[R-EX] Could not delete discount code:", error);
        setMessage("Could not delete this code. Check the Supabase admin policy.", true);
        return;
      }

      if (editingId === promoId) resetForm();
      setMessage(`Discount code ${promo.code} deleted.`);
      await loadPromos();
      return;
    }

    loading = true;
    button.disabled = true;
    const { error } = await rexSupabase
      .from("promo_codes")
      .update({
        is_active: !promo.is_active,
        updated_at: new Date().toISOString()
      })
      .eq("id", promoId);
    loading = false;

    if (error) {
      console.error("[R-EX] Could not update discount status:", error);
      setMessage("Could not update the code status.", true);
      return;
    }

    setMessage(`Code ${promo.code} ${promo.is_active ? "deactivated" : "activated"}.`);
    await loadPromos();
  });

  newButton.addEventListener("click", resetForm);
  refreshButton.addEventListener("click", loadPromos);
  loadPromos();
};

(function () {
  "use strict";

  function initAdminCustomers() {
    const page = document.getElementById("adminPage");
    if (!page || page.dataset.rexAdminAuthorized !== "true" || page.dataset.rexCustomersInitialized === "true") return;

    const search = page.querySelector("#adminCustomerSearchInput");
    const state = page.querySelector("#adminCustomerSearchState");
    const resultsWrap = page.querySelector("#adminCustomerResultsWrap");
    const resultsBody = page.querySelector("#adminCustomerResultsBody");
    const detail = page.querySelector("#adminCustomerDetail");
    const ordersWrap = page.querySelector("#adminCustomerOrdersWrap");
    const ordersBody = page.querySelector("#adminCustomerOrdersBody");
    const ordersState = page.querySelector("#adminCustomerOrdersState");
    const rewardsWrap = page.querySelector("#adminCustomerRewardsWrap");
    const rewardsBody = page.querySelector("#adminCustomerRewardsBody");
    const rewardsState = page.querySelector("#adminCustomerRewardsState");
    const editForm = page.querySelector("#adminCustomerEditForm");
    const emailForm = page.querySelector("#adminCustomerEmailForm");

    if ([search, state, resultsWrap, resultsBody, detail, ordersWrap, ordersBody,
      ordersState, rewardsWrap, rewardsBody, rewardsState, editForm, emailForm].some(node => !node)) {
      console.error("[R-EX] Customer management HTML is incomplete.");
      return;
    }
    if (typeof rexSupabase === "undefined" || !rexSupabase?.rpc || !rexSupabase?.functions) {
      console.error("[R-EX] Supabase is unavailable for customer management.");
      state.textContent = "Customer management is unavailable right now.";
      return;
    }

    page.dataset.rexCustomersInitialized = "true";
    let selectedCustomer = null;
    let allCustomers = [];
    let customerResults = [];
    let queryTimer = null;
    let searchSequence = 0;
    const phoneInput = page.querySelector("#adminCustomerPhone");
    const birthdayInput = page.querySelector("#adminCustomerBirthday");
    const saveDetails = page.querySelector("#adminCustomerSaveDetails");
    const editStatus = page.querySelector("#adminCustomerEditStatus");
    const newEmailInput = page.querySelector("#adminCustomerNewEmail");
    const sendEmailButton = page.querySelector("#adminCustomerSendEmailConfirm");
    const emailStatus = page.querySelector("#adminCustomerEmailStatus");
    const deletionButton = page.querySelector("#adminCustomerDeleteAccount");
    const deletionVerified = page.querySelector("#adminCustomerDeletionVerified");
    const deletionReference = page.querySelector("#adminCustomerDeletionReference");
    const deletionStatus = page.querySelector("#adminCustomerDeleteStatus");

    function todayInDubai() {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(new Date());
      const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
      return `${map.year}-${map.month}-${map.day}`;
    }
    birthdayInput.max = todayInDubai();

    function addCell(row, value) {
      const cell = document.createElement("td");
      cell.textContent = value === null || value === undefined || value === "" ? "—" : String(value);
      row.appendChild(cell);
      return cell;
    }
    function number(value) { return Number(value || 0).toLocaleString("en-US"); }
    function money(value) {
      return "AED " + Number(value || 0).toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function dateTime(value) {
      if (!value) return "—";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return String(value);
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dubai", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
      }).format(date);
    }
    function tierName(value) {
      const tiers = { member: "Classic", matt: "Silver", matt_vip: "Gold", elite: "Platinum" };
      return tiers[String(value || "member").toLowerCase()] || String(value || "R-EX Member");
    }
    function renderResults(customers) {
      resultsBody.replaceChildren();
      resultsWrap.hidden = customers.length === 0;
      customers.forEach(customer => {
        const row = document.createElement("tr");
        addCell(row, customer.full_name);
        addCell(row, customer.email);
        addCell(row, customer.phone);
        addCell(row, customer.member_code);
        addCell(row, tierName(customer.current_tier));
        addCell(row, number(customer.points_balance));
        addCell(row, money(customer.cashback_available));
        const actions = document.createElement("td");
        ["view", "edit"].forEach(action => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "admin-loyalty-open admin-customer-action";
          button.dataset.customerAction = action;
          button.dataset.customerId = customer.user_id;
          button.textContent = action.toUpperCase();
          actions.appendChild(button);
        });
        row.appendChild(actions);
        resultsBody.appendChild(row);
      });
    }
    function setText(id, value) {
      const element = page.querySelector("#" + id);
      if (element) element.textContent = value == null || value === "" ? "—" : String(value);
    }
    function showCustomerSummary(customer) {
      selectedCustomer = customer;
      setText("adminCustomerNameHeading", customer.full_name || "R-EX Customer");
      setText("adminCustomerMeta", customer.email || customer.phone || customer.user_id);
      setText("adminCustomerMemberId", customer.member_code || "—");
      setText("adminCustomerAuthId", customer.user_id);
      setText("adminCustomerLevel", tierName(customer.current_tier));
      setText("adminCustomerPoints", number(customer.points_balance));
      setText("adminCustomerCashback", money(customer.cashback_available));
      setText("adminCustomerLifetimePoints", number(customer.lifetime_points_earned));
      setText("adminCustomerEmailCurrent", customer.email);
      setText("adminCustomerPhoneCurrent", customer.phone);
      setText("adminCustomerBirthdayCurrent", customer.birthday || "Not provided");
      page.querySelector("#adminCustomerFullName").value = customer.full_name === "R-EX Customer" ? "" : (customer.full_name || "");
      phoneInput.value = customer.phone || "";
      birthdayInput.value = customer.birthday || "";
      newEmailInput.value = "";
      editStatus.textContent = "";
      emailStatus.textContent = "";
      if (deletionStatus) deletionStatus.textContent = "";
      if (deletionVerified) deletionVerified.checked = false;
      if (deletionReference) deletionReference.value = "";
      editForm.hidden = true;
      emailForm.hidden = true;
      detail.hidden = false;
    }
    function renderOrder(order) {
      const row = document.createElement("tr");
      addCell(row, dateTime(order.created_at));
      addCell(row, order.order_number || order.id);
      const items = Array.isArray(order.items) ? order.items : [];
      addCell(row, items.map(item => {
        const variant = [item.size, item.color_name].filter(Boolean).join(" / ");
        return `${item.product_name || "Item"}${variant ? ` (${variant})` : ""} × ${number(item.quantity)}`;
      }).join("; "));
      addCell(row, `${order.currency || "AED"} ${Number(order.total_amount || 0).toFixed(2)}`);
      const payments = Array.isArray(order.payments) ? order.payments : [];
      addCell(row, payments.map(payment => {
        const amount = payment.amount == null ? "" : ` ${money(payment.amount)}`;
        const tx = payment.transaction_id ? ` · ${payment.transaction_id}` : "";
        return `${payment.provider || "Payment"}: ${payment.status || "—"}${amount}${tx}`;
      }).join("\n"));
      addCell(row, order.shipping_status || "—");
      addCell(row, order.discount_code ? `${order.discount_code} (${money(order.discount_amount)})` : "—");
      return row;
    }
    function renderReward(entry) {
      const row = document.createElement("tr");
      const type = String(entry.reward_type || "").toLowerCase();
      const amount = Number(entry.amount || 0);
      addCell(row, dateTime(entry.created_at));
      addCell(row, type === "points" ? "POINTS" : type === "cashback" ? "CASHBACK" : entry.reward_type);
      addCell(row, entry.entry_type);
      addCell(row, type === "points" ? `${amount > 0 ? "+" : ""}${number(amount)} pts` : `${amount > 0 ? "+" : ""}${money(amount)}`);
      addCell(row, type === "points" ? `${number(entry.balance_after)} pts` : money(entry.balance_after));
      addCell(row, dateTime(entry.expires_at));
      addCell(row, entry.reason);
      addCell(row, entry.order_id || entry.source_key);
      return row;
    }
    async function loadActivity(customer) {
      ordersState.hidden = false;
      ordersState.textContent = "Loading orders and payments...";
      ordersWrap.hidden = true;
      rewardsState.hidden = false;
      rewardsState.textContent = "Loading Rewards history...";
      rewardsWrap.hidden = true;
      ordersBody.replaceChildren();
      rewardsBody.replaceChildren();
      const { data, error } = await rexSupabase.rpc("admin_get_customer_activity", { p_user_id: customer.user_id });
      if (selectedCustomer?.user_id !== customer.user_id) return;
      if (error) {
        console.error("[R-EX] Could not load customer activity:", error);
        ordersState.textContent = "Could not load the customer's activity. Check the customer management SQL setup.";
        rewardsState.hidden = true;
        return;
      }
      const orders = Array.isArray(data?.orders) ? data.orders : [];
      const rewards = Array.isArray(data?.rewards) ? data.rewards : [];
      orders.forEach(order => ordersBody.appendChild(renderOrder(order)));
      rewards.forEach(entry => rewardsBody.appendChild(renderReward(entry)));
      ordersState.hidden = orders.length > 0;
      ordersState.textContent = orders.length ? "" : "No orders or payments found.";
      ordersWrap.hidden = orders.length === 0;
      rewardsState.hidden = rewards.length > 0;
      rewardsState.textContent = rewards.length ? "" : "No points or cashback activity found.";
      rewardsWrap.hidden = rewards.length === 0;
    }
    async function selectCustomer(customer, editMode) {
      showCustomerSummary(customer);
      editForm.hidden = !editMode;
      emailForm.hidden = !editMode;
      state.textContent = `${customer.full_name || "Customer"} selected. Showing all orders, payments, points and cashback activity.`;
      await loadActivity(customer);
    }
    function runSearch() {
      const query = search.value.trim().toLowerCase();
      selectedCustomer = null;
      detail.hidden = true;
      const matches = !query ? allCustomers : allCustomers.filter(customer => [
        customer.full_name, customer.phone, customer.email, customer.member_code, customer.user_id
      ].join(" ").toLowerCase().includes(query));
      customerResults = matches;
      renderResults(customerResults);
      if (!query) {
        state.textContent = `Showing all ${matches.length} customers. Use View to inspect a customer or Edit to update their details.`;
      } else if (!matches.length) {
        state.textContent = "No matching customers found.";
      } else {
        state.textContent = `${matches.length} matching customer${matches.length === 1 ? "" : "s"}. Choose View or Edit.`;
      }
    }
    async function loadCustomers() {
      state.textContent = "Loading customers...";
      const { data, error } = await rexSupabase.rpc("admin_search_customers", { p_query: "" });
      if (error) {
        console.error("[R-EX] Could not load customers:", error);
        state.textContent = error.message || "Could not load customers. Run the customer management SQL setup first.";
        resultsWrap.hidden = true;
        return;
      }
      allCustomers = Array.isArray(data) ? data : [];
      runSearch();
    }
    search.addEventListener("input", function () {
      window.clearTimeout(queryTimer);
      queryTimer = window.setTimeout(runSearch, 150);
    });
    resultsBody.addEventListener("click", function (event) {
      const button = event.target.closest("button[data-customer-action]");
      if (!button) return;
      const customer = customerResults.find(item => item.user_id === button.dataset.customerId);
      if (customer) selectCustomer(customer, button.dataset.customerAction === "edit");
    });

    editForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!selectedCustomer || saveDetails.disabled) return;
      saveDetails.disabled = true;
      editStatus.textContent = "Saving customer details...";
      try {
        const { data, error } = await rexSupabase.functions.invoke("rex-admin-customer-change", {
          body: {
            action: "update_profile",
            userId: selectedCustomer.user_id,
            fullName: page.querySelector("#adminCustomerFullName").value.trim(),
            phone: phoneInput.value.trim(),
            birthday: birthdayInput.value || null
          }
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        selectedCustomer.full_name = page.querySelector("#adminCustomerFullName").value.trim();
        selectedCustomer.phone = phoneInput.value.trim() || selectedCustomer.phone;
        selectedCustomer.birthday = birthdayInput.value || selectedCustomer.birthday;
        showCustomerSummary(selectedCustomer);
        editForm.hidden = false;
        emailForm.hidden = false;
        renderResults(customerResults);
        editStatus.textContent = "Customer details updated.";
      } catch (error) {
        console.error("[R-EX] Customer update failed:", error);
        editStatus.textContent = error?.message || "Could not save customer details.";
      } finally {
        saveDetails.disabled = false;
      }
    });

    emailForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!selectedCustomer || sendEmailButton.disabled) return;
      const newEmail = newEmailInput.value.trim();
      if (!newEmail) return;
      if (!window.confirm(`Send an email-change confirmation to ${newEmail}? The customer's login email changes only after confirmation.`)) return;
      sendEmailButton.disabled = true;
      emailStatus.textContent = "Sending confirmation email...";
      try {
        const { data, error } = await rexSupabase.functions.invoke("rex-admin-customer-change", {
          body: { action: "request_email_change", userId: selectedCustomer.user_id, newEmail }
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        emailStatus.textContent = "Confirmation email sent to the new address.";
        newEmailInput.value = "";
      } catch (error) {
        console.error("[R-EX] Email change request failed:", error);
        emailStatus.textContent = error?.message || "Could not send the email confirmation.";
      } finally {
        sendEmailButton.disabled = false;
      }
    });

    if (deletionButton && deletionStatus && deletionVerified && deletionReference) {
      deletionButton.addEventListener("click", async function () {
        const customer = selectedCustomer;
        if (!customer || deletionButton.disabled) return;
        if (!deletionVerified.checked) {
          deletionStatus.textContent = "First verify this customer's deletion request via WhatsApp.";
          return;
        }
        deletionButton.disabled = true;
        deletionStatus.textContent = "Checking orders, payments and Storage before deletion...";
        const invoke = async (body) => {
          const { data, error } = await rexSupabase.functions.invoke("rex-admin-delete-customer", { body });
          if (error) {
            const response = error.context;
            let details = null;
            if (response && typeof response.json === "function") {
              try { details = await response.json(); } catch (_) {}
            }
            throw new Error(details?.error || error.message || "Could not check account deletion.");
          }
          if (data?.error) throw new Error(data.error + (Array.isArray(data.blockers) ? " " + data.blockers.join(" ") : ""));
          return data;
        };
        try {
          const preview = await invoke({ action: "preview", userId: customer.user_id });
          if (selectedCustomer?.user_id !== customer.user_id) throw new Error("Customer selection changed. Restart review.");
          if (!preview.canDelete) {
            deletionStatus.textContent = "DELETION BLOCKED: " + (preview.blockers || []).join(" | ");
            return;
          }
          const warning = `This permanently deletes the R-EX account for ${customer.email || customer.user_id}.\n` +
            `Associated order records retained: ${preview.orderCount}.\n` +
            `Addresses, cart, wishlist and Rewards will be removed.\n` +
            `This cannot be undone.\n\n` +
            `To confirm, type exactly: ${preview.confirmationPhrase}`;
          const typed = window.prompt(warning, "");
          if (typed === null) { deletionStatus.textContent = "Deletion cancelled."; return; }
          if (typed.trim() !== preview.confirmationPhrase) {
            deletionStatus.textContent = "Confirmation did not match; nothing was deleted.";
            return;
          }
          if (!window.confirm("FINAL CONFIRMATION: Permanently delete this account and its Rewards?")) {
            deletionStatus.textContent = "Deletion cancelled."; return;
          }
          if (!deletionVerified.checked) throw new Error("Verify the WhatsApp request again.");
          const response = await invoke({
            action: "delete", userId: customer.user_id, whatsappVerified: true,
            confirmationPhrase: typed.trim(), requestReference: deletionReference.value.trim(),
          });
          if (!response?.deleted) throw new Error("No success confirmation was received. Check server audit before retrying.");
          selectedCustomer = null;
          detail.hidden = true;
          deletionStatus.textContent = "Customer account removed.";
          await loadCustomers();
          state.textContent = `Account deleted. Audit reference: ${response.auditId || "recorded"}. Historical orders retained: ${response.retainedOrderCount || 0}.`;
        } catch (error) {
          console.error("[R-EX] Account deletion failed:", error);
          deletionStatus.textContent = error?.message || "Account deletion failed. No changes confirmed.";
        } finally { deletionButton.disabled = false; }
      });
    }

    loadCustomers();
  }

  window.addEventListener("rex:admin-ready",initAdminCustomers);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAdminCustomers, { once:true });
  else initAdminCustomers();
})();

/* R-EX Admin email campaign — supports authenticated admin-ready event. */
(function(){'use strict';
 function initRexDiscountEmailCampaign(){
  const page=document.getElementById('adminPage');
  if(!page || page.dataset.rexAdminAuthorized!=='true')return;
  const form=document.getElementById('rexDiscountEmailCampaignForm');
  if(!form||form.dataset.bound==='true'||typeof rexSupabase==='undefined')return;
  form.dataset.bound='true';
  const status=document.getElementById('rexEmailCampaignStatus');
  const testButton=document.getElementById('rexEmailCampaignTest');
  const sendButton=document.getElementById('rexEmailCampaignSend');
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   const mode=event.submitter?.dataset.campaignMode==='test'?'test':'send';
   const confirmed=mode==='test'?
    window.confirm('Send a test email only to your own admin email?'):
    window.confirm('Queue this campaign for ALL customers who opted in to marketing emails?');
   if(!confirmed)return;
   const values=Object.fromEntries(new FormData(form).entries());
   testButton.disabled=true;sendButton.disabled=true;
   status.textContent=mode==='test'?'Sending test to your admin email…':'Checking admin access and queuing campaign…';
   try{
    const rpcName=mode==='test'?'admin_queue_discount_email_test':'admin_queue_discount_email';
    const {data,error}=await rexSupabase.rpc(rpcName,{
     p_subject:String(values.subject||'').trim(),p_title:String(values.title||'').trim(),
     p_message:String(values.message||'').trim(),p_promo_code:String(values.promo_code||'').trim()||null,
     p_button_url:String(values.button_url||'/men').trim()
    });
    if(error)throw error;
    const count=Number(data?.recipientCount||0);
    status.textContent=mode==='test'?'Test email queued only for your admin email. Check inbox and spam.':
      `Campaign queued for ${count} opted-in customer${count===1?'':'s'}. Delivery depends on your configured email worker.`;
    if(mode==='send'){form.reset();document.getElementById('rexEmailButtonUrl').value='/men';}
   }catch(error){console.error('[R-EX] Discount email campaign failed:',error);status.textContent=error?.message||'Could not queue the email.';}
   finally{testButton.disabled=false;sendButton.disabled=false;}
  });
 }
 window.addEventListener('rex:admin-ready',initRexDiscountEmailCampaign);
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',initRexDiscountEmailCampaign,{once:true});
 else initRexDiscountEmailCampaign();
})();


/* R-EX V2 | Admin clean boot. Runs only on /admin and never starts generic REx app.js. */
(function(){'use strict';
 const page=document.getElementById('adminPage'); if(!page)return;
 document.documentElement.classList.add('rex-admin-mode');
 const slot=document.getElementById('rexV2MainSlot');
 if(slot && !slot.contains(page)) slot.replaceWith(page);
 let started=false;
 window.__rexV2StartAuthorizedModules=function(){
   if(started || page.dataset.rexAdminAuthorized!=='true')return;
   started=true;
   // These modules register listeners first; the following rex:admin-ready fires only after verified access.
   try{initAdminProducts()}catch(e){console.error('[R-EX Admin] Products init',e)}
   try{initAdminAddProduct()}catch(e){console.error('[R-EX Admin] Editor init',e)}
   try{initAdminOrders()}catch(e){console.error('[R-EX Admin] Orders init',e)}
 };
 function setupMobileMenu(){
   const toggle=document.getElementById('adminMobileMenu');
   if(!toggle||toggle.dataset.bound==='1')return;
   toggle.dataset.bound='1';
   const close=()=>{page.classList.remove('admin-menu-open');toggle.setAttribute('aria-expanded','false')};
   toggle.addEventListener('click',()=>{let b=page.classList.toggle('admin-menu-open');toggle.setAttribute('aria-expanded',String(b))});
   page.querySelectorAll('[data-admin-view]').forEach(b=>b.addEventListener('click',close));
   document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
   document.addEventListener('click',e=>{if(page.classList.contains('admin-menu-open')&&!e.target.closest('.admin-sidebar')&&!e.target.closest('#adminMobileMenu'))close()});
 }
 function bootAdmin(){
   setupMobileMenu();
   if(typeof rexSupabase==='undefined'||!rexSupabase?.auth||!rexSupabase?.from){
     const wait=document.getElementById('adminAccessState');
     const deny=document.getElementById('adminAccessDenied');
     if(wait) wait.hidden=true;
     if(deny){deny.hidden=false;const m=deny.querySelector('p:not(.admin-eyebrow)');if(m)m.textContent='The administration connection is unavailable. Check Global JavaScript and reload.';}
     return;
   }
   initAdminPage();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bootAdmin,{once:true});
 else bootAdmin();
})();
