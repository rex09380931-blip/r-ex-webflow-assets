/* R-EX launch reconciliation. Admin RPC remains the authority. */
window.rexShowLaunchReconciliation=async function({client,product,section,say,onComplete}){
const r=await client.from("product_variants").select("id,size,color_name").eq("product_id",product.id).eq("is_active",true);
if(r.error)throw r.error;if(!r.data?.length)throw new Error("No active variants.");
const info=await client.rpc("rex_preorder_admin_launch_status");if(info.error)throw info.error;
const offer=(info.data||[]).find(x=>x.sku===product.sku);if(!offer)throw new Error("Could not load pre-order capacity.");
section.querySelector(".rex-launch-reconciliation")?.remove();
const el=(tag,value)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;return n};
const panel=el("div");panel.className="rex-launch-reconciliation";panel.style.cssText="border:1px solid #aaa;padding:16px;margin:12px 0;display:grid;gap:10px";
panel.append(el("h4","RECEIVED STOCK — LAUNCH RECONCILIATION"),el("p","Enter total units received for this launch, INCLUDING units already allocated to paid pre-orders. The system deducts paid quantities. All pending payments must be resolved."));
const rows=r.data.map(v=>{const paid=Number((offer.variants||[]).find(a=>a.variant_id===v.id)?.paid||0);
const label=el("label");label.style.cssText="display:grid;gap:5px";label.append(el("span",v.size+" / "+v.color_name+" · Paid: "+paid));
const input=el("input");input.type="number";input.min=String(paid);input.max="999999";input.step="1";input.required=true;input.placeholder="Total received";
const summary=el("small","Estimated regular stock: —");input.addEventListener("input",()=>{summary.textContent=input.value===""?"Estimated regular stock: —":"Estimated regular stock: "+Math.max(0,Number(input.value)-paid)});
label.append(input,summary);panel.append(label);return {v,input,paid};});
const ok=el("button","CONFIRM RECEIVED STOCK & CLOSE PRE-ORDER");ok.type="button";ok.className="rex-padmin-save";
const cancel=el("button","CANCEL");cancel.type="button";cancel.className="rex-stage-edit";cancel.onclick=()=>panel.remove();panel.append(ok,cancel);section.append(panel);
ok.onclick=async()=>{const quantities={};for(const x of rows){const n=Number(x.input.value);if(!x.input.value.trim()||!Number.isInteger(n)||n<x.paid||n>999999){say("Enter valid received quantities for every variant.",true);return;}quantities[x.v.id]=n;}
if(!confirm("Confirm received stock, subtract paid pre-orders and move the product to Draft?"))return;
ok.disabled=true;try{const result=await client.rpc("rex_admin_reconcile_preorder_launch",{p_product:product.id,p_received:quantities});if(result.error)throw result.error;panel.remove();say("Stock reconciled. Product is DRAFT. Review and select ACTIVE.");window.dispatchEvent(new CustomEvent("rex:admin-products-refresh"));await onComplete();}catch(err){say("Reconciliation failed: "+err.message,true);ok.disabled=false;}};
};