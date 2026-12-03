import {evidenceFor,trackedTask} from "./radar-intelligence.js";
import {mountAccountMap,removeAccountMap} from "./account-map.js";
import {coverageModel,coverageLocations,coverageStatuses,coverageArms} from "./service-coverage.js";
import {mainKey,draftKey,ids,exampleDate,todayKey,makeExample,snapshot,linkedTask,proofQuotes,applyQuoteOutcome,proofEnquiries,applyEnquiry,saveExample,make360Example,applySalesConversation} from "./sales-proof-state.js";
const $=s=>document.querySelector(s);
const escape=s=>String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
const dt=d=>d?new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(d+"T12:00:00Z")):"No date";
const money=x=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(x);
const date=todayKey();
const headings={"new-enquiries":"New enquiries","prospect-calls":"Prospects to call","live-quotes":"Live quotes","quotes-to-chase":"Quotes to chase","due-today":"Promises due today"};
const groups=[
 ["FIND","#find","01",[["New enquiries","new-enquiries"],["Prospects to call","prospect-calls"],["Dormant customers"],["Tenders & referrals"],["Confirmed cross-sell"]]],
 ["MOVE","#move","02",[["Surveys & demos"],["Ready to quote"],["Live quotes","live-quotes"],["Quotes to chase","quotes-to-chase"],["Decisions due"]]],
 ["DELIVER & RETAIN","#deliver","03",[["Orders in preparation"],["Delivery & handover"],["Hire renewals"],["Service & LOLER"],["Training reviews"]]],
 ["KEEP PROMISES","#promises","04",[["Promises due today","due-today"],["Overdue commitments"],["Replies to handle"],["Deals without a next step"],["Missing facts"]]]
];
const endpoint="/api/radar-ai360",conversationKey="fsi-360-conversation-v3:", local=new URLSearchParams(location.search).get("local")==="1",enquiryDraftKey=mainKey+":enquiry-v2";
let source="",state=local?makeExample(date):make360Example(date),available=true,error="",flash="",focusQuote=false,version=null,warning="",busy=false;
let listPrefs={};
try{
 listPrefs=JSON.parse(sessionStorage.getItem(mainKey+":lists")||"{}");
 if(local){const existing=sessionStorage.getItem(mainKey);if(existing)state=JSON.parse(existing);else sessionStorage.setItem(mainKey,JSON.stringify(state));}
}catch{if(local){available=false;warning="This browser blocks storage. You can look around, but changes won’t save.";}}
if(!local){
 try{
  const res=await fetch(endpoint,{cache:"no-store"}),payload=await res.json();
  if(!res.ok||payload.state?.companies?.[0]?.id!==ids.company)throw Error(payload.error||"Shared saves aren’t available right now.");
  state=payload.state;version=payload.version;source=payload.storage;
 }catch(e){available=false;warning=e.message||"Shared saves aren’t available right now.";}
}
$("#proof-storage").textContent=local?"This tab only · reload keeps this example":available?(source==="postgres"?"Shared Postgres · fictional records only":"Shared private cloud storage · fictional records only"):"Shared save unavailable";
$("#reset-proof").hidden=!local;
$("#proof-refresh").hidden=local;$("#proof-refresh").addEventListener("click",()=>{if(!busy)location.reload();});
async function persist(kind,draft){
 const apply=kind==="enquiry"?applyEnquiry:(s,d,t)=>applyQuoteOutcome(s,ids.quote,d,t);
 if(local){state=saveExample(sessionStorage,state,apply(state,draft,date));return;}
 const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,draft,version})});
 const payload=await res.json().catch(()=>({}));
 if(!res.ok||payload.state?.companies?.[0]?.id!==ids.company)throw Error(payload.error||"The save wasn’t confirmed. Your draft is still here.");
 state=payload.state;version=payload.version;source=payload.storage;
}
const prospects=()=>state.tasks.filter(t=>t.siteId===ids.neath&&t.status==="open"&&t.opportunityId==="proof-care-prospect");
const q=()=>snapshot(state,ids.quote);
const customer=()=>state.companies.find(x=>x.id===ids.company);
const namedSite=id=>state.sites.find(s=>s.id===id&&s.companyId===ids.company);
const buyer=()=>state.contacts.find(x=>x.id===ids.buyer);
const lastOutcome=()=>state.activities.find(a=>a.quoteId===ids.quote);
const mode=()=>{
 const [view,lane,site,arm,record]=location.hash.slice(1).split("/");
 const validLane=Object.hasOwn(headings,lane)?lane:"live-quotes";
 return {view:["list","company","arm","quote","outcome","sites","enquiry","enquiry-detail","conversation","evidence","site-deals"].includes(view)?view:"radar",lane:validLane,
  site:site==="all"?"all":namedSite(site)?.id||ids.swansea,arm:coverageArms.some(a=>a.id===arm)?arm:"hire",record:proofEnquiries(state).find(x=>x.id===record)};
};
const h=(view,lane,site,arm,record)=>"#"+[view,lane,site,arm,record].filter(Boolean).join("/");
const action=(label,url,kind="button")=>'<a class="'+kind+'" href="'+url+'">'+escape(label)+'</a>';
const announce=msg=>{$("#proof-notice").textContent=msg;};
function title(k,title,sub="",actionHtml=""){return '<header class="view-head"><div><div class="eyebrow">'+escape(k)+'</div><h1 id="view-title" tabindex="-1">'+escape(title)+'</h1>'+(sub?'<p>'+escape(sub)+'</p>':'')+'</div>'+actionHtml+'</header>';}
function routeCrumbs(m){
 const a=[["Radar","#radar"]];
 if(m.view!=="radar"&&m.view!=="enquiry")a.push([headings[m.lane],h("list",m.lane)]);
 if(m.view==="enquiry")a.push(["New enquiry",h("enquiry","new-enquiries")]);
 if(["company","arm","quote","outcome","sites","enquiry-detail","conversation","evidence","site-deals"].includes(m.view))a.push([customer().name,h("company",m.lane,m.site)]);
 if(["conversation","evidence","site-deals"].includes(m.view))a.push([m.view==="conversation"?"Log conversation":m.view==="site-deals"?"Enquiries & quotes":"People & history",h(m.view,m.lane,m.site)]);
 if(m.view==="sites")a.push(["Sites & directions",h("sites",m.lane,m.site)]);
 if(m.view==="enquiry-detail")a.push([m.record?.title||"Enquiry",h("enquiry-detail",m.lane,m.site,m.arm,m.record?.id)]);
 if(m.view==="arm")a.push([coverageArms.find(x=>x.id===m.arm).title,h("arm",m.lane,m.site,m.arm)]);
 if(m.view==="quote"||m.view==="outcome")a.push(["Hire quote",h("quote",m.lane,ids.swansea)]);
 if(m.view==="outcome")a.push(["Record outcome",h("outcome",m.lane,ids.swansea)]);
 $("#trail").innerHTML='<ol>'+a.map(([label,url],i)=>'<li>'+(i===a.length-1?'<span aria-current="page">'+escape(label)+'</span>':action(label,url,"crumb"))+'</li>').join("")+'</ol>';
}
function radar(){
 const main=proofQuotes(state),chases=proofQuotes(state,"quotes-to-chase"),next=q()&&linkedTask(state,q());
 const radarSlots=groups.map(([group,unused,num,items],i)=>'<section class="radar-bank bank-'+i+'"><header><span>'+num+'</span><h2>'+group+'</h2></header>'+items.map(([name,slug])=>{
  const c=slug==="prospect-calls"?(local?null:prospects().filter(t=>t.dueDate<=date).length):slug==="new-enquiries"?proofEnquiries(state).length:slug?proofQuotes(state,slug).length:null;
  return c!==null?'<a class="arm-row '+(c?"lit":"")+'" href="'+h("list",slug)+'"><i aria-hidden="true"></i><span>'+name+'</span><b aria-label="'+c+' records">'+c+'</b></a>':'<div class="arm-row dormant"><i aria-hidden="true"></i><span>'+name+'</span><span class="visually-hidden">Not included in this proof</span><b aria-hidden="true">—</b></div>';
 }).join("")+'</section>').join("");
 return title("01 / SALES RADAR","What’s in play?","Choose an arm. Then deal with one thing at a time.",action("＋ New enquiry",h("enquiry","new-enquiries"),"button primary"))
 +'<div class="radar-machine"><svg class="radar-wires" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true"><path d="M500 250L210 132M500 250L790 132M500 250L210 375M500 250L790 375"/></svg>'+radarSlots+'<div class="radar-core"><div class="radar-disc"><div><strong>'+main.length+'</strong><small>LIVE QUOTE</small></div></div><p>'+(chases.length?"One promise needs attention":next?"Next action recorded":"Nothing due in this example")+'</p>'+(
 chases.length?action("Prepare quote chase",h("quote","quotes-to-chase",ids.swansea),"button primary"):action("Open live quotes",h("list","live-quotes"),"button primary"))+'</div></div>'
 +'<p class="caption"><span class="key-dot"></span> Working in this proof <span class="muted-mark">—</span> Not wired yet. Counts overlap; the same quote is not a second job.</p>';
}
function filterRows(m){
 const search=(listPrefs[m.lane]?.search||"").trim().toLowerCase();
 if(m.lane==="prospect-calls"){
  const rows=prospects().filter(t=>t.dueDate<=date&&[t.title,namedSite(t.siteId).name,customer().name].join(" ").toLowerCase().includes(search));
  $("#quote-rows").innerHTML=rows.map(t=>'<li><a class="list-row" href="'+h("company",m.lane,t.siteId)+'"><span class="list-main"><b>'+escape(t.title)+'</b><small>'+escape(namedSite(t.siteId).name)+'</small></span><span>'+escape(dt(t.dueDate))+'</span><span>Open Company 360</span></a></li>').join("")||'<li class="empty">No prospect calls due now. A deferred call still lives in Company 360.</li>';
  $("#list-count").textContent=rows.length+" due";return;
 }
 if(m.lane==="new-enquiries"){
  const enquiries=proofEnquiries(state).filter(r=>[r.title,namedSite(r.siteId)?.name,customer().name].join(" ").toLowerCase().includes(search));
  $("#quote-rows").innerHTML=enquiries.length?enquiries.map(r=>'<li><a class="list-row" href="'+h("enquiry-detail",m.lane,r.siteId,"hire",r.id)+'"><span class="list-main"><b>'+escape(r.title)+'</b><small>'+escape(namedSite(r.siteId)?.name)+'</small></span><span>Prospecting</span><span class="list-open">Open enquiry</span></a></li>').join(""):'<li class="empty">No enquiries match this list. Use New enquiry to add a fictional request.</li>';
  $("#list-count").textContent=enquiries.length+" matching "+(enquiries.length===1?"enquiry":"enquiries");return;
 }
 const records=proofQuotes(state,m.lane,date).filter(row=>[customer().name,namedSite(row.siteId).name,row.title,row.id].some(v=>String(v).toLowerCase().includes(search)));
 const empty= m.lane==="live-quotes"?"No matching quote in this example.":"Nothing matches this list. The quote can still be open in Live quotes.";
 $("#quote-rows").innerHTML=records.length?records.map(row=>{
  const next=linkedTask(state,row);
  return '<li><a class="list-row" id="return-quote" href="'+h("company",m.lane,row.siteId)+'"><span class="list-main"><b>'+escape(customer().name)+'</b><small>'+escape(namedSite(row.siteId).name)+' · Hire</small></span><span class="list-ref"><small>QUOTE '+escape(row.id)+'</small><b>'+money(row.amount)+' / week</b></span><span class="list-action"><small>NEXT ACTION</small><b>'+escape(next?.title||"None recorded")+'</b><small>'+escape(dt(next?.dueDate))+'</small></span><span class="list-open">Open account <b aria-hidden="true">›</b></span></a></li>';
 }).join(""):'<li class="empty">'+escape(empty)+'</li>';
 $("#list-count").textContent=records.length===1?"1 matching quote":records.length+" matching quotes";
}
function list(m){
 if(m.lane==="prospect-calls")return title("02 / FIND","Prospects to call","Follow-ups for requirements that are not yet a quote.",action("Open Neath 360",h("company",m.lane,ids.neath),"button ghost"))+'<section class="panel worklist"><div class="worklist-tools"><label for="filter-quotes">Find a follow-up</label><input id="filter-quotes" type="search" value="'+escape(listPrefs[m.lane]?.search||"")+'"><span id="list-count" role="status"></span></div><ul id="quote-rows"></ul></section>';

 if(m.lane==="new-enquiries")return title("02 / WORKLIST","New enquiries","Requests logged against the fictional account.",action("＋ New enquiry",h("enquiry",m.lane),"button primary"))+'<section class="panel worklist"><div class="worklist-tools"><label for="filter-quotes">Find an enquiry</label><input id="filter-quotes" type="search" value="'+escape(listPrefs[m.lane]?.search||"")+'" placeholder="Try Swansea"><span id="list-count" role="status"></span></div><ul id="quote-rows"></ul></section>';
 const note=m.lane==="live-quotes"?"Only recorded issued quotes on open deals. This proof uses a fictional issued quote.":m.lane==="quotes-to-chase"?"Issued quotes with a follow-up due today or overdue.":"Recorded commitments due today for this quote.";
 return title("02 / WORKLIST",headings[m.lane],note)
 +'<section class="panel worklist"><div class="worklist-tools"><label for="filter-quotes">Find a company or quote</label><input id="filter-quotes" type="search" value="'+escape(listPrefs[m.lane]?.search||"")+'" placeholder="Try Cwm or Swansea"><span id="list-count" role="status"></span></div><ul id="quote-rows"></ul></section>';
}
function company(m){
 const model=coverageModel(state,customer(),m.site==="all"?"":m.site,date);
 const selected=model.site?.name||"All sites";
 const armHtml=model.rows.map(a=>'<a class="service-arm service-'+a.pos+' '+(a.id==="hire"&&model.scope!==ids.neath?"service-hot":"")+'" href="'+h("arm",m.lane,m.site,a.id)+'"><b>'+a.title+'</b><span>'+escape(coverageStatuses[a.status])+'</span>'+(a.quotes?'<small>'+a.quotes+' quote out</small>':'')+'</a>').join("");
 const row=proofQuotes(state).find(q=>m.site==="all"||q.siteId===m.site), next=row&&linkedTask(state,row);
 const pills=[{id:"all",name:"All sites"},...model.sites].map(s=>'<a class="pill" '+(s.id===m.site?'aria-current="true"':'')+' href="'+h("company",m.lane,s.id)+'">'+escape(s.name)+'</a>').join("");
 return title("03 / COMPANY 360",customer().name,selected+" · "+model.equipment.length+" recorded "+(model.equipment.length===1?"truck":"trucks"),action("Back to "+headings[m.lane],h("list",m.lane),"button ghost"))
 +'<nav class="pills" aria-label="Choose a site">'+pills+action("Sites & directions",h("sites",m.lane,m.site),"pill")+'</nav>'
 + (!local?brainStrip(m):'')
 + (row?'<article class="next-strip"><div><div class="eyebrow">IN PLAY · HIRE</div><h2>'+escape(row.title)+'</h2><p>'+escape(next?next.title+" · "+dt(next.dueDate):"No next action recorded")+'</p></div>'+action("Open V"+row.version+" quote",h("quote",m.lane,ids.swansea),"button primary")+'</article>':'')
 +'<div class="seven"><svg viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true"><path d="M150 150L50 50M150 150L150 50M150 150L250 50M150 150L250 150M150 150L250 250M150 150L150 250M150 150L50 250"/></svg><div class="service-centre"><span>SELECTED LOCATION</span><b>'+escape(selected)+'</b><small>'+escape(model.main?.name||"")+'</small></div>'+armHtml+'</div>';
}
function arm(m){
 const model=coverageModel(state,customer(),m.site==="all"?"":m.site,date),a=model.rows.find(x=>x.id===m.arm);
 const row=a.id==="hire"&&proofQuotes(state).find(x=>m.site==="all"||x.siteId===m.site);
 const ct=state.contacts.find(x=>x.id===a.manual?.contactId);
 const relevant=a.siteRows.filter(x=>x.status!=="unknown");
 return title("04 / SERVICE COVERAGE",a.title,(model.site?.name||"All sites")+" · "+customer().name,action("Back to company",h("company",m.lane,m.site),"button ghost"))
 +'<section class="panel sheet"><div class="eyebrow">'+escape(coverageStatuses[a.status])+'</div><h2>What we know</h2><p>'+escape(a.source||"No evidence recorded for this site. That does not mean the customer needs it.")+'</p>'
 +(ct?'<dl><div><dt>Service contact</dt><dd>'+escape(ct.name+' · '+ct.jobTitle)+'</dd></div><div><dt>Incumbent</dt><dd>'+escape(a.manual.supplier||"Not recorded")+'</dd></div><div><dt>Agreement ends</dt><dd>'+escape(dt(a.manual.reviewDate))+'</dd></div></dl>':'')+
 (relevant.length?'<ul class="site-evidence">'+relevant.map(s=>'<li>'+action(s.label,h("arm",m.lane,s.siteId,m.arm),"crumb")+' · '+escape(coverageStatuses[s.status])+'</li>').join("")+'</ul>':'')
 +(row?'<div class="quote-inline"><div><small>FICTIONAL ISSUED QUOTE · V'+row.version+'</small><b>'+escape(row.title)+' · '+money(row.amount)+'/week</b></div>'+action("Open quote",h("quote",m.lane,ids.swansea),"button primary")+'</div>':'')+'</section>';
}
function quote(m){
 const row=q(),next=linkedTask(state,row),last=lastOutcome();
 const evidence=state.activities.find(a=>a.id==="proof-renewal");
 return title("04 / SAVED QUOTATION",row.title,customer().name+" · "+namedSite(row.siteId).name,action("Back to company",h("company",m.lane,ids.swansea),"button ghost"))
 +'<article class="panel sheet"><div class="quote-top"><div><div class="eyebrow">FICTIONAL ISSUED COPY · V'+row.version+'</div><h2>'+escape(row.id)+'</h2><p>Recorded as issued on '+escape(dt(row.issuedAt))+'. No email was sent by the proof.</p></div><div class="quote-price"><strong>'+money(row.amount)+'</strong><span>per week · '+escape(row.tax)+'</span></div></div>'
 +'<section class="call-brief"><div><div class="eyebrow">BEFORE YOU CALL</div><h3>'+escape(buyer().name+" · "+buyer().jobTitle)+'</h3><p><b>'+escape(buyer().phone||"")+'</b> · Fictional number, not dialled</p><p>'+escape(last?.notes||evidence?.notes||"No earlier note recorded.")+'</p></div></section>'
 +'<dl><div><dt>Recipient</dt><dd>'+escape(buyer().name+" · "+buyer().jobTitle)+'</dd></div><div><dt>Term</dt><dd>'+escape(row.term)+'</dd></div><div><dt>What’s included</dt><dd>'+escape(row.scope)+'</dd></div><div><dt>Terms</dt><dd>'+escape(row.terms)+'</dd></div></dl>'
 +'<section class="quote-next"><div><div class="eyebrow">NEXT ACTION</div><h3>'+escape(next?.title||"No action recorded")+'</h3><p>'+escape(dt(next?.dueDate))+'</p></div>'+action("Record outcome",h("outcome",m.lane,ids.swansea),"button primary")+'</section>'
 +(last?'<section class="last-note"><h3>Last outcome</h3><p>'+escape(last.notes)+'</p></section>':'')+'</article>';
}
function readDraft(){
 let draft=null;try{draft=JSON.parse(sessionStorage.getItem(draftKey)||"null");}catch{}
 return draft?.quoteId===ids.quote&&!state.activities.some(x=>x.id===draft.id)?draft:null;
}
function outcome(m){
 const row=q(),next=linkedTask(state,row),draft=readDraft();
 return title("05 / CALL OUTCOME","Record what happened",customer().name+" · "+namedSite(row.siteId).name+" · "+row.id,action("Back to quote",h("quote",m.lane,ids.swansea),"button ghost"))
 +'<form id="outcome-form" class="panel sheet" data-id="'+escape(draft?.id||globalThis.crypto?.randomUUID?.()||("proof-"+Date.now().toString(36)+"-outcome"))+'"><p class="form-note">'+(draft?"Unsaved draft restored. ":"")+(next?"Saving will complete “"+escape(next.title)+"” and create the new action below.":"Saving will record the note and create one linked follow-up.")+'</p>'
 +'<label for="outcome-result">Call result</label><select id="outcome-result">'+[["","Choose if known"],["connected","Spoke to Beth"],["no-answer","No answer"],["voicemail","Left a message"],["callback","Callback requested"]].map(([v,n])=>'<option value="'+v+'" '+((draft?.result||"")===v?'selected':'')+'>'+n+'</option>').join("")+'</select>'
 +'<label for="outcome-note">What did Beth say?</label><textarea id="outcome-note" maxlength="1000" rows="4" required placeholder="e.g. The warehouse needs a revised offer by Friday.">'+escape(draft?.note||"")+'</textarea>'
 +'<label for="outcome-action">Next agreed action</label><input id="outcome-action" maxlength="140" value="'+escape(draft?.action||"")+'" placeholder="e.g. Prepare revised hire offer" required>'
 +'<label for="outcome-date">Due date</label><input id="outcome-date" type="date" min="'+date+'" value="'+escape(draft?.date||exampleDate(date,1))+'" required>'
 +'<p id="outcome-error" class="error" role="alert">'+escape(error||(!available?"This browser tab cannot store changes. Nothing has been saved.":""))+'</p><div class="form-actions"><button class="button primary" type="submit" '+(!available?'disabled':'')+'>Save & back to '+escape(headings[m.lane])+'</button></div></form>';
}
function getForm(){
 return {id:$("#outcome-form").dataset.id,quoteId:ids.quote,result:$("#outcome-result").value,note:$("#outcome-note").value,action:$("#outcome-action").value,date:$("#outcome-date").value};
}
function locationPage(m){
 const locs=coverageLocations(state,customer()),fleet=state.equipment.filter(e=>m.site==="all"||e.siteId===m.site),pins=locs.filter(x=>Number.isFinite(Number(x.record.lat))&&Number.isFinite(Number(x.record.lng))&&x.record.lat!==undefined&&x.record.lng!==undefined);
 const base=(view,sid)=>h(view,m.lane,sid);
 const plot='<div class="coverage-plot" aria-label="Illustrative site positions">'+pins.map((l,i)=>'<a class="proof-pin proof-pin-'+i+'" href="'+base("company",l.id)+'" aria-label="Open '+escape(l.label)+'">'+l.number+'</a>').join("")+'<span>Fictional map pins · not for navigation</span></div>';
 return title("04 / DEPOTS","Sites & directions",customer().name+" · Example locations · not for navigation",action("Back to company",base("company",m.site),"button ghost"))
 +'<section class="panel sheet"><div id="proof-account-map">'+plot+'<div class="coverage-map-live" aria-hidden="true" hidden inert></div></div><ul class="proof-site-list">'+locs.filter(l=>l.id).map(l=>'<li>'+action(l.number+" · "+l.label,base("company",l.id),"crumb")+'<span>'+l.count+' recorded trucks</span></li>').join("")+'</ul><h2>Recorded fleet</h2><ul class="site-evidence">'+fleet.map(e=>'<li>'+escape(e.model)+' · '+escape(namedSite(e.siteId)?.name)+'</li>').join('')+'</ul></section>';
}
function readEnquiryDraft(){try{const d=JSON.parse(sessionStorage.getItem(enquiryDraftKey)||"null");return d&&!state.activities.some(x=>x.id===d.id)?d:null;}catch{return null;}}
function enquiry(){
 const d=readEnquiryDraft();
 return title("02 / INTAKE","New enquiry",customer().name+" · fictional account",action("Back to Radar","#radar","button ghost"))
 +'<form id="enquiry-form" class="panel sheet" data-id="'+escape(d?.id||globalThis.crypto?.randomUUID?.()||("proof-"+Date.now().toString(36)+"-enquiry"))+'"><p class="form-note">Enter the request once. Saving creates one enquiry, one history entry and one next action. No email is sent.</p>'
 +'<label for="enquiry-title">What are they asking for?</label><input id="enquiry-title" value="'+escape(d?.title||"")+'" maxlength="140" required placeholder="e.g. A second forklift for their peak season">'
 +'<label for="enquiry-site">Depot</label><select id="enquiry-site">'+state.sites.map(x=>'<option value="'+x.id+'" '+((d?.siteId||ids.swansea)===x.id?'selected':'')+'>'+escape(x.name)+'</option>').join("")+'</select>'
 +'<label for="enquiry-note">What did the customer say?</label><textarea id="enquiry-note" rows="4" maxlength="1000" required>'+escape(d?.note||"")+'</textarea>'
 +'<label for="enquiry-date">Follow-up due</label><input id="enquiry-date" type="date" min="'+date+'" value="'+escape(d?.date||exampleDate(date,1))+'" required>'
 +'<p id="outcome-error" class="error" role="alert">'+escape(error)+'</p><div class="form-actions"><button type="submit" class="button primary" '+(!available?"disabled":"")+'>Save enquiry</button></div></form>';
}
function enquiryDetails(m){
 if(!m.record)return list({...m,lane:"new-enquiries"});
 const d=m.record,t=state.tasks.find(t=>t.opportunityId===d.id&&t.status==="open");
 return title("04 / ENQUIRY",d.title,customer().name+" · "+namedSite(d.siteId)?.name,action("Back to New enquiries",h("list","new-enquiries"),"button ghost"))
 +'<section class="panel sheet"><div class="eyebrow">PROSPECTING · FICTIONAL</div><h2>Customer request</h2><p>'+escape(d.notes)+'</p><h3>Next action</h3><p>'+escape(t?t.title+" · "+dt(t.dueDate):"Not recorded")+'</p>'+action("Open Company 360",h("company",m.lane,d.siteId),"button primary")+'</section>';
}
function getEnquiry(){return {id:$("#enquiry-form").dataset.id,title:$("#enquiry-title").value,siteId:$("#enquiry-site").value,note:$("#enquiry-note").value,date:$("#enquiry-date").value};}
function brainStrip(m){
 if(m.site==="all")return '<section class="next-strip"><div><div class="eyebrow">NEXT MOVE</div><h2>Choose a depot for its call brief</h2><p>Hunting and live quotes stay separate by location.</p></div></section>';
 const t=trackedTask(state,m.site);
 return '<section class="next-strip ai-strip"><div><div class="eyebrow">NEXT MOVE · SITE BRIEF</div><h2>'+escape(t?.title||"No next move recorded")+'</h2><p>'+escape(t?"Due "+dt(t.dueDate)+" · from the saved follow-up":"Check this site’s recorded history.")+'</p><div id="ai-slot" aria-live="polite"></div><div class="ai-links">'+action("People & history",h("evidence",m.lane,m.site),"crumb")+action("Sites & fleet",h("sites",m.lane,m.site),"crumb")+action("Enquiries & quotes",h("site-deals",m.lane,m.site),"crumb")+'</div></div><div class="ai-links"><button data-ai="brief" class="button ghost" '+(!available?"disabled":"")+'>Prepare with AI</button>'+action("Log conversation",h("conversation",m.lane,m.site),"button primary")+'</div></section>';
}
function historyView(m){
 const records=evidenceFor(state,m.site),contacts=state.contacts.filter(x=>x.siteId===m.site);
 return title("04 / PEOPLE & HISTORY",namedSite(m.site)?.name||customer().name,"Evidence for this depot only.",action("Back to Company 360",h("company",m.lane,m.site),"button ghost"))+
 '<section class="panel sheet"><h2>People</h2>'+contacts.map(c=>'<p>'+escape(c.name+" · "+c.jobTitle)+'</p>').join("")+'<h2>Recorded evidence</h2><ul class="site-evidence">'+records.map(r=>'<li><b>'+escape(r.label)+'</b><p>'+escape(r.text)+'</p></li>').join("")+'</ul></section>';
}
function siteDeals(m){
 const site=namedSite(m.site),rows=state.opportunities.filter(o=>o.siteId===m.site&&o.status==="open");
 if(!site)return company(m);
 return title("04 / ENQUIRIES & QUOTES",site.name,"Open work at this depot only.",action("Back to Company 360",h("company",m.lane,m.site),"button ghost"))+
 '<section class="panel sheet">'+(rows.map(o=>'<article class="last-note"><div class="eyebrow">'+escape(o.stage)+'</div><h2>'+escape(o.title)+'</h2>'+(o.blocker?'<p><b>Blocker:</b> '+escape(o.blocker)+'</p>':'')+
 (o.id===ids.deal?action("Open saved quote",h("quote",m.lane,m.site),"button primary"):o.id==="proof-care-prospect"?action("Log prospect conversation",h("conversation",m.lane,m.site),"button primary"):action("Open enquiry",h("enquiry-detail","new-enquiries",m.site,"hire",o.id),"button"))+'</article>').join("")||'<p>No open work recorded here.</p>')+'</section>';
}
function conversation(m){
 if(!namedSite(m.site))return company(m);
 let d={};try{d=JSON.parse(sessionStorage.getItem(conversationKey+m.site)||"{}");}catch{}
 if(state.activities.some(a=>a.id===d.id))d={};
 return title("04 / LOG CONVERSATION","What happened?",namedSite(m.site).name+" · fictional account",action("Back to Company 360",h("company",m.lane,m.site),"button ghost"))+
 '<form id="talk-form" class="panel sheet" data-id="'+escape(d.id||crypto.randomUUID())+'"><p class="form-note">Enter fictional details only. AI preparation sends this note and selected depot evidence to Groq. It does not save or send an email.</p>'+
 '<label for="talk-note">Your rough note</label><textarea id="talk-note" required rows="4" maxlength="1000" placeholder="e.g. Morgan confirmed who handles examinations. Ask for the current reports next week.">'+escape(d.note||"")+'</textarea>'+
 '<div class="ai-links"><button type="button" class="button ghost" data-ai="review" '+(local||!available?"disabled":"")+'>Suggest update with AI</button></div><div id="ai-slot" aria-live="polite"></div>'+
 '<label for="talk-blocker">What’s holding it up?</label><input id="talk-blocker" maxlength="230" value="'+escape(d.blocker||"")+'">'+
 '<label for="talk-action">Next action</label><input id="talk-action" required maxlength="140" value="'+escape(d.action||"")+'">'+
 '<label for="talk-date">Follow-up due</label><input id="talk-date" required min="'+date+'" type="date" value="'+escape(d.date||"")+'">'+
 '<p id="talk-error" role="alert" class="error"></p><div class="form-actions"><button type="submit" class="button primary" '+(local||!available?"disabled":"")+'>Approve & save once</button></div></form>';
}
function talkDraft(){return {id:$("#talk-form").dataset.id,siteId:mode().site,note:$("#talk-note").value,action:$("#talk-action").value,blocker:$("#talk-blocker").value,date:$("#talk-date").value};}
async function runAI(button){
 const m=mode(),slot=$("#ai-slot"),kind=button.dataset.ai,start=location.hash,note=kind==="review"?$("#talk-note").value:"";
 if(!available||local||!slot)return;
 if(kind==="review"&&!note.trim()){slot.textContent="Enter a fictional note first.";return;}
 slot.textContent="Reading this depot’s records…";button.disabled=true;
 try{
  const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,version,siteId:m.site,note})});
  const body=await res.json();if(!res.ok)throw Error(body.error);
  if(!slot.isConnected||start!==location.hash||(kind==="review"&&$("#talk-note").value!==note))return;
  const v=body.suggestion,records=evidenceFor(state,m.site);
  slot.innerHTML='<article class="ai-answer"><div class="eyebrow">AI SUGGESTION · REVIEW BEFORE USING</div><p><b>What changed:</b> '+escape(v.changed||"No confirmed change.")+'</p><p><b>Blocker:</b> '+escape(v.blocker||"Not confirmed.")+'</p><p><b>Next:</b> '+escape(v.action)+'</p><p><b>Why:</b> '+escape(v.why)+'</p><p><b>Based on:</b> '+escape(v.sourceIds.map(id=>id==="draft-note"?"Your unsaved note":records.find(r=>r.id===id)?.label).filter(Boolean).join(" · "))+' '+action("View evidence",h("evidence",m.lane,m.site),"crumb")+'</p>'+(v.emailDraft?'<details><summary>Optional email draft · not sent</summary><p class="email-draft">'+escape(v.emailDraft)+'</p></details>':'')+'</article>';
  if(kind==="review"){
   $("#talk-blocker").value=v.blocker;$("#talk-action").value=v.action;if(v.dueDate)$("#talk-date").value=v.dueDate;
   try{sessionStorage.setItem(conversationKey+m.site,JSON.stringify(talkDraft()));}catch{}
  }
 }catch(e){if(slot.isConnected)slot.textContent=e.message||"AI is unavailable. Enter the next move manually.";}
 finally{button.disabled=false;}
}
async function saveTalk(form){
 if(busy||!available||local)return;
 const draft=talkDraft(),m=mode(),button=form.querySelector('[type="submit"]'),start=location.hash;
 busy=true;button.disabled=true;
 try{
  await persist("conversation",draft);
  try{sessionStorage.removeItem(conversationKey+draft.siteId);}catch{}
  if(location.hash===start){flash="Saved one conversation and one next action. Nothing sent.";jump(h("company",m.lane,m.site),true);}
  else announce("Conversation saved.");
 }catch(e){if(form.isConnected)$("#talk-error").textContent=e.message;else announce(e.message);}
 finally{busy=false;button.disabled=false;}
}
function jump(url,replace=false){
 if(replace){history.replaceState(null,"",url);render();}
 else if(location.hash!==url)location.hash=url;
 else render();
}
function render(initial=false){
 removeAccountMap();
 const m=mode();routeCrumbs(m);
 const view={radar,list,company,arm,quote,outcome,sites:locationPage,enquiry,"enquiry-detail":enquiryDetails,conversation,evidence:historyView,"site-deals":siteDeals}[m.view];
 $("#workspace").innerHTML=(warning?'<div class="save-warning" role="status">'+escape(warning)+(local?'':' <a class="crumb" href="?local=1">Use this tab only</a>')+'</div>':'')+(flash?'<div class="success" role="status">'+escape(flash)+(m.view==="list"&&m.lane!=="live-quotes"&&m.lane!=="new-enquiries"?' · '+action("Open saved quote",h("quote","live-quotes",ids.swansea),"crumb"):"")+'</div>':'')+view(m);
 if(m.view==="sites")mountAccountMap($("#proof-account-map"),coverageLocations(state,customer()),m.site,sid=>jump(h("company",m.lane,sid||"all")));
 if(m.view==="list"||m.view==="enquiry-detail"&&!m.record){
  filterRows(m.view==="list"?m:{...m,lane:"new-enquiries"});
  if(focusQuote){const row=$("#return-quote");if(row){row.focus({preventScroll:true});row.scrollIntoView({block:"nearest"});}else $("#view-title")?.focus({preventScroll:true});}
 } else if(!initial){window.scrollTo(0,0);$("#view-title")?.focus({preventScroll:true});}
 focusQuote=false;flash="";
}
document.addEventListener("click",ev=>{
 const aiButton=ev.target.closest("[data-ai]");if(aiButton){runAI(aiButton);return;}
 const route=ev.target.closest('a[href^="#"]');
 if(route&&!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey){
  ev.preventDefault();const next=route.getAttribute("href");
  if(next.startsWith("#list/")&&["company","arm","quote","outcome"].includes(mode().view))focusQuote=true;
  error="";jump(next);
 }
});
document.addEventListener("input",ev=>{
 if(ev.target.id==="filter-quotes"){
  const m=mode();listPrefs[m.lane]={search:ev.target.value};try{sessionStorage.setItem(mainKey+":lists",JSON.stringify(listPrefs));}catch{}filterRows(m);
 }
 if(ev.target.closest("#enquiry-form")){try{sessionStorage.setItem(enquiryDraftKey,JSON.stringify(getEnquiry()));}catch{announce("Draft could not be stored; keep this page open.");}}
 if(ev.target.closest("#talk-form")){try{sessionStorage.setItem(conversationKey+mode().site,JSON.stringify(talkDraft()));}catch{}}
 if(ev.target.closest("#outcome-form")){
  try{sessionStorage.setItem(draftKey,JSON.stringify(getForm()));}catch{announce("Draft could not be stored; keep this page open.");}
 }
});
document.addEventListener("submit",async ev=>{
 const form=ev.target;if(form.id==="talk-form"){ev.preventDefault();await saveTalk(form);return;}
 const kind=form.id==="outcome-form"?"outcome":form.id==="enquiry-form"?"enquiry":"";
 if(!kind)return;ev.preventDefault();if(!available||busy)return;
 const button=form.querySelector("button[type=submit]");button.disabled=true;busy=true;
 const m=mode(),draft=kind==="enquiry"?getEnquiry():getForm(),start=location.hash;
 try{
  await persist(kind,draft);
 }catch(e){
  error=e.message;if(form.isConnected){$("#outcome-error").textContent=error;button.disabled=false;}else announce(error);
  busy=false;return;
 }
 busy=false;
 try{sessionStorage.removeItem(kind==="enquiry"?enquiryDraftKey:draftKey);}catch{}
 if(location.hash!==start){announce("Saved in the fictional workspace.");return;}
 if(kind==="enquiry"){flash="Enquiry saved with one follow-up. No email was sent.";error="";jump(h("enquiry-detail","new-enquiries",draft.siteId,"hire",draft.id+"-deal"),true);return;}
 flash=m.lane==="live-quotes"?"Outcome saved. The follow-up is attached to the same live quote.":"Next chase: "+dt(draft.date)+". The quote is still live.";
 error="";focusQuote=true;jump(h("list",m.lane),true);
});
$("#reset-proof").addEventListener("click",()=>{
 if(!confirm("Reset the fictional account and discard its notes in this tab?"))return;
 try{const fresh=makeExample(date);sessionStorage.setItem(mainKey,JSON.stringify(fresh));sessionStorage.removeItem(mainKey+":lists");sessionStorage.removeItem(draftKey);sessionStorage.removeItem(enquiryDraftKey);state=fresh;available=true;listPrefs={};error="";flash="Example reset.";jump("#radar",true);}catch{announce("The example could not be reset.");}
});
window.addEventListener("hashchange",()=>{error="";if(mode().view==="list")focusQuote=true;render()});
render(true);
