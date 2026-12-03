(function(){if(window.__smartCancelInit)return;window.__smartCancelInit=true;
var activeRoot=null;
function $(id){return document.getElementById(id);}
function dedupeModals(){
  ["smartcancel-cancel-modal","smartcancel-address-modal"].forEach(function(id){
    var list=document.querySelectorAll("#"+id);
    for(var i=1;i<list.length;i++)list[i].parentNode.removeChild(list[i]);
  });
}
function getRoot(el){
  if(el&&el.closest){var r=el.closest(".smartcancel-container");if(r){activeRoot=r;return r;}}
  return activeRoot||document.querySelector(".smartcancel-container");
}
window.openSmartCancelModal=function(el){
  dedupeModals();var r=getRoot(el),t=$("smartcancel-cancel-modal-title");
  if(t&&r){var n=r.getAttribute("data-order-name");t.textContent=n?"Cancel Order "+n:"Cancel Order #1001 (Sample)";}
  var m=$("smartcancel-cancel-modal");if(m)m.classList.add("active");
};
window.closeSmartCancelModal=function(){var m=$("smartcancel-cancel-modal");if(m)m.classList.remove("active");};
window.openSmartAddressModal=function(el){dedupeModals();getRoot(el);var m=$("smartcancel-address-modal");if(m)m.classList.add("active");};
window.closeSmartAddressModal=function(){var m=$("smartcancel-address-modal");if(m)m.classList.remove("active");};
window.confirmOrderCancellation=function(){
  var r=getRoot(),oid=r&&r.getAttribute("data-order-id"),oname=r&&r.getAttribute("data-order-name"),email=r&&r.getAttribute("data-customer-email");
  var sel=$("smartcancel-reason-select"),reason=sel?sel.value:"Customer cancelled";
  if(!oid){alert("Demo Preview: Order cancellation simulated. On live orders, this cancels, restocks, and refunds via Shopify Admin API.");window.closeSmartCancelModal();return;}
  var b=$("smartcancel-confirm-cancel-btn");if(b){b.disabled=true;b.innerText="Processing...";}
  fetch("/apps/smartcancel/cancel",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId:oid,orderName:oname,customerEmail:email,reason:reason})})
  .then(function(x){return x.json();})
  .then(function(x){if(x.success){alert("Your order has been successfully cancelled and refunded.");window.location.reload();}else{alert("Cancellation failed: "+(x.error||"Please contact store support."));if(b){b.disabled=false;b.innerText="Confirm Cancellation";}}})
  .catch(function(){alert("Error processing cancellation. Please contact support.");if(b){b.disabled=false;b.innerText="Confirm Cancellation";}});
};
window.confirmCancellation=window.confirmOrderCancellation;
window.confirmAddressUpdate=function(){
  var r=getRoot(),oid=r&&r.getAttribute("data-order-id"),oname=r&&r.getAttribute("data-order-name"),email=r&&r.getAttribute("data-customer-email");
  function v(id){var e=$(id);return e&&e.value?e.value.trim():"";}
  var addr={name:v("smartcancel-addr-name"),address1:v("smartcancel-addr-1"),address2:v("smartcancel-addr-2"),city:v("smartcancel-addr-city"),zip:v("smartcancel-addr-zip"),province:v("smartcancel-addr-province"),country:v("smartcancel-addr-country")};
  if(!addr.address1||!addr.city||!addr.zip){alert("Please fill in Street Address, City, and Postal/ZIP code.");return;}
  if(!oid){alert("Demo Preview: Shipping address updated. On live orders, this updates Shopify directly.");window.closeSmartAddressModal();return;}
  var b=$("smartcancel-submit-address-btn");if(b){b.disabled=true;b.innerText="Updating...";}
  fetch("/apps/smartcancel/edit-address",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId:oid,orderName:oname,customerEmail:email,shippingAddress:addr})})
  .then(function(x){return x.json();})
  .then(function(x){if(x.success){alert("Your shipping address has been updated successfully!");window.location.reload();}else{alert("Failed to update address: "+(x.error||"Please contact support."));if(b){b.disabled=false;b.innerText="Save New Address";}}})
  .catch(function(){alert("Error updating address. Please contact store support.");if(b){b.disabled=false;b.innerText="Save New Address";}});
};
function reposition(r){
  if(!r||r.parentElement!==document.body)return;
  var sels=[".customer.order",".customer.account","[data-order-details]","[data-customer-orders]",".order-details",".account-orders",".main__content",".content-box",".step__sections","main .page-width","main","#MainContent"];
  for(var i=0;i<sels.length;i++){var t=document.querySelector(sels[i]);if(t){t.insertBefore(r,t.firstChild);return;}}
}
function fillModals(d){
  dedupeModals();var rs=$("smartcancel-reason-select");
  if(rs&&Array.isArray(d.reasons)&&d.reasons.length){rs.innerHTML=d.reasons.map(function(x){return'<option value="'+x.replace(/"/g,"&quot;")+'">'+x+"</option>";}).join("");}
  var rb=$("smartcancel-retention-banner");
  if(rb){if(d.retentionOffer&&d.retentionOffer.enabled){rb.style.display="block";var c=$("smartcancel-retention-code");if(c)c.innerText=d.retentionOffer.code;}else{rb.style.display="none";}}
  if(d.shippingAddress){
    var s=d.shippingAddress,sv=function(id,val){var el=$(id);if(el)el.value=val||"";};
    sv("smartcancel-addr-name",s.name||[s.firstName,s.lastName].filter(Boolean).join(" "));
    sv("smartcancel-addr-1",s.address1);sv("smartcancel-addr-2",s.address2);
    sv("smartcancel-addr-city",s.city);sv("smartcancel-addr-zip",s.zip);
    sv("smartcancel-addr-province",s.province);sv("smartcancel-addr-country",s.country);
  }
}
function renderPortal(r,d){
  var b=r.querySelector(".smartcancel-badge"),a=r.querySelector(".smartcancel-actions");
  if(d.orderName&&!r.getAttribute("data-order-name"))r.setAttribute("data-order-name",d.orderName);
  if(!d.eligibleForCancel&&!d.eligibleForAddressEdit){
    if(b){b.className="smartcancel-badge expired";b.textContent=d.cancelDisabledReason||d.addressEditDisabledReason||"Self-service window closed";}
    if(a)a.style.display="none";return;
  }
  if(b){
    var h=Math.floor(d.remainingMinutes/60),m=d.remainingMinutes%60;
    var tl=h>0?h+"h "+m+"m left to edit or cancel":d.remainingMinutes+" minutes left to edit or cancel";
    b.className=d.remainingMinutes<=15?"smartcancel-badge warning":"smartcancel-badge";
    b.innerHTML='<span class="smartcancel-pulse"></span><span>'+tl+"</span>";
  }
  if(a)a.style.display="flex";fillModals(d);
  var cb=r.querySelector(".smartcancel-open-cancel-btn");if(cb)cb.style.display=d.eligibleForCancel?"inline-flex":"none";
  var eb=r.querySelector(".smartcancel-open-address-btn");if(eb)eb.style.display=d.eligibleForAddressEdit?"inline-flex":"none";
}
function loadRoot(r){
  var oid=r.getAttribute("data-order-id"),oname=r.getAttribute("data-order-name"),email=r.getAttribute("data-customer-email");
  if(!oid){
    var sc=window.Shopify&&window.Shopify.checkout,so=window.Shopify&&window.Shopify.order;
    if(sc&&sc.order_id)oid=String(sc.order_id);else if(sc&&sc.id)oid=String(sc.id);else if(so&&so.id)oid=String(so.id);
    else{var p=new URLSearchParams(window.location.search);oid=p.get("order_id")||p.get("order")||p.get("id");}
    if(oid){r.setAttribute("data-order-id",oid);r.style.display="block";}
  }
  if(!oname&&window.Shopify&&window.Shopify.checkout&&window.Shopify.checkout.order_name)r.setAttribute("data-order-name",window.Shopify.checkout.order_name);
  if(!email&&window.Shopify&&window.Shopify.checkout&&window.Shopify.checkout.email)r.setAttribute("data-customer-email",window.Shopify.checkout.email);
  reposition(r);
  if(!oid){
    if(!r.getAttribute("data-customer-id"))return;
    fetch("/apps/smartcancel/customer-orders").then(function(x){return x.json();}).then(function(p){
      var list=(p&&p.orders)||[],best=list.find(function(o){return o.eligibleForCancel||o.eligibleForAddressEdit;})||list[0];
      if(!best)return;
      r.setAttribute("data-order-id",best.orderId);r.setAttribute("data-order-name",best.orderName);
      r.style.display="block";renderPortal(r,best);
    }).catch(function(){});return;
  }
  fetch("/apps/smartcancel/eligibility?order_id="+encodeURIComponent(oid))
  .then(function(x){return x.json();})
  .then(function(d){
    if(d.error){var b=r.querySelector(".smartcancel-badge");if(b){b.className="smartcancel-badge expired";b.textContent=d.error;}return;}
    renderPortal(r,d);
  }).catch(function(){
    var b=r.querySelector(".smartcancel-badge");if(b){b.className="smartcancel-badge expired";b.textContent="Eligibility check unavailable";}
  });
}
function init(){
  dedupeModals();
  var roots=Array.prototype.slice.call(document.querySelectorAll(".smartcancel-container"));
  if(!roots.length)return;
  var hasSec=roots.some(function(x){return x.getAttribute("data-block-type")==="section";});
  roots.forEach(function(r){
    if(hasSec&&r.getAttribute("data-block-type")==="embed"){r.style.display="none";return;}
    if(!activeRoot)activeRoot=r;
    if(r.classList.contains("smartcancel-design-preview"))return;
    loadRoot(r);
  });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
