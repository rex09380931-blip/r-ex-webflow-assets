/* R-EX Rewards — staged administration extension. Load after R-EX-Admin-V2.js. */
(() => {
  "use strict";
  const sections = [
    { title:"Gift Inventory", table:"loyalty_gift_inventory", fields:["name","gift_type","stock_quantity","unit_cost","is_active"], labels:["Gift","Type","Stock","Unit cost (AED)","Active"] },
    { title:"Gift Tracking", table:"loyalty_gift_entitlements", fields:["user_id","gift_type","status","order_id","expires_at","delivered_at"], labels:["Member","Type","Status","Order","Expiry","Delivered"] },
    { title:"Product Reviews", table:"loyalty_product_reviews", fields:["product_id","order_id","rating","review_text","moderation_status","bonus_points"], labels:["Product","Order","Rating","Review","Status","Points"] },
    { title:"Email History", table:"customer_email_outbox", fields:["event_type","user_id","status","attempts","scheduled_at","sent_at"], labels:["Event","Member","Status","Attempts","Scheduled","Sent"] }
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
      const wrap=el("div"); wrap.style.overflowX="auto"; section.append(wrap);
      const table=el("table"); table.style.cssText="width:100%;text-align:left;border-collapse:collapse";
      const head=el("thead"); const hr=el("tr"); spec.labels.forEach(label=>hr.append(el("th",label))); head.append(hr); table.append(head);
      const body=el("tbody"); table.append(body); wrap.append(table); table.hidden=true;
      btn.addEventListener("click",async()=>{
        btn.disabled=true; body.replaceChildren(); table.hidden=true; status.textContent="Loading...";
        try{
          const {data,error}=await rexSupabase.from(spec.table).select(spec.fields.join(",")).order(spec.table==="customer_email_outbox"?"scheduled_at":"created_at",{ascending:false}).limit(100);
          if(error) throw error;
          if(page.dataset.rexAdminAuthorized!=="true") return;
          for(const item of data||[]){
            const row=el("tr"); for(const field of spec.fields){const value=item[field]; const cell=el("td",value===null||value===undefined?"—":String(value)); cell.style.cssText="padding:10px 6px;border-bottom:1px solid rgba(128,128,128,.25);overflow-wrap:anywhere";row.append(cell);} body.append(row);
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
