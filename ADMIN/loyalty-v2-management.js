/* R-EX Rewards — staged administration extension. Load after R-EX-Admin-V2.js. */
(() => {
  "use strict";
  const sections = [
    { title:"Gift Inventory", table:"loyalty_gift_inventory", fields:["id","name","gift_type","stock_quantity","unit_cost","is_active"], labels:["ID","Gift","Type","Stock","Unit cost (AED)","Active"] },
    { title:"Gift Tracking", table:"loyalty_gift_entitlements", fields:["user_id","gift_type","status","order_id","expires_at","delivered_at"], labels:["Member","Type","Status","Order","Expiry","Delivered"] },
    { title:"Product Reviews", table:"loyalty_product_reviews", fields:["id","product_id","order_id","rating","review_text","moderation_status","bonus_points"], labels:["ID","Product","Order","Rating","Review","Status","Points"] },
    { title:"Email History", table:"customer_email_outbox", fields:["id","event_type","user_id","status","attempts","scheduled_at","sent_at","last_error"], labels:["ID","Event","Member","Status","Attempts","Scheduled","Sent","Error"] }
  ];
  function el(tag, text, cls) {
    const node=document.createElement(tag); if(text!==undefined) node.textContent=text; if(cls) node.className=cls; return node;
  }
  function mount(){
    const page=document.getElementById("adminPage");
    const panel=page?.querySelector('[data-admin-panel="loyalty"]');
    if(!panel || page.dataset.rexAdminAuthorized!=="true" || panel.querySelector("#rexLoyaltyV2Management")) return;
    if(typeof rexSupabase==="undefined") return;
    const root=el("section"); root.id="rexLoyaltyV2Management"; root.style.marginTop="32px";
    root.append(el("h2","LOYALTY MANAGEMENT"));
    const style=el("style");style.textContent=`
      #rexLoyaltyV2Management [hidden]{display:none!important}
      #rexLoyaltyV2Management .rex-loyalty-tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:18px 0}
      #rexLoyaltyV2Management .rex-return-items{display:grid;gap:8px;margin:6px 0}
      #rexLoyaltyV2Management .rex-return-item{display:grid;grid-template-columns:1fr 110px;gap:10px;align-items:center;font-size:12px}
      #rexLoyaltyV2Management .rex-return-actions{display:flex;flex-wrap:wrap;gap:6px}
      #rexLoyaltyV2Management .rex-return-note{font-size:11px;color:#6b645b;margin:4px 0 0}
      #rexLoyaltyV2Management .rex-loyalty-tab{padding:17px 12px;background:#fffdf9;border:1px solid #d5cec4;text-align:left;color:#262621;cursor:pointer;font:600 13px Arial,sans-serif}
      #rexLoyaltyV2Management .rex-loyalty-tab[aria-pressed=true]{background:#242621;color:#fff;border-color:#242621}
      #rexLoyaltyV2Management .rex-loyalty-tab small{display:block;font-weight:400;font-size:11px;margin-top:7px;opacity:.8}
      #rexLoyaltyV2Management .rex-loyalty-pane{padding:22px;border:1px solid #d5cec4;background:#fffdf9}
      #rexLoyaltyV2Management .rex-loyalty-pane h3{margin:0;font-size:20px}
      #rexLoyaltyV2Management table{margin-top:16px;font-size:12px}
      #rexLoyaltyV2Management th{padding:12px 8px;background:#f1ede6;white-space:nowrap;font-size:11px;text-transform:uppercase;letter-spacing:.3px}
      #rexLoyaltyV2Management td{padding:12px 8px!important;vertical-align:middle}
      #rexLoyaltyV2Management form{background:#f5f2ed;border:1px solid #d5cec4;padding:20px;box-sizing:border-box}
      #rexLoyaltyV2Management form label{display:grid;gap:6px;font-size:12px;font-weight:600}
      #rexLoyaltyV2Management form input:not([type=checkbox]),#rexLoyaltyV2Management form select{width:100%;padding:10px;border:1px solid #c9c1b7;background:#fff;color:#222;box-sizing:border-box;min-height:40px}
      #rexLoyaltyV2Management form label:has(input[type=checkbox]){display:flex;align-items:center;gap:9px}
      #rexLoyaltyV2Management .rex-status{font-weight:600;text-transform:capitalize}
      @media(max-width:900px){#rexLoyaltyV2Management .rex-loyalty-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}#rexLoyaltyV2Management .rex-loyalty-pane{padding:14px}}
    `;root.append(style);
    const nav=el("div",undefined,"rex-loyalty-tabs");root.append(nav);
    const panes=[],tabs=[];
    const descriptions=["Manage stock & costs","Track gift fulfillment","Manage customer reviews","Monitor notifications"];
    function selectTab(index){panes.forEach((p,i)=>{p.hidden=i!==index;tabs[i].setAttribute("aria-pressed",String(i===index));});}
    function format(field,value){
      if(value===null||value===undefined)return "—";
      if(field==="is_active")return value?"Active":"Inactive";
      if(field==="unit_cost")return "AED "+Number(value).toFixed(2);
      if(field.endsWith("_at")){const d=new Date(value);return Number.isNaN(d.getTime())?String(value):new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dubai",dateStyle:"medium",timeStyle:"short"}).format(d);}
      if(field.endsWith("_id"))return String(value).length>16?String(value).slice(0,8)+"…"+String(value).slice(-4):String(value);
      if(["gift_type","event_type","status","moderation_status"].includes(field))return String(value).replace(/_/g," ").replace(/^./,c=>c.toUpperCase());
      return String(value);
    }
    for(const spec of sections){
      const index=panes.length;
      const section=el("section",undefined,"rex-loyalty-pane");section.style.margin="16px 0";section.hidden=index!==0;
      const tab=el("button",spec.title,"rex-loyalty-tab");tab.type="button";tab.append(el("small",descriptions[index]));tab.setAttribute("aria-pressed",String(index===0));tab.onclick=()=>selectTab(index);nav.append(tab);tabs.push(tab);panes.push(section);
      const header=el("div"); header.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap";
      header.append(el("h3",spec.title));
      const btn=el("button","LOAD / REFRESH","admin-loyalty-open"); btn.type="button"; header.append(btn); section.append(header);
      const status=el("p","Select Load / Refresh."); status.setAttribute("role","status"); section.append(status);
      if(spec.table==="loyalty_gift_inventory") { const add=el("button","ADD GIFT","admin-loyalty-open"); add.type="button"; section.append(add); add.addEventListener("click",()=>editGift(null)); }
      async function editGift(item){
        const form=el("form"); form.style.cssText="display:grid;gap:10px;margin:12px 0;max-width:480px";
        const fields={};
        function field(name,label,type,value){const l=el("label",label);const i=el("input");i.type=type;i.value=value??"";i.required=true;l.append(i);form.append(l);fields[name]=i;return i;}
        field("name","Gift name","text",item?.name);
        if(!item){const l=el("label","Gift type");const select=el("select");for(const type of ["welcome","birthday","gold_upgrade","platinum_upgrade"]){const o=el("option",type);o.value=type;select.append(o);}l.append(select);form.append(l);fields.gift_type=select;}
        const stock=field("stock_quantity","Stock quantity","number",item?.stock_quantity??0);stock.min="0";stock.step="1";
        const cost=field("unit_cost","Unit cost (AED)","number",item?.unit_cost??0);cost.min="0";cost.step="0.01";
        const active=el("input");active.type="checkbox";active.checked=item?.is_active??false;const al=el("label","Active ");al.append(active);form.append(al);
        const save=el("button","SAVE","admin-loyalty-open");save.type="submit";const cancel=el("button","CANCEL","admin-loyalty-open");cancel.type="button";cancel.onclick=()=>form.remove();form.append(save,cancel);section.querySelector("form")?.remove();section.insertBefore(form,wrap);
        form.onsubmit=async e=>{e.preventDefault();if(!fields.name.value.trim()||!Number.isInteger(Number(stock.value))||Number(stock.value)<0||Number(cost.value)<0)return;save.disabled=true;try{const values={name:fields.name.value.trim(),stock_quantity:Number(stock.value),unit_cost:Number(cost.value),is_active:active.checked};let q;if(item){q=rexSupabase.from(spec.table).update(values).eq("id",item.id).eq("stock_quantity",item.stock_quantity);}else{q=rexSupabase.from(spec.table).insert({...values,gift_type:fields.gift_type.value});}const {data,error}=await q.select("id").single();if(error||!data)throw error||new Error("No record saved");form.remove();btn.click();}catch(e){status.textContent="Save failed. Refresh before retrying.";}finally{save.disabled=false;}};
      }
      const wrap=el("div"); wrap.style.overflowX="auto"; section.append(wrap);
      const table=el("table"); table.style.cssText="width:100%;text-align:left;border-collapse:collapse";
      const head=el("thead"); const hr=el("tr"); spec.labels.forEach((label,i)=>{if(spec.fields[i]!=="id")hr.append(el("th",label));}); if(["loyalty_gift_inventory","loyalty_product_reviews","customer_email_outbox"].includes(spec.table))hr.append(el("th","Action")); head.append(hr); table.append(head);
      const body=el("tbody"); table.append(body); wrap.append(table); table.hidden=true;
      btn.addEventListener("click",async()=>{
        btn.disabled=true; body.replaceChildren(); table.hidden=true; status.textContent="Loading...";
        try{
          const {data,error}=await rexSupabase.from(spec.table).select(spec.fields.join(",")).order(spec.table==="customer_email_outbox"?"scheduled_at":"created_at",{ascending:false}).limit(100);
          if(error) throw error;
          if(page.dataset.rexAdminAuthorized!=="true") return;
          for(const item of data||[]){
            const row=el("tr"); for(const field of spec.fields){if(field==="id")continue;const value=item[field]; const cell=el("td",format(field,value));if(field.endsWith("_id")&&value)cell.title=String(value);if(["status","moderation_status","is_active"].includes(field))cell.className="rex-status"; cell.style.cssText="padding:10px 6px;border-bottom:1px solid rgba(128,128,128,.25);overflow-wrap:anywhere";row.append(cell);} if(spec.table==="loyalty_gift_inventory"){const td=el("td");const edit=el("button","EDIT","admin-loyalty-open");edit.type="button";edit.onclick=()=>editGift(item);td.append(edit);row.append(td);}
            if(spec.table==="loyalty_product_reviews"){const td=el("td");for(const value of ["published","hidden"]){const action=el("button",value==="published"?"PUBLISH":"HIDE","admin-loyalty-open");action.type="button";action.disabled=item.moderation_status===value;action.onclick=async()=>{if(value==="hidden"&&!window.confirm("Hide only content that violates the review policy. Continue?"))return;action.disabled=true;try{const {data,error}=await rexSupabase.from(spec.table).update({moderation_status:value}).eq("id",item.id).eq("moderation_status",item.moderation_status).select("id").single();if(error||!data)throw error||new Error("No change");btn.click();}catch(e){status.textContent="Moderation failed. Refresh before retrying.";action.disabled=false;}};td.append(action);}row.append(td);} if(spec.table==="customer_email_outbox"){const td=el("td");if(item.status==="failed"&&!item.sent_at&&item.event_type!=="points_expiry"){const retry=el("button","RETRY EMAIL","admin-loyalty-open");retry.type="button";retry.onclick=async()=>{if(!window.confirm("Queue one retry for this failed email?"))return;retry.disabled=true;try{const {data,error}=await rexSupabase.functions.invoke("rex-loyalty-admin-retry",{body:{id:String(item.id)}});if(error||!data?.queued)throw error||new Error("Not eligible");btn.click();}catch(e){status.textContent="Retry not queued. Refresh before trying again.";retry.disabled=false;}};td.append(retry);}row.append(td);} body.append(row);
          }
          table.hidden=!data?.length; status.textContent=data?.length?data.length+" records (latest 100).":"No records.";
        }catch(e){status.textContent="Unable to load records. Check administrator access.";}
        finally{btn.disabled=false;}
      });
      root.append(section);
    }
    mountReturns(root, nav, tabs, panes, selectTab, format, page);
    panel.append(root);
    window.addEventListener("rex:admin-ready",()=>{if(page.dataset.rexAdminAuthorized!=="true") root.remove();});
    rexSupabase.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT")root.remove();});
  }
  /* ---- Returns: register -> verify refund with Ziina (server-side) -> settle rewards ----
     All writes go through admin-checked RPCs / Edge Functions. No refund is ever created here:
     verification only reads an existing Ziina refund. Text is always set with textContent. */
  function mountReturns(root, nav, tabs, panes, selectTab, format, page){
    const index=panes.length;
    const section=el("section",undefined,"rex-loyalty-pane");section.style.margin="16px 0";section.hidden=true;
    const tab=el("button","Returns","rex-loyalty-tab");tab.type="button";tab.append(el("small","Verify refunds & settle rewards"));
    tab.setAttribute("aria-pressed","false");tab.onclick=()=>selectTab(index);nav.append(tab);tabs.push(tab);panes.push(section);

    const header=el("div");header.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap";
    header.append(el("h3","Returns"));
    const controls=el("div",undefined,"rex-return-actions");
    const filter=el("select");filter.setAttribute("aria-label","Filter returns by status");
    for(const [value,label] of [["","All statuses"],["pending","Pending"],["needs_review","Needs review"],["applied","Applied"]]){const o=el("option",label);o.value=value;filter.append(o);}
    const load=el("button","LOAD / REFRESH","admin-loyalty-open");load.type="button";
    const register=el("button","REGISTER RETURN","admin-loyalty-open");register.type="button";
    controls.append(filter,load,register);header.append(controls);section.append(header);
    section.append(el("p","Rewards are only reversed after the Ziina refund is verified. Register the returned quantities, verify the refund reference, then settle.","rex-return-note"));
    const status=el("p","Select Load / Refresh.");status.setAttribute("role","status");section.append(status);
    const formSlot=el("div");section.append(formSlot);
    const wrap=el("div");wrap.style.overflowX="auto";section.append(wrap);
    const table=el("table");table.style.cssText="width:100%;text-align:left;border-collapse:collapse";table.hidden=true;
    const head=el("thead");const hr=el("tr");
    for(const label of ["Order","Status","Returned","Reward change","Refund","Result","Created","Action"])hr.append(el("th",label));
    head.append(hr);table.append(head);const body=el("tbody");table.append(body);wrap.append(table);

    const errorText=(e,fallback)=>{const m=String(e?.message||e?.context?.error||"");return m&&m.length<160?m:fallback;};
    const td=(text,title)=>{const c=el("td",text);c.style.cssText="padding:10px 6px;border-bottom:1px solid rgba(128,128,128,.25);overflow-wrap:anywhere";if(title)c.title=title;return c;};
    const qtySummary=q=>q&&typeof q==="object"?Object.values(q).reduce((s,n)=>s+Number(n||0),0)+" unit(s)":"—";
    function rewardSummary(d){
      if(!d)return "—";
      const pts=Number(d.base_points||0)+Number(d.birthday_points||0)+Number(d.review_points||0);
      const parts=[];if(pts)parts.push("−"+pts+" pts");if(Number(d.cashback_earned))parts.push("−AED "+Number(d.cashback_earned).toFixed(2)+" cashback");if(Number(d.cashback_used))parts.push("+AED "+Number(d.cashback_used).toFixed(2)+" restore");
      return parts.join(" · ")||"No reward change";
    }
    function resultSummary(s){
      if(!s)return "—";
      if(s.status==="applied"){const bits=["Applied"];if(s.tier_before!==s.tier_after)bits.push("tier "+s.tier_before+" → "+s.tier_after);if(Number(s.cashback_spent_written_off))bits.push("written off AED "+Number(s.cashback_spent_written_off).toFixed(2));if(Number(s.cashback_restore_forfeited_expired))bits.push("expired restore AED "+Number(s.cashback_restore_forfeited_expired).toFixed(2));if(s.upgrade_gift_review_required)bits.push("check upgrade gift");return bits.join(" · ");}
      if(s.reason)return "Needs review: "+String(s.reason).replace(/_/g," ");
      return s.note?"Note: "+s.note:"—";
    }

    async function refresh(){
      load.disabled=true;body.replaceChildren();table.hidden=true;status.textContent="Loading...";
      try{
        const {data,error}=await rexSupabase.rpc("rex_v2_admin_returns",{p_status:filter.value||null});
        if(error)throw error;
        if(page.dataset.rexAdminAuthorized!=="true")return;
        const rows=Array.isArray(data)?data:[];
        for(const r of rows){
          const row=el("tr");
          row.append(td(r.order_number||format("order_id",r.order_id),r.order_id));
          const st=td(format("status",r.status));st.className="rex-status";row.append(st);
          row.append(td(qtySummary(r.returned_quantities)));
          row.append(td(rewardSummary(r.reward_delta)));
          row.append(td(r.verified_refund?("Verified AED "+Number(r.verified_refund.amount).toFixed(2)):"Not verified",r.verified_refund?.reference||""));
          row.append(td(resultSummary(r.settlement)));
          row.append(td(format("created_at",r.created_at)));
          const actions=el("td");actions.className="rex-return-actions";
          if(r.status!=="applied"&&!r.verified_refund){const b=el("button","VERIFY REFUND","admin-loyalty-open");b.type="button";b.disabled=!r.payment_id;b.title=r.payment_id?"":"No paid Ziina payment found for this order";b.onclick=()=>verifyForm(r);actions.append(b);const m=el("button","CONFIRM MANUALLY","admin-loyalty-open");m.type="button";m.disabled=!r.payment_id;m.title="Refund already made by hand in the Ziina account";m.onclick=()=>manualForm(r);actions.append(m);}
          if(r.status!=="applied"&&r.verified_refund){
            const b=el("button","SETTLE","admin-loyalty-open");b.type="button";b.onclick=()=>settle(r,false,b);actions.append(b);
            if(r.settlement?.reason==="earned_cashback_already_spent"){const w=el("button","SETTLE + WRITE OFF","admin-loyalty-open");w.type="button";w.onclick=()=>settle(r,true,w);actions.append(w);}
          }
          if(!actions.childNodes.length)actions.append(el("span","—"));
          row.append(actions);body.append(row);
        }
        table.hidden=!rows.length;status.textContent=rows.length?rows.length+" return(s) (latest 200).":"No returns.";
      }catch(e){status.textContent="Unable to load returns: "+errorText(e,"check administrator access.");}
      finally{load.disabled=false;}
    }

    function verifyForm(r){
      formSlot.replaceChildren();
      const form=el("form");form.style.cssText="display:grid;gap:10px;margin:12px 0;max-width:520px";
      form.append(el("p","Order "+(r.order_number||r.order_id)+": paste the Ziina refund ID. The server reads the refund from Ziina and checks the payment, amount and currency before recording it. No money is moved.","rex-return-note"));
      const l=el("label","Ziina refund ID");const input=el("input");input.required=true;input.maxLength=200;input.pattern="[A-Za-z0-9_-]{1,200}";input.autocomplete="off";l.append(input);form.append(l);
      const ok=el("button","VERIFY WITH ZIINA","admin-loyalty-open");ok.type="submit";const cancel=el("button","CANCEL","admin-loyalty-open");cancel.type="button";cancel.onclick=()=>form.remove();form.append(ok,cancel);
      form.onsubmit=async e=>{
        e.preventDefault();const ref=input.value.trim();if(!/^[A-Za-z0-9_-]{1,200}$/.test(ref))return;ok.disabled=true;status.textContent="Verifying with Ziina...";
        try{const {data,error}=await rexSupabase.functions.invoke("rex-loyalty-verify-refund",{body:{event_id:r.id,payment_id:r.payment_id,refund_reference:ref}});
          if(error||!data?.verified)throw error||new Error("Refund not verified");form.remove();await refresh();status.textContent="Refund verified. You can now settle this return.";}
        catch(err){status.textContent="Ziina could not verify this refund (refunds made in the Ziina dashboard are often not visible to the API). If you refunded it by hand, use CONFIRM MANUALLY.";ok.disabled=false;}
      };
      formSlot.append(form);input.focus();
    }

    function manualForm(r){
      formSlot.replaceChildren();
      const form=el("form");form.style.cssText="display:grid;gap:10px;margin:12px 0;max-width:520px";
      form.append(el("p","Order "+(r.order_number||r.order_id)+": confirm a refund you already made by hand in the Ziina account. The amount must equal the full amount expected for this return (the server checks it). This is recorded as a manual verification under your name. No money is moved.","rex-return-note"));
      const l1=el("label","Refund reference (from Ziina)");const ref=el("input");ref.required=true;ref.maxLength=200;ref.autocomplete="off";l1.append(ref);
      const l2=el("label","Refunded amount (AED)");const amt=el("input");amt.required=true;amt.type="number";amt.step="0.01";amt.min="0.01";l2.append(amt);
      const l3=el("label","How you checked it (required)");const note=el("textarea");note.required=true;note.minLength=5;note.maxLength=500;note.rows=2;l3.append(note);
      const ok=el("button","CONFIRM REFUND","admin-loyalty-open");ok.type="submit";const cancel=el("button","CANCEL","admin-loyalty-open");cancel.type="button";cancel.onclick=()=>form.remove();
      form.append(l1,l2,l3,ok,cancel);
      form.onsubmit=async e=>{
        e.preventDefault();ok.disabled=true;status.textContent="Recording manual verification...";
        try{const {error}=await rexSupabase.rpc("rex_v2_admin_verify_refund_manual",{p_event:r.id,p_reference:ref.value.trim(),p_amount:Number(amt.value),p_note:note.value.trim()});
          if(error)throw error;form.remove();await refresh();status.textContent="Refund confirmed manually. You can now settle this return.";}
        catch(err){status.textContent="Not confirmed: "+errorText(err,"check the amount and note.");ok.disabled=false;}
      };
      formSlot.append(form);ref.focus();
    }

    async function settle(r,writeOff,button){
      let note=null;
      if(writeOff){note=window.prompt("Part of the earned cashback was already spent by the customer. Settling writes it off (no debt is created). Enter a note for the audit log:");if(!note||!note.trim())return;note=note.trim().slice(0,500);}
      else if(!window.confirm("Reverse the rewards for this verified return? This cannot be undone from the admin."))return;
      button.disabled=true;status.textContent="Settling...";
      try{const {data,error}=await rexSupabase.rpc("rex_v2_admin_settle_return",{p_event:r.id,p_allow_cashback_shortfall:writeOff,p_note:note});
        if(error)throw error;await refresh();status.textContent=data?.status==="applied"?"Return settled.":"Not settled: "+String(data?.reason||"needs review").replace(/_/g," ")+".";}
      catch(e){status.textContent="Settlement failed: "+errorText(e,"refresh and try again.");button.disabled=false;}
    }

    register.onclick=()=>{
      formSlot.replaceChildren();
      const form=el("form");form.style.cssText="display:grid;gap:10px;margin:12px 0;max-width:560px";
      const ol=el("label","Order ID");const orderInput=el("input");orderInput.required=true;orderInput.placeholder="Order UUID from the Orders tab";orderInput.autocomplete="off";ol.append(orderInput);
      const loadItems=el("button","LOAD ITEMS","admin-loyalty-open");loadItems.type="button";
      const items=el("div",undefined,"rex-return-items");
      const nl=el("label","Note (optional)");const noteInput=el("input");noteInput.maxLength=500;nl.append(noteInput);
      const save=el("button","REGISTER","admin-loyalty-open");save.type="submit";save.disabled=true;
      const cancel=el("button","CANCEL","admin-loyalty-open");cancel.type="button";cancel.onclick=()=>form.remove();
      form.append(ol,loadItems,items,nl,save,cancel);formSlot.append(form);orderInput.focus();
      const qtyInputs=new Map();
      loadItems.onclick=async()=>{
        const id=orderInput.value.trim();items.replaceChildren();qtyInputs.clear();save.disabled=true;
        if(!/^[0-9a-f-]{36}$/i.test(id)){items.append(el("p","Enter a valid order ID.","rex-return-note"));return;}
        loadItems.disabled=true;
        try{const {data,error}=await rexSupabase.from("order_items").select("product_id,product_name,size,color_name,quantity").eq("order_id",id);
          if(error)throw error;
          const byProduct=new Map();
          for(const it of data||[]){if(!it.product_id)continue;const cur=byProduct.get(it.product_id)||{name:it.product_name||"Item",qty:0};cur.qty+=Number(it.quantity||0);byProduct.set(it.product_id,cur);}
          if(!byProduct.size){items.append(el("p","No returnable products found for this order.","rex-return-note"));return;}
          for(const [pid,info] of byProduct){const row=el("label",undefined,"rex-return-item");row.append(el("span",info.name+" (bought "+info.qty+")"));const q=el("input");q.type="number";q.min="0";q.max=String(info.qty);q.step="1";q.value="0";q.setAttribute("aria-label","Units returned: "+info.name);row.append(q);items.append(row);qtyInputs.set(pid,{input:q,max:info.qty});}
          save.disabled=false;
        }catch(e){items.append(el("p","Could not load order items: "+errorText(e,"check the order ID."),"rex-return-note"));}
        finally{loadItems.disabled=false;}
      };
      form.onsubmit=async e=>{
        e.preventDefault();const quantities={};
        for(const [pid,{input,max}] of qtyInputs){const n=Number(input.value);if(!Number.isInteger(n)||n<0||n>max){status.textContent="Check the returned quantities.";return;}if(n>0)quantities[pid]=n;}
        if(!Object.keys(quantities).length){status.textContent="Enter at least one returned unit.";return;}
        if(!window.confirm("Register this return? Rewards will only change after the refund is verified and settled."))return;
        save.disabled=true;status.textContent="Registering...";
        try{const {data,error}=await rexSupabase.rpc("rex_v2_admin_register_return",{p_order:orderInput.value.trim(),p_quantities:quantities,p_note:noteInput.value.trim()||null});
          if(error)throw error;form.remove();filter.value="";await refresh();status.textContent=data?.duplicate?"This return was already registered.":"Return registered. Next: verify the Ziina refund.";}
        catch(err){status.textContent="Registration failed: "+errorText(err,"check the order and quantities.");save.disabled=false;}
      };
    };

    load.onclick=refresh;filter.onchange=refresh;
    root.append(section);
  }

  window.addEventListener("rex:admin-ready",mount);
  window.addEventListener("rex:admin-view-changed",mount);
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",mount); else mount();
})();
