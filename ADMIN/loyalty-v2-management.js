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
    for(const spec of sections){
      const section=el("section"); section.style.margin="24px 0";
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
      const head=el("thead"); const hr=el("tr"); spec.labels.forEach(label=>hr.append(el("th",label))); if(["loyalty_gift_inventory","loyalty_product_reviews","customer_email_outbox"].includes(spec.table))hr.append(el("th","Action")); head.append(hr); table.append(head);
      const body=el("tbody"); table.append(body); wrap.append(table); table.hidden=true;
      btn.addEventListener("click",async()=>{
        btn.disabled=true; body.replaceChildren(); table.hidden=true; status.textContent="Loading...";
        try{
          const {data,error}=await rexSupabase.from(spec.table).select(spec.fields.join(",")).order(spec.table==="customer_email_outbox"?"scheduled_at":"created_at",{ascending:false}).limit(100);
          if(error) throw error;
          if(page.dataset.rexAdminAuthorized!=="true") return;
          for(const item of data||[]){
            const row=el("tr"); for(const field of spec.fields){const value=item[field]; const cell=el("td",value===null||value===undefined?"—":String(value)); cell.style.cssText="padding:10px 6px;border-bottom:1px solid rgba(128,128,128,.25);overflow-wrap:anywhere";row.append(cell);} if(spec.table==="loyalty_gift_inventory"){const td=el("td");const edit=el("button","EDIT","admin-loyalty-open");edit.type="button";edit.onclick=()=>editGift(item);td.append(edit);row.append(td);}
            if(spec.table==="loyalty_product_reviews"){const td=el("td");for(const value of ["published","hidden"]){const action=el("button",value==="published"?"PUBLISH":"HIDE","admin-loyalty-open");action.type="button";action.disabled=item.moderation_status===value;action.onclick=async()=>{if(value==="hidden"&&!window.confirm("Hide only content that violates the review policy. Continue?"))return;action.disabled=true;try{const {data,error}=await rexSupabase.from(spec.table).update({moderation_status:value}).eq("id",item.id).eq("moderation_status",item.moderation_status).select("id").single();if(error||!data)throw error||new Error("No change");btn.click();}catch(e){status.textContent="Moderation failed. Refresh before retrying.";action.disabled=false;}};td.append(action);}row.append(td);} if(spec.table==="customer_email_outbox"){const td=el("td");if(item.status==="failed"&&!item.sent_at&&item.event_type!=="points_expiry"){const retry=el("button","RETRY EMAIL","admin-loyalty-open");retry.type="button";retry.onclick=async()=>{if(!window.confirm("Queue one retry for this failed email?"))return;retry.disabled=true;try{const {data,error}=await rexSupabase.functions.invoke("rex-loyalty-admin-retry",{body:{id:String(item.id)}});if(error||!data?.queued)throw error||new Error("Not eligible");btn.click();}catch(e){status.textContent="Retry not queued. Refresh before trying again.";retry.disabled=false;}};td.append(retry);}row.append(td);} body.append(row);
          }
          table.hidden=!data?.length; status.textContent=data?.length?data.length+" records (latest 100).":"No records.";
        }catch(e){status.textContent="Unable to load records. Check administrator access.";}
        finally{btn.disabled=false;}
      });
      root.append(section);
    }
    panel.append(root);
    window.addEventListener("rex:admin-ready",()=>{if(page.dataset.rexAdminAuthorized!=="true") root.remove();});
    rexSupabase.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT")root.remove();});
  }
  window.addEventListener("rex:admin-ready",mount);
  window.addEventListener("rex:admin-view-changed",mount);
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",mount); else mount();
})();
