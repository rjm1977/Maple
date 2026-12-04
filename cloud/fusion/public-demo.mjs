import {atlasQuality,atlasShortlist} from "../../src/atlas-quality.js";
import {shortlist} from "./site-knowledge.mjs";
const data={SA11:shortlist("SA11")};
export function publicDemoPage(){return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Maple Atlas | Regional knowledge</title><style>
*{box-sizing:border-box}body{margin:0;background:#edf3f1;color:#15383a;font:16px/1.5 system-ui,sans-serif}header{background:#142f38;color:#fff;padding:15px max(18px,calc((100vw - 780px)/2));display:flex;justify-content:space-between;align-items:center;gap:12px}header{flex-wrap:wrap}header small{display:block;color:#acd9cb;letter-spacing:.12em;font-size:11px}header strong{font-size:22px}main{max-width:820px;margin:auto;padding:16px}.panel,article{background:#fff;border:1px solid #d9e5e0;border-radius:15px;padding:18px;margin-bottom:12px}h1{font-size:clamp(26px,5vw,38px);letter-spacing:-.04em;line-height:1.13;margin:8px 0 12px}h2,h3{line-height:1.25;margin:8px 0}h2{font-size:23px}h3{font-size:20px}p{margin:7px 0;color:#4c6768}.small{font-size:13px}.eyebrow{font-size:11px;letter-spacing:.1em;font-weight:700;color:#377969}form{display:grid;gap:10px}label{font-weight:600}input{font:inherit;width:100%;border:1px solid #96b4ad;border-radius:9px;padding:12px}#pc{text-transform:uppercase;font-size:24px;font-weight:700}button,a.button{padding:11px 14px;border:0;border-radius:9px;background:#176b59;color:white;font:inherit;font-weight:650;text-decoration:none;cursor:pointer;min-height:44px}button.secondary,a.secondary{background:#e8f1ed;color:#1c6254}.actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.question{padding:10px 12px;background:#eff7f3;border-left:3px solid #29836c;border-radius:3px 8px 8px 3px;margin:12px 0}.tag{font-size:12px;font-weight:600;color:#37665d}footer{font-size:12px;color:#526e6a;padding:12px 0}[hidden]{display:none!important}button:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid #67c9af;outline-offset:2px}#status{min-height:24px;font-size:14px}.demo{background:#fff7e7;border-color:#e6cf9f}.error{color:#a52c24}
</style></head><body><header><div><small>MAPLE WORKSHOP</small><strong>Atlas</strong></div><div class="actions"><a class="button secondary" href="/account-preview">Company view</a><a class="button secondary" href="/workspace">Private workspace</a></div></header><main>
<section class="panel demo"><span class="eyebrow">REGIONAL KNOWLEDGE · NO SIGN-IN</span><p id="catalogueStatus" role="status">Loading regional catalogue status…</p><p class="small">Atlas prioritises independently listed industrial premises, holds weak or ambiguous records back, and never assumes buying intent. Public session decisions are temporary.</p></section>
<section class="panel"><span class="eyebrow">YOUR TERRITORY</span><h1>Where are you selling today?</h1><form id="searchForm"><label for="pc">Postcode or district</label><input id="pc" value="SA11" maxlength="10" autocomplete="off" required><button>Find my next prospects</button></form><p id="status" role="status" aria-live="polite">Enter a postcode or district within your territory.</p><div class="actions"><button id="saved" class="secondary">Saved</button><button id="skipped" class="secondary">Skipped</button><button id="tasks" class="secondary">My follow-ups</button><button id="back" class="secondary" hidden>Back to prospects</button></div></section>
<p id="scope" class="small"></p><section id="results" aria-live="polite"></section><div class="actions"><button id="more" hidden class="secondary">More prospects</button><button id="reset" class="secondary">Reset session</button></div><footer>Public knowledge files · No cloud writes or live AI calls · Private workspace remains protected</footer></main>
<script>
const DATA=Object.assign(Object.create(null),${JSON.stringify(data)});const curated=Object.values(DATA).flat().map(x=>({...x,evidenceType:"first-party"})),decisions=new Map(),converted=new Map(),completed=new Set();const loaded=new Set();let manifest=null,loading=false,sites=null;
const $=id=>document.getElementById(id);let district="SA11",requested="SA11",offset=0,view="search";
function node(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}
function btn(text,fn,secondary=false){const e=node("button",text,secondary?"secondary":"");e.onclick=fn;return e}
function status(text,bad=false){$("status").textContent=text;$("status").className=bad?"error":""}
const districtPattern=/^(SA|CF|NP|BS|HR|LD)[0-9]{1,2}[A-Z]?$/;
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,"0")).join("");
async function loadManifest(){
 try{
 const r=await fetch("/atlas-knowledge/manifest.json",{cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("Catalogue unavailable");
 const m=await r.json();
 if(m.format!=="maple-public-knowledge-v1"||!/^[a-f0-9]{64}$/.test(m.snapshot)||!/^\\d{4}-\\d{2}-\\d{2}$/.test(m.sourceDate)||!Number.isInteger(m.recordCount)||m.recordCount<1||m.recordCount>100000||!m.districts||typeof m.districts!=="object")throw Error("Catalogue not published");
 const entries=Object.entries(m.districts);
 if(entries.length<1||entries.length>300||entries.some(([d,v])=>!districtPattern.test(d)||!Number.isInteger(v?.count)||v.count<1||!Number.isInteger(v.bytes)||v.bytes<1||v.bytes>1048576||!/^[a-f0-9]{64}$/.test(v.sha256))||entries.reduce((a,[,v])=>a+v.count,0)!==m.recordCount||entries.reduce((a,[,v])=>a+v.bytes,0)>35000000)throw Error("Catalogue index invalid");
 manifest=m;$("catalogueStatus").textContent="Atlas screens regional businesses automatically. Only a small, evidence-ranked shortlist is shown.";
 }catch{$("catalogueStatus").textContent="Regional catalogue not available. Five researched SA11 businesses remain available."}
}
DATA.SA11=curated;const ready=loadManifest();
${atlasQuality.toString()}
${atlasShortlist.toString()}
const sitesReady=(async()=>{try{const r=await fetch("/atlas-sites.json",{cache:"no-store",signal:AbortSignal.timeout(7000)});if(!r.ok)return;const x=await r.json();if(x.format!=="maple-fsa-industrial-v1"||!x.districts||!Number.isInteger(x.count)||x.count>3000)return;sites=x}catch{}})();
function listedSites(d){
 const entries=sites?.districts?.[d];if(!Array.isArray(entries))return [];
 return entries.filter(x=>typeof x.name==="string"&&x.name.length<=180&&x.district===d&&typeof x.id==="string"&&/^fsa:[1-9]\\d{0,12}$/.test(x.id)&&x.url==="https://ratings.food.gov.uk/business/"+x.id.slice(4)&&typeof x.address==="string"&&x.address.length<=260&&typeof x.postcode==="string"&&x.postcode.startsWith(d+" ")&&x.evidenceType==="fsa-industrial"&&x.guidance&&typeof x.guidance.question==="string").map(x=>({...x,registered:false,phone:"",role:"Operations or warehouse manager",identityHold:false,evidenceType:"fsa-industrial",listedOnly:true}));
}


async function loadDistrict(d){
 await Promise.all([ready,sitesReady]);if(loaded.has(d))return;if(!manifest||!Object.hasOwn(manifest.districts,d)){if(listedSites(d).length)DATA[d]=[...curated.filter(x=>x.district===d),...listedSites(d)];return;}
 const meta=manifest.districts[d],r=await fetch("/atlas-knowledge/"+manifest.snapshot+"/"+d+".json",{cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("District file unavailable. Please retry.");
 const raw=await r.text();
 if(new TextEncoder().encode(raw).length!==meta.bytes||await hash(raw)!==meta.sha256)throw Error("District data integrity check failed.");
 const p=JSON.parse(raw);
 if(p.format!=="maple-public-district-v1"||p.snapshot!==manifest.snapshot||p.district!==d||!Array.isArray(p.records)||p.records.length!==meta.count)throw Error("District file invalid.");
 const seen=new Set(),siteNumbers=new Set(curated.filter(x=>x.district===d&&!x.identityHold&&x.legalUrl).map(x=>x.legalUrl.split("/").pop()));
 const rows=[];
 for(const x of p.records){
  if(!/^[A-Z0-9]{8}$/.test(x.companyNumber)||x.id!=="ch-"+x.companyNumber||x.district!==d||typeof x.name!=="string"||!x.name.trim()||x.name.length>180||seen.has(x.id)||!Array.isArray(x.sicCodes)||x.sicCodes.some(s=>typeof s!=="string"||!/^\\d{5}$/.test(s))||!Number.isFinite(x.priority)||!x.guidance||["reason","product","question"].some(k=>typeof x.guidance[k]!=="string")||x.sourceUrl!=="https://find-and-update.company-information.service.gov.uk/company/"+x.companyNumber)throw Error("Invalid public record");
  seen.add(x.id);
  if(siteNumbers.has(x.companyNumber))continue;
  rows.push({id:x.id,name:x.name,district:d,postcode:d,priority:x.priority,sicCodes:x.sicCodes,registered:true,activity:"Registered SIC: "+x.sicCodes.join(", "),signal:"Companies House snapshot "+manifest.sourceDate+". Confirm current trading premises and public contact details.",url:x.sourceUrl,guidance:x.guidance,identityHold:true});
 }
 DATA[d]=[...curated.filter(x=>x.district===d),...listedSites(d),...rows];loaded.add(d);
}
function render(){
 const root=$("results");root.replaceChildren();$("back").hidden=view==="search";$("more").hidden=true;
 $("scope").textContent="Public evidence · "+(manifest?"Companies House snapshot "+manifest.sourceDate+" · ":"")+"No confirmed buying intent · District search, not a distance-ranked route.";
 if(view==="tasks"){
  root.append(node("h2","My follow-ups"));
  if(!converted.size)root.append(node("p","No session follow-ups yet.","panel"));
  for(const p of converted.values()){const a=node("article");a.append(node("span",p.name,"tag"),node("h3","Verify trading site and arrange first conversation"),node("p",completed.has(p.id)?"Session follow-up completed.":"Session follow-up only. No call or visit booked."));a.append(btn(completed.has(p.id)?"Reopen":"Mark complete",()=>{completed.has(p.id)?completed.delete(p.id):completed.add(p.id);render();},true));root.append(a)}
  status(converted.size+" companies in your session list.");return;
 }
 const search=view==="search",selection=search?atlasShortlist(DATA[district]||[],requested,new Set([...decisions.keys(),...converted.keys()])):null;
 const shown=search?selection.shown:Object.values(DATA).flat().filter(p=>decisions.get(p.id)===view);
 root.append(node("h2",search?selection.mode==="site"?"Best prospects with site evidence":"Research shortlist · not ready to call":view==="saved"?"Saved prospects":"Skipped prospects"));
 if(search){root.append(node("p",selection.mode==="site"?"Atlas is showing the strongest site evidence only. Weaker registered names stay hidden.":"No independently listed industrial site found in this search. These are up to three strong sector leads, not verified trading businesses.","small"));}
 if(!shown.length)root.append(node("p",search?"No worthwhile candidates with the available evidence. Atlas will not fill the list with guesses.":"Nothing recorded in this list.","panel"));
 for(const p of shown){const a=node("article");a.append(node("span",p.postcode+" · "+(p.registered?"Research only · trading site unknown":p.listedOnly?"Industrial establishment listing · contact unknown":p.identityHold?"Identity review required":"Published contact evidence"),"tag"),node("h3",p.name),node("p",p.quality?.reason||p.activity),node("p",p.address||"Trading address not verified"),node("p",p.signal,"small"),node("p",p.role?"Suggested role: "+p.role:"Business contact not established","small"));if(p.guidance.product)a.append(node("p","Explore: "+p.guidance.product,"small"));const q=node("div","","question");q.append(node("span","FIRST CONVERSATION","eyebrow"),node("p",p.guidance.question));a.append(q,node("p","Commercial inference only · Buying intent unknown.","small"));const actions=node("div","","actions");if(p.phone){const call=node("a",p.phone,"button");call.href="tel:"+p.phone.replace(/\\s/g,"");actions.append(call)}const source=node("a",p.registered?"Companies House record":"Source / contact","button secondary");source.href=p.url;source.target="_blank";source.rel="noopener noreferrer";actions.append(source);if(p.address){const maps=node("a","Map this address","button secondary");maps.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(p.address);maps.target="_blank";maps.rel="noopener noreferrer";actions.append(maps)}else{const lookup=node("a","Find business website","button secondary");lookup.href="https://www.google.com/search?q="+encodeURIComponent(p.name+" "+p.district+" business contact");lookup.target="_blank";lookup.rel="noopener noreferrer";actions.append(lookup)}
 if(search){actions.append(btn("Save",()=>{decisions.set(p.id,"saved");render();status("Saved in this session.");}),btn("Skip",()=>{decisions.set(p.id,"skipped");render();status("Skipped in this session.");},true));}
 else{if(view==="saved"&&!p.identityHold&&!p.listedOnly)actions.append(btn(converted.has(p.id)?"View follow-up":"Add to my sales",()=>{converted.set(p.id,p);view="tasks";render();}));actions.append(btn("Restore to prospects",()=>{decisions.delete(p.id);render();},true))}
 a.append(actions);root.append(a)}
 $("more").hidden=true;status(search?shown.length+" selected · "+Math.max(0,(DATA[district]||[]).length-shown.length)+" other records withheld.": "Session research memory opened.");
}
$("searchForm").onsubmit=async e=>{e.preventDefault();if(loading)return;const raw=$("pc").value.trim().toUpperCase().replace(/\\s/g,"");const d=raw.match(/^([A-Z]{1,2}\\d{1,2}[A-Z]?)(?:\\d[A-Z]{2})?$/)?.[1];if(!d||!districtPattern.test(d)){status("Enter a postcode in the agreed regional territory.",true);return}loading=true;const b=$("searchForm").querySelector("button");b.disabled=true;status("Searching the regional knowledge bank…");try{await loadDistrict(d);if(!DATA[d]){status(manifest?"No registered industrial candidates in this district within the filtered territory.":"Regional catalogue unavailable. Only the SA11 evidence sample is available.",true);return}district=d;requested=raw;offset=0;view="search";render()}catch(e){status(e.message,true)}finally{loading=false;b.disabled=false}};
$("saved").onclick=()=>{view="saved";render()};$("skipped").onclick=()=>{view="skipped";render()};$("tasks").onclick=()=>{view="tasks";render()};$("back").onclick=()=>{view="search";offset=0;render()};$("more").onclick=()=>{offset+=5;render()};$("reset").onclick=()=>{decisions.clear();converted.clear();completed.clear();district="SA11";requested=district;$("pc").value=district;offset=0;view="search";render();status("Session reset.")};
</script></body></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"}})}
