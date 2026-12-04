import {validateGeo,geoSearch,geoSectors,geoStatuses,projectGeo,atlasGeoBounds} from "./atlas-geo.js";
import {createCatalogueStorage} from "./atlas-storage.js";
const $=id=>document.getElementById(id),store=createCatalogueStorage({database:"fsi-industrial-atlas-geo-v1",validate:validateGeo});
const colors={manufacturing:"#257b70",logistics:"#436da7",wholesale:"#a97620",waste:"#8e5f91"};
let data=null,rows=[],chosen=null,anchor=null,page=0,busy=true;
const message=s=>$("geo-message").textContent=s;
function element(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function svg(tag,attrs,text){const e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text)e.textContent=text;return e;}
function options(id,values){for(const [key,label] of Object.entries(values)){const e=element("option",label);e.value=key;$(id).append(e);}}
options("geo-sector",geoSectors);options("geo-status",geoStatuses);
function summary(){
 const panel=$("geo-summary");panel.replaceChildren();
 for(const [label,value] of [["Mapped research sites",data.count],["Manufacturing",data.records.filter(r=>r.sector==="manufacturing").length],["Possible legal matches",data.records.filter(r=>r.suggestedCompanyNumber).length],["Retrieved / legal snapshot",data.retrievedDate+" / "+data.companySnapshotDate]]){
  const tile=element("div",undefined,"metric");tile.append(element("b",typeof value==="number"?value.toLocaleString("en-GB"):value),element("small",label));panel.append(tile);
 }
}
function plot(){
 const map=$("geo-plot");map.replaceChildren();
 const [west,south,east,north]=atlasGeoBounds;
 for(let j=0;j<=4;j++){
  const x=west+(east-west)*j/4,p=projectGeo({longitude:x,latitude:south}),q=projectGeo({longitude:x,latitude:north});map.append(svg("line",{x1:p.x,x2:q.x,y1:p.y,y2:q.y,stroke:"#b9cbd0","stroke-dasharray":"3 5"}));
 }
 for(let j=0;j<=4;j++){
  const y=south+(north-south)*j/4,p=projectGeo({longitude:west,latitude:y}),q=projectGeo({longitude:east,latitude:y});map.append(svg("line",{x1:p.x,x2:q.x,y1:p.y,y2:q.y,stroke:"#b9cbd0","stroke-dasharray":"3 5"}));
 }
 map.append(svg("text",{x:20,y:20,fill:"#406271","font-size":11},"North ↑"),svg("text",{x:20,y:416,fill:"#406271","font-size":11},"Regional bounds · no street basemap"));
 const visible=rows.slice(0,1500);if(chosen&&!visible.some(r=>r.id===chosen)&&rows.some(r=>r.id===chosen))visible.push(rows.find(r=>r.id===chosen));
 for(const r of visible){
  const p=projectGeo(r),on=chosen===r.id||anchor===r.id;
  const dot=svg("circle",{cx:p.x,cy:p.y,r:on?8:4.5,fill:colors[r.sector],stroke:on?"#153648":"#fff","stroke-width":on?3:1,class:"site-point","data-geo-point":r.id,tabindex:0,role:"button","aria-label":"Inspect "+r.name});dot.append(svg("title",{},r.name));dot.addEventListener("click",()=>select(r.id));dot.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select(r.id);}});map.append(dot);
 }
 $("geo-plotted").textContent=visible.length+" of "+rows.length+" matching sites plotted";
}
function detail(){
 const host=$("geo-detail"),r=data.records.find(x=>x.id===chosen);host.replaceChildren();
 if(!r){host.append(element("p","Select a location to inspect its evidence."));return;}
 host.append(element("h3",r.name),element("p",geoSectors[r.sector]+" · "+geoStatuses[r.researchStatus]),element("p","Source existence confidence: "+Math.round(r.sourceConfidence*100)+"% · Source operating status: "+r.operatingStatus),element("p","Mapped coordinates "+r.latitude.toFixed(5)+", "+r.longitude.toFixed(5)+" · legal identity and trading premises unverified."),element("p","Confirm the current occupier, operating address and materials handling requirements before any visit."));
 const actions=element("div",undefined,"actions"),near=element("button","Find research sites nearby");near.type="button";near.id="geo-near";near.addEventListener("click",()=>{anchor=r.id;$("geo-radius").value="3";page=0;renderResults();});actions.append(near);
 const clear=element("button","Clear distance focus");clear.type="button";clear.hidden=!anchor;clear.addEventListener("click",()=>{anchor=null;$("geo-radius").value="0";page=0;renderResults();});actions.append(clear);
 if(r.suggestedCompanyNumber){const link=element("a","Review possible Companies House identity ↗");link.href="https://find-and-update.company-information.service.gov.uk/company/"+r.suggestedCompanyNumber;link.target="_blank";link.rel="noopener noreferrer";actions.append(link);}
 host.append(actions);
}
function list(){
 const host=$("geo-list");host.replaceChildren();const pages=Math.max(1,Math.ceil(rows.length/12));page=Math.max(0,Math.min(pages-1,page));
 for(const r of rows.slice(page*12,page*12+12)){
  const b=element("button",undefined,"result"+(chosen===r.id?" active":""));b.type="button";b.dataset.geoResult=r.id;const left=element("span"),name=element("b",r.name),meta=element("small"),dot=element("span",undefined,"dot");dot.style.background=colors[r.sector];meta.append(dot,document.createTextNode(geoSectors[r.sector]+" · "+geoStatuses[r.researchStatus]));left.append(name,meta);b.append(left,element("span",r.distance===null?"Inspect ↗":r.distance.toFixed(1)+" km","dist"));b.addEventListener("click",()=>select(r.id));host.append(b);
 }
 if(!rows.length)host.append(element("p","No matching mapped sites. This is not proof that no relevant businesses exist."));
 $("geo-count").textContent=rows.length.toLocaleString("en-GB")+" matches";
 $("geo-page").textContent=(page+1)+" / "+pages;$("geo-prev").disabled=page===0;$("geo-next").disabled=page+1===pages;
}
function select(id){if(!data.records.some(r=>r.id===id))return;chosen=id;const idx=rows.findIndex(r=>r.id===id);if(idx>=0)page=Math.floor(idx/12);plot();list();detail();}
function renderResults(){rows=geoSearch(data,{sector:$("geo-sector").value,status:$("geo-status").value,query:$("geo-query").value,anchor,radius:Number($("geo-radius").value)});if(chosen&&!rows.some(r=>r.id===chosen)&&chosen!==anchor)chosen=null;plot();list();detail();}
function render(){const has=!!data;$("geo-workspace").hidden=!has;$("geo-clear").hidden=!has;$("geo-import-box").open=!has||busy;if(has){summary();renderResults();}}
function resetFilters(){chosen=null;anchor=null;page=0;$("geo-sector").value="all";$("geo-status").value="all";$("geo-query").value="";$("geo-radius").value="0";}
$("geo-search").addEventListener("click",()=>{page=0;renderResults();});
$("geo-prev").addEventListener("click",()=>{page--;list();});$("geo-next").addEventListener("click",()=>{page++;list();});
$("geo-query").addEventListener("keydown",e=>{if(e.key==="Enter"){page=0;renderResults();}});
$("geo-file").addEventListener("change",async()=>{const file=$("geo-file").files?.[0];if(!file||busy)return;busy=true;$("geo-file").disabled=true;
 try{if(file.size>15_000_000)throw Error("Map export exceeds 15 MB");const next=validateGeo(JSON.parse(await file.text()));if(data&&(next.retrievedDate<data.retrievedDate||next.companySnapshotDate<data.companySnapshotDate))throw Error("Older snapshot refused; remove saved catalogue first if reverting");data=await store.save(next);resetFilters();message("Research map saved on this device.");}
 catch(e){message("Map catalogue not replaced: "+(e?.message||"Storage failed"));}
 finally{busy=false;$("geo-file").disabled=false;$("geo-file").value="";render();if($("geo-message").textContent.includes("not replaced"))$("geo-import-box").open=true;}
});
$("geo-clear").addEventListener("click",async()=>{if(busy||!confirm("Remove saved map research from this browser? CRM data is unchanged."))return;busy=true;try{await store.clear();data=null;resetFilters();message("Saved map research removed.");}catch(e){message("Map catalogue not removed: "+e.message);}finally{busy=false;render();$("geo-import-box").open=true;}});
(async()=>{try{data=await store.load();message(data?"Saved map research restored.":"Load a regional research file.");}catch(e){message("Saved map unavailable: "+e.message);}finally{busy=false;render();}})();
