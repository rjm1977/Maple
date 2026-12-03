import {coverageModel,coverageStatuses,coverageArms} from "./service-coverage.js";
import {mainKey,draftKey,ids,exampleDate,todayKey,makeExample,snapshot,linkedTask,proofQuotes,applyQuoteOutcome,saveExample} from "./sales-proof-state.js";
const $=s=>document.querySelector(s);
const escape=s=>String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
const dt=d=>d?new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(d+"T12:00:00Z")):"No date";
const money=x=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(x);
const date=todayKey();
const headings={"live-quotes":"Live quotes","quotes-to-chase":"Quotes to chase","due-today":"Promises due today"};
const groups=[
 ["FIND","#find","01",[["New enquiries"],["Prospects to call"],["Dormant customers"],["Tenders & referrals"],["Confirmed cross-sell"]]],
 ["MOVE","#move","02",[["Surveys & demos"],["Ready to quote"],["Live quotes","live-quotes"],["Quotes to chase","quotes-to-chase"],["Decisions due"]]],
 ["DELIVER & RETAIN","#deliver","03",[["Orders in preparation"],["Delivery & handover"],["Hire renewals"],["Service & LOLER"],["Training reviews"]]],
 ["KEEP PROMISES","#promises","04",[["Promises due today","due-today"],["Overdue commitments"],["Replies to handle"],["Deals without a next step"],["Missing facts"]]]
];
let state=makeExample(date),available=true,error="",flash="",focusQuote=false;
let listPrefs={};
try{
 const existing=sessionStorage.getItem(mainKey);if(existing)state=JSON.parse(existing);
 listPrefs=JSON.parse(sessionStorage.getItem(mainKey+":lists")||"{}");
 if(!existing)sessionStorage.setItem(mainKey,JSON.stringify(state));
}catch{available=false;}
const q=()=>snapshot(state,ids.quote);
const customer=()=>state.companies.find(x=>x.id===ids.company);
const namedSite=id=>state.sites.find(s=>s.id===id&&s.companyId===ids.company);
const buyer=()=>state.contacts.find(x=>x.id===ids.buyer);
const lastOutcome=()=>state.activities.find(a=>a.quoteId===ids.quote);
const mode=()=>{
 const [view,lane,site,arm]=location.hash.slice(1).split("/");
 const validLane=Object.hasOwn(headings,lane)?lane:"live-quotes";
 return {view:["list","company","arm","quote","outcome"].includes(view)?view:"radar",lane:validLane,
  site:site==="all"?"all":namedSite(site)?.id||ids.swansea,arm:coverageArms.some(a=>a.id===arm)?arm:"hire"};
};
const h=(view,lane,site,arm)=>"#"+[view,lane,site,arm].filter(Boolean).join("/");
const action=(label,url,kind="button")=>'<a class="'+kind+'" href="'+url+'">'+escape(label)+'</a>';
const announce=msg=>{$("#proof-notice").textContent=msg;};
function title(k,title,sub="",actionHtml=""){return '<header class="view-head"><div><div class="eyebrow">'+escape(k)+'</div><h1 id="view-title" tabindex="-1">'+escape(title)+'</h1>'+(sub?'<p>'+escape(sub)+'</p>':'')+'</div>'+actionHtml+'</header>';}
function routeCrumbs(m){
 const a=[["Radar","#radar"]];
 if(m.view!=="radar")a.push([headings[m.lane],h("list",m.lane)]);
 if(["company","arm","quote","outcome"].includes(m.view))a.push([customer().name,h("company",m.lane,m.site)]);
 if(m.view==="arm")a.push([coverageArms.find(x=>x.id===m.arm).title,h("arm",m.lane,m.site,m.arm)]);
 if(m.view==="quote"||m.view==="outcome")a.push(["Hire quote",h("quote",m.lane,ids.swansea)]);
 if(m.view==="outcome")a.push(["Record outcome",h("outcome",m.lane,ids.swansea)]);
 $("#trail").innerHTML='<ol>'+a.map(([label,url],i)=>'<li>'+(i===a.length-1?'<span aria-current="page">'+escape(label)+'</span>':action(label,url,"crumb"))+'</li>').join("")+'</ol>';
}
function radar(){
 const main=proofQuotes(state),chases=proofQuotes(state,"quotes-to-chase"),next=q()&&linkedTask(state,q());
 const radarSlots=groups.map(([group,unused,num,items],i)=>'<section class="radar-bank bank-'+i+'"><header><span>'+num+'</span><h2>'+group+'</h2></header>'+items.map(([name,slug])=>{
  const c=slug?proofQuotes(state,slug).length:null;
  return slug?'<a class="arm-row '+(c?"lit":"")+'" href="'+h("list",slug)+'"><i aria-hidden="true"></i><span>'+name+'</span><b aria-label="'+c+' records">'+c+'</b></a>':'<div class="arm-row dormant"><i aria-hidden="true"></i><span>'+name+'</span><span class="visually-hidden">Not included in this proof</span><b aria-hidden="true">—</b></div>';
 }).join("")+'</section>').join("");
 return title("01 / SALES RADAR","What’s in play?","Choose an arm. Then deal with one thing at a time.")
 +'<div class="radar-machine"><svg class="radar-wires" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true"><path d="M500 250L210 132M500 250L790 132M500 250L210 375M500 250L790 375"/></svg>'+radarSlots+'<div class="radar-core"><div class="radar-disc"><div><strong>'+main.length+'</strong><small>LIVE QUOTE</small></div></div><p>'+(chases.length?"One promise needs attention":next?"Next action recorded":"Nothing due in this example")+'</p>'+(
 chases.length?action("Open quote to chase",h("list","quotes-to-chase"),"button primary"):action("Open live quotes",h("list","live-quotes"),"button primary"))+'</div></div>'
 +'<p class="caption"><span class="key-dot"></span> Working in this proof <span class="muted-mark">—</span> Not wired yet. Counts overlap; the same quote is not a second job.</p>';
}
function filterRows(m){
 const search=(listPrefs[m.lane]?.search||"").trim().toLowerCase();
 const records=proofQuotes(state,m.lane,date).filter(row=>[customer().name,namedSite(row.siteId).name,row.title,row.id].some(v=>String(v).toLowerCase().includes(search)));
 const empty= m.lane==="live-quotes"?"No matching quote in this example.":"Nothing matches this list. The quote can still be open in Live quotes.";
 $("#quote-rows").innerHTML=records.length?records.map(row=>{
  const next=linkedTask(state,row);
  return '<li><a class="list-row" id="return-quote" href="'+h("company",m.lane,row.siteId)+'"><span class="list-main"><b>'+escape(customer().name)+'</b><small>'+escape(namedSite(row.siteId).name)+' · Hire</small></span><span class="list-ref"><small>QUOTE '+escape(row.id)+'</small><b>'+money(row.amount)+' / week</b></span><span class="list-action"><small>NEXT ACTION</small><b>'+escape(next?.title||"None recorded")+'</b><small>'+escape(dt(next?.dueDate))+'</small></span><span class="list-open">Open account <b aria-hidden="true">›</b></span></a></li>';
 }).join(""):'<li class="empty">'+escape(empty)+'</li>';
 $("#list-count").textContent=records.length===1?"1 matching quote":records.length+" matching quotes";
}
function list(m){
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
 +'<nav class="pills" aria-label="Choose a site">'+pills+'</nav>'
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
 return title("04 / SAVED QUOTATION",row.title,customer().name+" · "+namedSite(row.siteId).name,action("Back to company",h("company",m.lane,ids.swansea),"button ghost"))
 +'<article class="panel sheet"><div class="quote-top"><div><div class="eyebrow">FICTIONAL ISSUED COPY · V'+row.version+'</div><h2>'+escape(row.id)+'</h2><p>Recorded as issued on '+escape(dt(row.issuedAt))+'. No email was sent by the proof.</p></div><div class="quote-price"><strong>'+money(row.amount)+'</strong><span>per week · '+escape(row.tax)+'</span></div></div>'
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
 +'<label for="outcome-note">What did Beth say?</label><textarea id="outcome-note" maxlength="1000" rows="4" required placeholder="e.g. The warehouse needs a revised offer by Friday.">'+escape(draft?.note||"")+'</textarea>'
 +'<label for="outcome-action">Next agreed action</label><input id="outcome-action" maxlength="140" value="'+escape(draft?.action||"")+'" placeholder="e.g. Prepare revised hire offer" required>'
 +'<label for="outcome-date">Due date</label><input id="outcome-date" type="date" min="'+date+'" value="'+escape(draft?.date||exampleDate(date,1))+'" required>'
 +'<p id="outcome-error" class="error" role="alert">'+escape(error||(!available?"This browser tab cannot store changes. Nothing has been saved.":""))+'</p><div class="form-actions"><button class="button primary" type="submit" '+(!available?'disabled':'')+'>Save & back to '+escape(headings[m.lane])+'</button></div></form>';
}
function getForm(){
 return {id:$("#outcome-form").dataset.id,quoteId:ids.quote,note:$("#outcome-note").value,action:$("#outcome-action").value,date:$("#outcome-date").value};
}
function jump(url,replace=false){
 if(replace){history.replaceState(null,"",url);render();}
 else if(location.hash!==url)location.hash=url;
 else render();
}
function render(initial=false){
 const m=mode();routeCrumbs(m);
 const view={radar,list,company,arm,quote,outcome}[m.view];
 $("#workspace").innerHTML=(flash?'<div class="success" role="status">'+escape(flash)+(m.view==="list"&&m.lane!=="live-quotes"?' · '+action("Open saved quote",h("quote","live-quotes",ids.swansea),"crumb"):"")+'</div>':'')+view(m);
 if(m.view==="list"){
  filterRows(m);
  if(focusQuote){const row=$("#return-quote");if(row){row.focus({preventScroll:true});row.scrollIntoView({block:"nearest"});}else $("#view-title")?.focus({preventScroll:true});}
 } else if(!initial){window.scrollTo(0,0);$("#view-title")?.focus({preventScroll:true});}
 focusQuote=false;flash="";
}
document.addEventListener("click",ev=>{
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
 if(ev.target.closest("#outcome-form")){
  try{sessionStorage.setItem(draftKey,JSON.stringify(getForm()));}catch{announce("Draft could not be stored; keep this page open.");}
 }
});
document.addEventListener("submit",ev=>{
 if(ev.target.id!=="outcome-form")return;ev.preventDefault();if(!available)return;
 const form=ev.target,button=form.querySelector("button[type=submit]");if(button.disabled)return;button.disabled=true;
 const m=mode(),draft=getForm();
 try{
  const next=applyQuoteOutcome(state,ids.quote,draft,date);state=saveExample(sessionStorage,state,next);
 }catch(e){
  error=e.message;$("#outcome-error").textContent=error;button.disabled=false;return;
 }
 try{sessionStorage.removeItem(draftKey);}catch{}
 flash="Outcome saved. The new follow-up is attached to the same quote.";error="";focusQuote=true;jump(h("list",m.lane),true);
});
$("#reset-proof").addEventListener("click",()=>{
 if(!confirm("Reset the fictional account and discard its notes in this tab?"))return;
 try{const fresh=makeExample(date);sessionStorage.setItem(mainKey,JSON.stringify(fresh));sessionStorage.removeItem(mainKey+":lists");sessionStorage.removeItem(draftKey);state=fresh;available=true;listPrefs={};error="";flash="Example reset.";jump("#radar",true);}catch{announce("The example could not be reset.");}
});
window.addEventListener("hashchange",()=>{error="";if(mode().view==="list")focusQuote=true;render()});
render(true);
