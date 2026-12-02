(function(){
 function addTools(){
  document.title=document.title.replace(/v0.14.4/g,"v0.14.4");
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  let node;while((node=walker.nextNode()))node.nodeValue=node.nodeValue.replace(/v0.14.4/g,"v0.14.4");
  if(document.getElementById("fsi-tools"))return;
  const box=document.createElement("div");box.id="fsi-tools";
  box.style.cssText="position:fixed;right:18px;bottom:18px;z-index:2147483000;display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;max-width:calc(100vw - 30px)";
  for(const item of [{href:"/road.html",label:"⌖ Road Mode",color:"#0f8e88"},{href:"/copilot.html",label:"✦ AI Sales Copilot",color:"#5b57bd"},{href:"/email.html",label:"✉ Email drafts",color:"#176f8a"}]){
   const a=document.createElement("a");a.href=item.href;a.target="_blank";a.rel="noopener";a.textContent=item.label;
   a.style.cssText="display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 15px;border-radius:13px;background:"+item.color+";color:#fff;font:700 13px Inter,system-ui,sans-serif;text-decoration:none;box-shadow:0 7px 20px rgba(17,45,74,.2)";
   box.appendChild(a);
  }
  document.body.appendChild(box);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",addTools,{once:true});else addTools();
 const crm=document.createElement("script");crm.type="module";crm.src="/crm.js";crm.onerror=()=>console.error("FSI CRM failed to load");document.head.appendChild(crm);
})();