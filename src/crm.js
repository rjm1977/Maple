import {renderPerformance,drillRecords,renderAccountMatrix} from "/performance-ui.js";
import {accountMatrix,dealHealth,serviceCategories} from "/performance.js";
import {commercialAlerts,noteSource,safeProposals,proposalId,proposalExists,duplicateProposal,validDate} from "/intelligence.js";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],id=()=>globalThis.crypto?.randomUUID?.()||"fsi-"+Date.now().toString(36)+Math.random().toString(36).slice(2),today=()=>new Date().toLocaleDateString("en-CA"),day=n=>{const d=new Date(today()+"T12:00:00");d.setDate(d.getDate()+n);return d.toLocaleDateString("en-CA")},esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),money=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:0}).format(Number(n)||0),empty=()=>({schemaVersion:6,companies:[],contacts:[],sites:[],equipment:[],opportunities:[],tasks:[],activities:[],settings:{territory:"South Wales, West Wales, South Gloucestershire, Bristol and Herefordshire"}});
let state=empty(),version=null,view="work",tab="prospects",selected="",draft={},queue=Promise.resolve(),toastTimer;
let perfPeriod="month",perfRole="personal",matrixPage=0,matrixFilter="";
let alertPage=0,captureReview=null,captureBusy=false,captureCooldown=0;const captureCache=new Map();
let workFilter="all",workPage=0,interactionCompany="",interactionActivityId="";
let storageLoaded=false,storageBlocked=false,mutationBusy=false,saveAttempted=false,saveSucceeded=false;
const canWrite=()=>storageLoaded&&!storageBlocked;
function guardedMutation(fn){return async function(...args){
 if(mutationBusy)return;
 if(!canWrite()){toast("CRM is read-only until its records have loaded successfully. Reload before saving.");return;}
 mutationBusy=true;saveAttempted=false;saveSucceeded=false;
 const previous=structuredClone(state);
 try{return await fn(...args);}
 catch(e){state=previous;console.error(e);toast("Action failed. No local changes retained. Check the saved records before retrying.");}
 finally{if(saveAttempted&&!saveSucceeded){state=previous;if(!$("#modal").classList.contains("open"))render();}mutationBusy=false;}
};}
document.addEventListener("click",e=>{if(mutationBusy&&e.target.closest("button,a,#overlay")){e.preventDefault();e.stopImmediatePropagation();}},true);
let calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1),calendarEditId="",calendarSourceTaskId="",calendarContextCompany="",calendarContextOpportunity="";
function status(t,k=""){const e=$("#save-status");e.innerHTML="<i></i> "+esc(t);e.className="status "+k;}
function toast(t){const e=$("#toast");e.textContent=t;e.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove("show"),2600);}
function norm(x={}){const o={...empty(),...x};["companies","contacts","sites","equipment","opportunities","tasks","activities"].forEach(k=>o[k]=Array.isArray(x[k])?x[k].filter(v=>v&&typeof v==="object"&&!Array.isArray(v)):[]);o.settings={...empty().settings,...(x.settings||{})};o.schemaVersion=6;return o;}
async function load(){storageLoaded=false;storageBlocked=false;status("Loading records");$("#page").innerHTML='<div class="panel panelbody" role="status"><h1>Loading workspace</h1><p>Retrieving your saved CRM records…</p></div>';$("#sidebar").inert=true;$("#new-button").disabled=true;$("#search").disabled=true;try{const r=await fetch("/api/state",{cache:"no-store"});if(!r.ok)throw Error("Storage returned "+r.status);const p=await r.json();if(!p.state||!["companies","contacts","sites","equipment","opportunities","tasks","activities"].every(k=>Array.isArray(p.state[k]))||typeof p.exists!=="boolean"||(p.exists&&!p.version))throw Error("Invalid CRM response");state=norm(p.state);version=p.version||null;storageLoaded=true;status("All changes saved","saved");}catch(e){console.error(e);status("Storage unavailable","error");toast("CRM storage could not be reached. No records were changed.");}$("#sidebar").inert=!storageLoaded;$("#new-button").disabled=!storageLoaded;$("#search").disabled=!storageLoaded;render();}
async function save(){saveAttempted=true;saveSucceeded=false;if(!canWrite()){toast("Cannot save until CRM loads successfully. Reload the workspace.");return false;}const copy=JSON.parse(JSON.stringify(state));const job=queue.catch(()=>{}).then(async()=>{status("Saving to cloud");try{const r=await fetch("/api/state",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({state:copy,version})}),p=await r.json().catch(()=>({}));if(r.status===409||r.status===412){storageBlocked=true;throw Error("Records changed in another session. Reload the workspace before saving again.");}if(!r.ok)throw Error(p.error||"Save failed");if(!p.version){storageBlocked=true;throw Error("Save response has no version. Reload to verify the saved record.");}version=p.version;saveSucceeded=true;status("Saved to cloud","saved");return true;}catch(e){console.error(e);status("Not saved","error");toast("Save failed: "+(e?.message||"Check your connection and retry."));return false;}});queue=job;return job;}
const company=x=>state.companies.find(c=>c.id===x),name=c=>c?.name||c?.companyName||"Unnamed company",type=c=>String(c?.recordType||c?.type||c?.status||"prospect").toLowerCase().includes("customer")?"customer":"prospect";
const primaryContact=cid=>{const contacts=state.contacts.filter(x=>x.companyId===cid);return contacts.find(x=>x.isPrimary)||contacts[0]||null;};
const doneTask=t=>["done","completed","closed"].includes(String(t?.status||"").toLowerCase());
const closedOpportunity=o=>["won","lost","deferred","closed","won / closed"].includes(String(o?.stage||o?.status||"").toLowerCase());
const openTaskCount=()=>state.tasks.filter(t=>!doneTask(t)).length;
const actionDraftKey="fsi-action-draft-v1";
function readActionDraft(cid){try{return JSON.parse(sessionStorage.getItem(actionDraftKey)||"{}")[cid]||null;}catch{return null;}}
function writeActionDraft(cid,data){try{const drafts=JSON.parse(sessionStorage.getItem(actionDraftKey)||"{}");if(data)drafts[cid]=data;else delete drafts[cid];sessionStorage.setItem(actionDraftKey,JSON.stringify(drafts));return true;}catch{return false;}}
function captureActionDraft(){if(!interactionCompany||!$("#interaction-title"))return;const value=k=>$("#interaction-"+k)?.value||"";const data={activityId:interactionActivityId,type:value("type"),outcome:value("outcome"),performedRole:value("performed-role"),decisionMaker:!!$("#interaction-decision-maker")?.checked,title:value("title"),notes:value("notes"),next:value("next"),date:value("date"),complete:value("complete")};const stored=writeActionDraft(interactionCompany,data);$("#interaction-draft-status").textContent=stored?"Draft retained in this browser tab until saved.":"Draft storage unavailable; keep this page open.";}
async function interactionModal(taskId="",initialType=""){
 const c=company(selected);if(!c)return;
 interactionCompany=c.id;const previous=readActionDraft(c.id),saved=previous&&state.activities.some(a=>a.id===previous.activityId&&a.companyId===c.id);
 if(saved)writeActionDraft(c.id,null);
 const pending=previous&&!saved?previous:null;
 interactionActivityId=pending?.activityId||id();
 const tasks=state.tasks.filter(t=>t.companyId===c.id&&!doneTask(t)&&!["site-survey","part-ex-valuation"].includes(calType(t))).sort((a,b)=>String(a.dueDate||"9999").localeCompare(String(b.dueDate||"9999")));
 const task=tasks.find(t=>t.id===taskId);
 const kind=initialType||({call:"call","intro email":"email","customer-visit":"site-visit"}[String(task?.eventType||task?.type||"").toLowerCase()])||"call";
 const types=[["call","Telephone call"],["email","Email / correspondence"],["meeting","Meeting"],["site-visit","Site visit"],["note","General note"]];
 const chosen=pending?pending.complete||"":task?.id||"";const contact=primaryContact(c.id),phone=String(contact?.phone||"").trim();
 modal("Record outcome",name(c)+" · Record once, move the work forward.",
 '<p class="muted" id="interaction-draft-status">'+(pending?"Recovered an unsaved draft for this company. Review which original action it completes before saving.":"Your draft stays in this tab if you refresh.")+'</p>'
 +'<div class="field"><label>Interaction type</label><select id="interaction-type">'+types.map(([k,label])=>'<option value="'+k+'"'+(k===(pending?.type||kind)?" selected":"")+'>'+label+'</option>').join("")+'</select></div>'
 +(phone?'<p><a class="btn" href="tel:'+esc(phone.replace(/[^+0-9]/g,""))+'">Call '+esc(contact?.name||name(c))+' · '+esc(phone)+'</a></p>':"")
 +'<div class="field" id="call-outcome-field"><label>Call result (optional)</label><select id="interaction-outcome">'+[["","Choose result"],["connected","Spoke to contact"],["no-answer","No answer"],["voicemail","Left voicemail"],["callback","Requested callback"],["not-interested","Not interested"]].map(([v,label])=>'<option value="'+v+'"'+(v===(pending?.outcome||"")?" selected":"")+'>'+label+'</option>').join("")+'</select></div>'
 +roleInput("interaction-","performed-role","Who performed this interaction?",pending?.performedRole||"unknown")+'<label class="checkrow"><input id="interaction-decision-maker" type="checkbox" '+(pending?.decisionMaker?"checked":"")+'> Confirmed decision-maker conversation (connected call only)</label>'
 +'<div class="field"><label>What happened? (notes or subject required unless call result selected)</label><textarea id="interaction-notes" rows="4" placeholder="Dictate or type what happened, requirements and the next step.">'+esc(pending?.notes||"")+'</textarea></div>'
 +'<div class="field"><label>Short subject (optional)</label><input id="interaction-title" value="'+esc(pending?.title||task?.title||"")+'"></div>'
 +'<div class="field"><label>Complete an existing action (optional)</label><select id="interaction-complete"><option value="">Leave existing actions open</option>'+tasks.map(t=>'<option value="'+esc(t.id)+'"'+(t.id===chosen?" selected":"")+'>'+esc(t.title||"Follow-up")+' · '+esc(t.dueDate||"No date")+'</option>').join("")+'</select></div>'
 +'<div class="field"><label>Next action (optional)</label><input id="interaction-next" value="'+esc(pending?.next||"")+'" placeholder="e.g. Send quotation or arrange site survey"></div>'
 +'<div class="field"><label>Next action due date</label><input id="interaction-date" type="date" value="'+esc(pending?.date||day(2))+'"></div>',
 '<button class="btn" data-close>Keep draft & close</button><button class="btn" data-discard-outcome>Discard draft</button><button class="primary" data-save-interaction>Save outcome & next action</button>');
 const updateCallField=()=>{$("#call-outcome-field").hidden=$("#interaction-type").value!=="call";};updateCallField();$("#interaction-type").addEventListener("change",updateCallField);
 for(const input of $$("#modal input,#modal select,#modal textarea")){input.addEventListener("input",captureActionDraft);input.addEventListener("change",captureActionDraft);}
}
async function saveInteraction(){
 const c=company(interactionCompany);if(!c||selected!==c.id)return toast("Open the correct company record before saving.");
 const value=k=>$("#interaction-"+k)?.value?.trim()||"",typeValue=value("type")||"note",notes=value("notes"),next=value("next"),due=value("date"),title=value("title")||({"call":"Telephone call","email":"Correspondence","meeting":"Meeting","site-visit":"Site visit","note":"General note"}[typeValue]||"Interaction");
 const outcome=typeValue==="call"?value("outcome"):"";if(!notes&&!value("title")&&!outcome)return toast("Record a few words or select a call result.");
 if(next&&!due)return toast("Choose a date for the next action.");
 const taskId=value("complete"),task=taskId?state.tasks.find(t=>t.id===taskId&&t.companyId===c.id&&!doneTask(t)):null;
 if(taskId&&!task)return toast("The selected action is no longer open. Reload and review before saving.");
 captureActionDraft();
 if(state.activities.some(a=>a.id===interactionActivityId&&a.companyId===c.id)){writeActionDraft(c.id,null);close();render();return toast("This outcome is already saved.");}
 const now=new Date().toISOString(),activityId=interactionActivityId;
 state.activities.unshift({id:activityId,companyId:c.id,companyName:name(c),type:typeValue,title,subject:title,description:([{"connected":"Spoke to contact","no-answer":"No answer","voicemail":"Left voicemail","callback":"Requested callback","not-interested":"Not interested"}[outcome],notes].filter(Boolean).join(" · ")),notes,outcome,performedRole:value("performed-role")||"unknown",decisionMakerConfirmed:outcome==="connected"&&!!$("#interaction-decision-maker")?.checked,source:"company-record",completedTaskId:task?.id||"",opportunityId:task?.opportunityId||"",createdAt:now,updatedAt:now});
 if(task){task.status="completed";task.completedAt=now;task.updatedAt=now;task.outcomeActivityId=activityId;}
 if(next)state.tasks.unshift({id:activityId+"-next",companyId:c.id,companyName:name(c),title:next,dueDate:due,status:"open",type:"follow-up",sourceActivityId:activityId,opportunityId:task?.opportunityId||"",createdAt:now,updatedAt:now});
 if(await save()){writeActionDraft(c.id,null);close();render();toast("Outcome saved"+(task?", original action completed":"")+(next?", next action created":"")+".");}
 else toast("Save not confirmed. Your draft remains in this tab; reload to check saved records.");
}
function openTaskOutcome(taskId){
 const task=state.tasks.find(t=>t.id===taskId&&!doneTask(t));if(!task)return toast("This action is no longer open.");
 if(["site-survey","part-ex-valuation"].includes(calType(task))){openCalendarEvent(taskId);return;}
 const c=company(task.companyId);if(!c){openCalendarEvent(taskId);return;}
 view=type(c)==="customer"?"farming":"crm";tab="prospects";selected=c.id;render();interactionModal(taskId);
}
function rescheduleModal(taskId){const task=state.tasks.find(t=>t.id===taskId&&!doneTask(t));if(!task)return;modal("Reschedule action",task.title||"Follow-up",'<div class="field"><label>New due date</label><input id="reschedule-date" type="date" value="'+esc(task.dueDate&&task.dueDate>=today()?task.dueDate:day(1))+'"></div>','<button class="btn" data-close>Cancel</button><button class="primary" data-reschedule-save="'+esc(taskId)+'">Save date</button>');}
async function rescheduleTask(taskId){const task=state.tasks.find(t=>t.id===taskId&&!doneTask(t)),due=$("#reschedule-date")?.value;if(!task||!due)return toast("Choose an open action and a date.");task.dueDate=due;task.updatedAt=new Date().toISOString();if(await save()){close();render();toast("Action rescheduled.");}}
async function completeTask(taskId){
 const task=state.tasks.find(t=>t.id===taskId);
 if(!task||doneTask(task))return;
 const before=JSON.parse(JSON.stringify(task)),now=new Date().toISOString();
 task.status="completed";task.completedAt=now;task.updatedAt=now;
 if(await save()){toast("Follow-up marked complete.");render();}
 else{Object.assign(task,before);toast("The follow-up was not marked complete. Your original task has been restored.");}
}
const openOpportunityCount=()=>state.opportunities.filter(o=>!closedOpportunity(o)).length;
const SALES_STAGES=["Prospecting","Qualified","Site Survey","Demonstration","Quoted","Negotiation","Won","Lost","Deferred"];
const exactMoney=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(n)||0);
const stageLabel=o=>SALES_STAGES.find(s=>s.toLowerCase()===String(o?.stage||o?.status||"").toLowerCase())||"Prospecting";
const priceLabel=o=>Number(o.quotedValue)>0?exactMoney(o.quotedValue)+(o.priceBasis&&o.priceBasis!=="One-off"?" / "+o.priceBasis.replace("Per ",""):""):"Not yet quoted";
function opportunityError(o){
 for(const k of ["value","quotedValue","grossProfit","quantity","probability","quoteValidity"]){if(o[k]!==undefined&&(!Number.isFinite(Number(o[k]))||Number(o[k])<0))return "Financial values, quantities and validity must be valid non-negative numbers.";}
 if(Number(o.probability)>100)return "Probability must be between 0 and 100.";
 if(!Number.isInteger(Number(o.quantity||0))||!Number.isInteger(Number(o.quoteValidity||0)))return "Quantity and quote validity must be whole numbers.";
 return "";
}
function go(v){view=v;selected="";$("#sidebar").classList.remove("open");render();}
function heading(t,s,btn=true){return '<div class="heading"><div><div class="eyebrow">FSI COMMERCIAL WORKSPACE</div><h1>'+t+'</h1><p>'+s+'</p></div>'+(btn?'<button class="primary" id="page-new">＋ New record</button>':'')+'</div>';}
function kpi(l,v,f,i,t,a){return '<div class="kpi" style="--tint:'+t+';--accent:'+a+'"><div class="kpi-top"><span>'+l+'</span><span class="kpi-icon">'+i+'</span></div><div class="kpi-value">'+v+'</div><small>'+f+'</small></div>';}
function table(items){if(!items.length)return '<div class="empty"><div class="emptyicon">▦</div><b>No records here yet</b><p>Add a business to start building your CRM.</p><button class="primary" id="quick-prospect">＋ Add a prospect</button></div>';return '<table><thead><tr><th>Business</th><th>Location</th><th>Contact</th><th>Added</th><th>Status</th></tr></thead><tbody>'+items.map(c=>{const ct=primaryContact(c.id);return '<tr data-company="'+esc(c.id)+'"><td><div class="company"><span class="symbol">'+esc(name(c).split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase())+'</span><span><b>'+esc(name(c))+'</b><small>'+esc(c.website||"Company record")+'</small></span></div></td><td>'+esc(c.town||c.location||"—")+'</td><td>'+esc(ct?.name||ct?.email||"Not yet added")+'</td><td>'+esc(c.createdAt?new Date(c.createdAt).toLocaleDateString("en-GB"):"—")+'</td><td><span class="pill '+type(c)+'">'+(type(c)==="customer"?"Customer":"Prospect")+'</span></td></tr>';}).join("")+'</tbody></table>';}
function contacts(items){
 if(!items.length)return '<div class="empty"><b>No contacts yet</b><p>Add a prospect or customer and attach a contact.</p><button class="primary" data-create="contact">＋ Add a contact</button></div>';
 return '<div class="toolbar"><span class="muted">'+items.length+' linked contacts</span><button class="primary" data-create="contact">＋ Add contact</button></div><table><thead><tr><th>Contact</th><th>Company</th><th>Job title</th><th>Email</th><th>Telephone</th><th>Primary</th></tr></thead><tbody>'+items.map(c=>'<tr><td><b>'+esc(c.name||"Unnamed")+'</b></td><td>'+esc(c.companyName||name(company(c.companyId)))+'</td><td>'+esc(c.jobTitle||"—")+'</td><td>'+esc(c.email||"—")+'</td><td>'+esc(c.phone||"—")+'</td><td>'+(c.isPrimary?'<span class="pill customer">Primary</span>':'<button class="btn" data-primary-contact="'+esc(c.id)+'">Make primary</button>')+'</td></tr>').join("")+'</tbody></table>';
}
function sites(items){if(!items.length)return '<div class="empty"><b>No sites yet</b><p>Record customer locations and depots here.</p></div>';return '<table><thead><tr><th>Site</th><th>Company</th><th>Address</th></tr></thead><tbody>'+items.map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.companyName||"—")+'</td><td>'+esc(s.address||"—")+'</td></tr>').join("")+'</tbody></table>';}

// AI proposes new linked records only; the salesperson reviews each item.
function reviewable(a){return a&&a.companyId&&company(a.companyId)&&!a.aiReviewedAt&&String(a.notes||a.description||a.body||"").trim().length>=15&&!["prospect-created","system","ai-review"].includes(a.type);}
function intelligencePanel(){
 const alerts=commercialAlerts(state,today()),pending=state.activities.filter(reviewable).sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))),size=5,pages=Math.max(1,Math.ceil(alerts.length/size));
 alertPage=Math.min(alertPage,pages-1);
 const rows=alerts.slice(alertPage*size,(alertPage+1)*size).map(a=>'<div class="signal-row"><div><b>'+esc(a.title)+'</b><small>'+esc(a.companyName)+' · '+esc(a.reason)+'</small><small>'+ (a.existingActions?esc(a.existingActions+" existing open action(s) · review before adding another"):"No existing open action")+'</small></div><button class="btn" data-signal-company="'+esc(a.companyId)+'">Review account</button></div>').join("");
 const reviews=pending.slice(0,3).map(a=>'<div class="signal-row"><div><b>'+esc(name(company(a.companyId)))+'</b><small>'+esc(noteSource(a).slice(0,110))+'</small></div><button class="btn" data-ai-capture="'+esc(a.id)+'">Prepare updates</button></div>').join("");
 return '<section class="panel intelligence-panel"><div class="panelhead"><div><h2>Commercial intelligence</h2><p>Recorded dates and activity, not AI guesses. No automatic tasks.</p></div><span class="pill">'+alerts.length+' signals</span></div><div class="panelbody">'+(rows||'<p class="muted">No dated commercial signals yet. Record contract, service and training review dates on equipment.</p>')+(alerts.length>size?'<div class="toolbar"><button class="btn" data-alert-page="-1" '+(!alertPage?"disabled":"")+'>Previous</button><span class="muted">'+(alertPage*size+1)+'–'+Math.min((alertPage+1)*size,alerts.length)+' of '+alerts.length+'</span><button class="btn" data-alert-page="1" '+(alertPage>=pages-1?"disabled":"")+'>Next</button></div>':"")+'<h3>Notes ready for review · '+pending.length+'</h3><p class="muted">Latest three. Review any saved activity from its company record.</p>'+(reviews||'<p class="muted">No unreviewed notes.</p>')+'</div></section>';
}
function captureForm(activity,result){
 const c=company(activity.companyId);if(!c)return;
 const proposals=safeProposals(result.proposals,activity);
 captureReview={activityId:activity.id,companyId:c.id,version,proposals};
 const labels={opportunity:"Potential opportunity · value not yet confirmed",equipment:"Reported existing fleet · not a verified asset",task:"Follow-up reminder"};
 const rows=proposals.map((p,i)=>{const exists=proposalExists(state,activity.id,p.kind)||duplicateProposal(state,c.id,p.kind,p.title);
 return '<div class="capture-proposal"><label class="checkrow"><input type="checkbox" id="cap-check-'+i+'" '+(exists?"disabled":"")+'> '+esc(labels[p.kind])+'</label><label>Review / edit description</label><input id="cap-title-'+i+'" maxlength="180" value="'+esc(p.title)+'" '+(exists?"disabled":"")+'><small>Evidence: “'+esc(p.evidence)+'”</small>'+(p.kind==="task"?'<label>Confirm follow-up date</label><input id="cap-date-'+i+'" type="date" value="'+esc(p.dueDate)+'" '+(exists?"disabled":"")+'>':"")+(exists?'<p class="muted">Already linked or matching existing record. No duplicate will be created.</p>':"")+'</div>';}).join("");
 modal("Review proposed CRM updates",name(c)+" · Nothing is saved until you approve it.",
 '<div class="capture-source"><b>Saved note</b><p>'+esc(noteSource(activity))+'</p></div><p>'+esc(result.summary||"Review the extracted suggestions.")+'</p>'+rows+(proposals.length?"":'<p class="muted">No evidence-backed proposals. Use the existing company record to add anything manually.</p>')+(Array.isArray(result.questions)&&result.questions.length?'<h3>Clarify before proceeding</h3><ul>'+result.questions.map(q=>'<li>'+esc(q)+'</li>').join("")+'</ul>':"")+'<p id="capture-status" class="muted">Select only the entries you want to save. Existing records are never overwritten. A blank date must be confirmed manually.</p>',
 '<button class="btn" data-close>Cancel</button><button class="btn" data-capture-reviewed>Mark reviewed only</button><button class="primary" data-capture-approve>Approve selected</button>');
}
async function prepareCapture(activityId){
 if(captureBusy||mutationBusy||!storageLoaded)return;
 const activity=state.activities.find(a=>a.id===activityId),c=activity&&company(activity.companyId);
 if(!activity||!c)return toast("Saved note not found.");
 if(activity.aiReviewedAt)return toast("This note has already been reviewed. Open the linked records to make changes.");
 const key=JSON.stringify([version,activityId]),cached=captureCache.get(key);
 if(cached&&cached.expires>Date.now())return captureForm(activity,cached.result);
 if(Date.now()<captureCooldown)return toast("Free AI is cooling down. Use the company record manually or try again shortly.");
 captureBusy=true;const requestVersion=version;
 modal("Preparing CRM updates",name(c)+" · Reading the saved activity.",
 '<div id="capture-loading"><p>Checking this note for a potential opportunity, reported fleet and follow-up.</p><p class="muted">One free-tier AI request. No changes will be made automatically.</p></div>',
 '<button class="btn" data-close>Cancel</button>');
 try{
  const response=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"capture",companyId:c.id,activityId}),signal:AbortSignal.timeout(18000)}),data=await response.json().catch(()=>({}));
  if(!response.ok){if(response.status===429){const seconds=Number(response.headers.get("Retry-After"));captureCooldown=Date.now()+Math.max(60000,Number.isFinite(seconds)&&seconds>0?seconds*1000:60000);}else captureCooldown=Date.now()+30000;throw Error(data.error||"AI temporarily unavailable.");}
  if(data.sourceVersion!==requestVersion||version!==requestVersion||data.activityId!==activityId)throw Error("CRM has changed. Reload and review the current record before preparing updates.");
  if(!data.result||!Array.isArray(data.result.proposals))throw Error("Invalid AI response.");
  captureCache.set(key,{result:data.result,expires:Date.now()+600000});if(captureCache.size>20)captureCache.delete(captureCache.keys().next().value);
  if($("#capture-loading"))captureForm(activity,data.result);
 }catch(e){if($("#capture-loading"))$("#capture-loading").textContent=e.message+" No CRM records were changed. Close and use the existing record manually if needed.";}
 finally{captureBusy=false;}
}
async function approveCapture(reviewOnly=false){
 const review=captureReview;if(!review||review.version!==version)return toast("CRM changed. Reload and review the note again.");
 const activity=state.activities.find(a=>a.id===review.activityId&&a.companyId===review.companyId),c=company(review.companyId);
 if(!activity||!c||activity.aiReviewedAt)return toast("This note is no longer available for review.");
 const output=[],now=new Date().toISOString();
 if(reviewOnly){if(!confirm("Mark this note reviewed without creating any records?"))return;}
 else for(let i=0;i<review.proposals.length;i++){
  if(!$("#cap-check-"+i)?.checked)continue;
  const p=review.proposals[i],title=$("#cap-title-"+i)?.value.trim(),due=$("#cap-date-"+i)?.value||"";
  if(!title||title.length>180)return toast("Enter a valid description for each selected suggestion.");
  if(p.kind==="task"&&!validDate(due))return toast("Confirm the follow-up date before approving.");
  if(proposalExists(state,activity.id,p.kind)||duplicateProposal(state,c.id,p.kind,title))return toast("A matching record already exists. Deselect it and review the existing record.");
  output.push({kind:p.kind,title,due,evidence:p.evidence});
 }
 if(!reviewOnly&&!output.length)return toast("Select at least one suggestion, or mark the note reviewed only.");
 const approvedIds=[];
 for(const p of output){
  const entry={id:proposalId(activity.id,p.kind),companyId:c.id,companyName:name(c),sourceActivityId:activity.id,aiCaptureKind:p.kind,evidence:p.evidence,createdAt:now,updatedAt:now};
  if(p.kind==="opportunity")state.opportunities.unshift({...entry,title:p.title,name:p.title,stage:"Prospecting",status:"open",kind:"Other",notes:"Potential requirement extracted from a reviewed customer note. Confirm specification and commercial value."});
  if(p.kind==="equipment")state.equipment.unshift({...entry,model:p.title,status:"reported",notes:"Customer-reported fleet description; verify individual machines and specifications."});
  if(p.kind==="task")state.tasks.unshift({...entry,title:p.title,dueDate:p.due,status:"open",type:"follow-up"});
  approvedIds.push(entry.id);
 }
 activity.aiReviewedAt=now;activity.aiApprovedIds=approvedIds;
 if(await save()){captureReview=null;close();render();toast(output.length+" approved CRM record(s) saved; note marked reviewed.");}
 else $("#capture-status").textContent="Save not confirmed. Your selections remain here. Reload to verify before retrying.";
}
function editEquipmentRecord(eid){
 const e=state.equipment.find(x=>x.id===eid);if(!e)return;
 const fields=[["make","Manufacturer"],["model","Model / description"],["serial","Serial number"],["contractEndDate","Hire contract end"],["serviceDueDate","Service due"],["trainingReviewDate","Training review"]];
 modal("Edit equipment",name(company(e.companyId))+" · Enter only known dates.",
 fields.map(([k,l])=>'<div class="field"><label>'+l+'</label><input id="fleet-'+k+'" type="'+(k.endsWith("Date")?"date":"text")+'" value="'+esc(e[k]||(k==="make"?e.brand:k==="serial"?e.serialNumber:k==="model"?e.name:"")||"")+'"></div>').join(""),
 '<button class="btn" data-close>Cancel</button><button class="primary" data-save-equipment="'+esc(eid)+'">Save equipment</button>');
}
async function saveEquipmentRecord(eid){
 const e=state.equipment.find(x=>x.id===eid);if(!e)return;
 const fields=["make","model","serial","contractEndDate","serviceDueDate","trainingReviewDate"],data=Object.fromEntries(fields.map(k=>[k,$("#fleet-"+k)?.value.trim()||""]));
 if(!data.model)return toast("Enter a model or description.");
 if(fields.some(k=>k.endsWith("Date")&&data[k]&&!validDate(data[k])))return toast("Enter valid dates.");
 Object.assign(e,data,{updatedAt:new Date().toISOString()});if(await save()){close();render();toast("Equipment and review dates saved.");}
}


const roleOptions=[["unknown","Not confirmed"],["personal","My contribution"],["shared","Shared contribution"],["support","Supporting role"]];
const selectField=(prefix,k,l,items,value)=>'<div class="field"><label>'+esc(l)+'</label><select id="'+prefix+k+'">'+items.map(([v,t])=>'<option value="'+esc(v)+'"'+(String(value??"")===v?" selected":"")+'>'+esc(t)+'</option>').join("")+'</select></div>';
const roleInput=(prefix,key,label,value="unknown")=>selectField(prefix,key,label,roleOptions,value);
const perfField=(prefix,k,l,v="",type="text")=>'<div class="field"><label>'+esc(l)+'</label><input id="'+prefix+k+'" type="'+type+'" value="'+esc(v??"")+'" '+(type==="number"?'min="0" step="0.01"':"")+'></div>';
function commercialFields(prefix,o={}){
 return '<details class="perf-evidence-fields" '+(["Won","Lost"].includes(o.stage)?"open":"")+'><summary>Commercial evidence & personal contribution</summary><p class="muted">Confirm actual roles and recorded facts. Leave unknown figures blank.</p>'+
 roleInput(prefix,"leadRole","Lead / account ownership",o.leadRole||"unknown")+roleInput(prefix,"originRole","Opportunity origination",o.originRole||"unknown")+roleInput(prefix,"closeRole","Closing contribution",o.closeRole||"unknown")+
 selectField(prefix,"commercialCategory","Service category",[["","Not classified"],...serviceCategories.map(x=>[x,x])],o.commercialCategory)+
 selectField(prefix,"accountWinType","Confirmed commercial outcome",[["","Not confirmed"],["new","First transaction / new account"],["repeat","Repeat business"],["expansion","Existing account expansion"],["renewal","Renewal"]],o.accountWinType)+
 perfField(prefix,"qualifiedAt","Recorded qualification date",String(o.qualifiedAt||"").slice(0,10),"date")+perfField(prefix,"closedAt","Actual won / lost decision date",String(o.closedAt||"").slice(0,10),"date")+perfField(prefix,"bookedValue","Confirmed total booked value (£, not a weekly rate)",o.bookedValue,"number")+perfField(prefix,"realisedGp","Verified realised gross profit (£; not expected margin)",o.realisedGp,"number").replace('min="0" ',"")+perfField(prefix,"realisedGpDate","Date total realised gross profit confirmed",String(o.realisedGpDate||"").slice(0,10),"date")+'</details>';
}
function commercialData(prefix,existing={}){
 const get=k=>$("#"+prefix+k)?.value.trim()||"",data=Object.fromEntries(["leadRole","originRole","closeRole","commercialCategory","accountWinType","qualifiedAt","closedAt"].map(k=>[k,get(k)]));
 data.bookedValue=get("bookedValue")===""?null:Number(get("bookedValue"));data.realisedGp=get("realisedGp")===""?null:Number(get("realisedGp"));data.realisedGpDate=get("realisedGpDate");
 for(const [field,flag] of [["value","estimateKnown"],["probability","probabilityKnown"]]){const raw=get(field);data[flag]=raw!==""&&(Number(raw)!==0||existing[flag]===true||existing[field]===undefined||existing[field]===null);}
 return data;
}
function commercialError(data,stage){
 if(data.bookedValue!==null&&(!Number.isFinite(data.bookedValue)||data.bookedValue<0))return "Enter a valid booked total or leave blank.";
 if(["qualifiedAt","closedAt","realisedGpDate"].some(k=>data[k]&&(!validDate(data[k])||data[k]>today())))return "Use a valid actual date, not a future date.";
 if(data.bookedValue!==null&&stage!=="Won")return "Only a confirmed won opportunity may carry booked value. Clear the amount or mark won.";if(data.realisedGp!==null&&(!Number.isFinite(data.realisedGp)||stage!=="Won"||!data.realisedGpDate))return "Realised GP needs a valid confirmed amount, date and won stage.";if(data.realisedGp===null&&data.realisedGpDate)return "Enter a verified GP amount or clear its date.";
 return "";
}
function evidenceRoleModal(key,rid){
 const r=state[key]?.find(x=>x.id===rid);if(!r||!["activities","companies"].includes(key))return;
 const k=key==="companies"?"originRole":"performedRole";
 modal("Confirm personal contribution",name(company(r.companyId)||r),roleInput("ev-",k,key==="companies"?"Who sourced this company?":"Who performed this activity?",r[k]||"unknown")+(key==="activities"?'<label class="checkrow"><input type="checkbox" id="ev-decision" '+(r.decisionMakerConfirmed?"checked":"")+'> Confirmed decision-maker conversation (connected call only)</label>':'<label class="checkrow"><input type="checkbox" id="ev-origin" '+(r.originConfirmed?"checked":"")+'> Confirm this is a sourced company, not merely an existing record</label>'),'<button class="btn" data-close>Cancel</button><button class="primary" data-perf-save="'+esc(rid)+'" data-perf-key="'+key+'">Save evidence</button>');
}
async function saveEvidence(key,rid){
 const r=state[key]?.find(x=>x.id===rid);if(!r||!["activities","companies"].includes(key))return;
 const k=key==="companies"?"originRole":"performedRole",v=$("#ev-"+k)?.value;if(!roleOptions.some(x=>x[0]===v))return;
 r[k]=v;if(key==="companies")r.originConfirmed=!!$("#ev-origin")?.checked;else r.decisionMakerConfirmed=r.outcome==="connected"&&!!$("#ev-decision")?.checked;r.evidenceConfirmedAt=new Date().toISOString();
 if(await save()){close();render();toast("Personal contribution recorded.");}
}
function openPerformanceDrill(metric){
 const {key,rows}=drillRecords(state,today(),perfPeriod,perfRole,metric);
 const body=rows.map(r=>'<div class="signal-row"><div><b>'+esc(r.title||r.name||r.model||r.description||"Record")+'</b><small>'+esc(name(company(r.companyId)||r))+' · '+esc(r.closedAt||r.quotedAt||String(r.createdAt||"").slice(0,10))+'</small></div>'+(key==="opportunities"?'<button class="btn" data-opp-edit="'+esc(r.id)+'">Edit opportunity</button>':key==="equipment"?'<button class="btn" data-edit-equipment="'+esc(r.id)+'">Review dates</button>':'<button class="btn" data-signal-company="'+esc(key==="companies"?r.id:r.companyId)+'">Open account</button>')+'</div>').join("");
 modal("Metric evidence",rows.length+" underlying record(s) · "+metric,body||'<p>No qualifying recorded evidence in this view.</p>','<button class="btn" data-close>Close</button>');
}
function openMatrixCell(cid,cat){
 const row=accountMatrix(state,today()).find(r=>r.company.id===cid),cell=row?.cells.find(c=>c.cat===cat);if(!row||!cell)return;
 const body='<p><b>'+esc(cat)+'</b> · '+esc(cell.label)+'</p>'+cell.opportunities.map(oid=>{const o=state.opportunities.find(x=>x.id===oid);return o?'<div class="signal-row"><div><b>'+esc(o.title||o.name)+'</b><small>'+esc(o.stage||o.status)+'</small></div><button class="btn" data-opp-edit="'+esc(oid)+'">Inspect deal</button></div>':"";}).join("")+cell.equipment.map(eid=>'<div class="signal-row"><span>Recorded equipment review</span><button class="btn" data-edit-equipment="'+esc(eid)+'">Review dates</button></div>').join("")+(cell.status==="unknown"?'<p class="muted">No verified evidence. Review the account before treating this category as a lead.</p>':"");
 modal("Account growth evidence",name(row.company),body,'<button class="btn" data-close>Close</button><button class="primary" data-signal-company="'+esc(cid)+'">Open account</button>');
}

function work(){
 const ps=state.companies.filter(c=>type(c)==="prospect").length,cs=state.companies.filter(c=>type(c)==="customer").length;
 const dueRank=t=>!t.dueDate?3:t.dueDate<today()?0:t.dueDate===today()?1:2,dueLabel=t=>dueRank(t)===0?"Overdue":dueRank(t)===1?"Due today":dueRank(t)===2?"Upcoming":"No date";
 const priorityRank=t=>({urgent:0,high:1,normal:2,medium:2,low:3}[String(t.priority||"normal").toLowerCase()]??2);
 const open=state.tasks.filter(t=>!doneTask(t)),filtered=open.filter(t=>workFilter==="all"||(workFilter==="due"&&dueRank(t)<2)||(workFilter==="upcoming"&&dueRank(t)===2)||(workFilter==="undated"&&dueRank(t)===3)).sort((a,b)=>dueRank(a)-dueRank(b)||priorityRank(a)-priorityRank(b)||String(a.dueDate||"9999-99-99").localeCompare(String(b.dueDate||"9999-99-99")));const pageSize=15,pages=Math.max(1,Math.ceil(filtered.length/pageSize));workPage=Math.min(workPage,pages-1);const ts=filtered.slice(workPage*pageSize,(workPage+1)*pageSize);
 const queueTools='<div class="toolbar work-queue-tools"><select id="work-filter" aria-label="Filter outstanding actions">'+[["all","All open ("+open.length+")"],["due","Overdue & today ("+open.filter(t=>dueRank(t)<2).length+")"],["upcoming","Upcoming ("+open.filter(t=>dueRank(t)===2).length+")"],["undated","No date ("+open.filter(t=>dueRank(t)===3).length+")"]].map(([k,label])=>'<option value="'+k+'"'+(workFilter===k?" selected":"")+'>'+label+'</option>').join("")+'</select><span class="muted">'+(filtered.length?workPage*pageSize+1:0)+'–'+Math.min((workPage+1)*pageSize,filtered.length)+' of '+filtered.length+'</span><button class="btn" data-work-page="-1" '+(!workPage?"disabled":"")+'>Previous</button><button class="btn" data-work-page="1" '+(workPage>=pages-1?"disabled":"")+'>Next</button></div>';
 const st=SALES_STAGES.filter(x=>!["Won","Lost","Deferred"].includes(x)),co=["#18afa9","#6689ed","#9478de","#e7ad41","#5aa6b5","#c67e55"],counts=st.map(x=>state.opportunities.filter(o=>String(o.stage||"Prospecting").toLowerCase()===x.toLowerCase()).length),maxCount=Math.max(1,...counts);
 const bars=st.map((x,i)=>'<div class="barrow"><div><b>'+x+'</b><span>'+counts[i]+' opportunities</span></div><div class="track"><div class="fill" style="width:'+Math.round(counts[i]/maxCount*100)+'%;background:'+co[i]+'"></div></div></div>').join("");
 const actions=ts.length?ts.map(t=>{const c=company(t.companyId),rank=dueRank(t),statusClass=rank===0?" overdue":rank===1?" due-today":"";return '<div class="priority"><span class="priorityicon">✓</span><div class="prioritytext"><b>'+esc(t.title||"Follow up")+'</b><small>'+esc(t.companyName||(c?name(c):"Unlinked task"))+' · '+esc(t.dueDate||"No date set")+'</small></div><span class="priority-state'+statusClass+'">'+dueLabel(t)+'</span><div class="priority-actions">'+'<button class="btn" data-task-reschedule="'+esc(t.id)+'">Reschedule</button>'+(t.companyId&&!t.calendarEvent?'<button class="btn" data-book-survey="'+esc(t.id)+'">Book survey</button>':"")+'<button class="btn primary" data-task-outcome="'+esc(t.id)+'">Record outcome</button><button class="btn" data-task-complete="'+esc(t.id)+'">Complete</button></div></div>';}).join(""):'<div class="empty"><div class="emptyicon">✓</div><b>No actions in this view</b><p>Choose another filter or add a follow-up.</p><button class="btn" id="quick-prospect">＋ Add prospect</button></div>';
 const recentProspects=state.companies.filter(c=>type(c)==="prospect").slice().sort((a,b)=>String(b.createdAt||b.updatedAt||"").localeCompare(String(a.createdAt||a.updatedAt||""))).slice(0,5);
 return heading(new Date().getHours()<12?"Good morning":new Date().getHours()<18?"Good afternoon":"Good evening","Your commercial priorities, customer relationships and next actions.")
 +'<div class="kpis">'+kpi("Prospects",ps,"Potential new customers","▦","#e5f6f3","#168f88")+kpi("Customers",cs,"Existing accounts","⌂","#e9effe","#5579d8")+kpi("Open opportunities",openOpportunityCount(),"Active sales requirements","◈","#f0eafe","#8b70db")+kpi("Actions outstanding",openTaskCount(),"Follow-ups and reminders","✓","#fff3df","#bd8629")+'</div>'
 +'<div class="dashgrid"><section class="panel"><div class="panelhead"><div><h2>Priority actions</h2><p>Overdue and due-today follow-ups first, then upcoming work.</p></div><a class="btn" href="/road.html">Road Mode</a></div><div class="panelbody">'+queueTools+actions+'</div></section>'
 +'<section class="panel"><div class="panelhead"><div><h2>Sales pipeline</h2><p>Opportunity volume by current stage</p></div><button class="btn" data-view="pipeline">View pipeline</button></div><div class="panelbody"><div class="bars">'+bars+'</div><div style="border-top:1px solid #edf1f5;margin-top:18px;padding-top:14px;display:flex;justify-content:space-between"><span class="muted">Estimated pipeline</span><b>'+money(state.opportunities.filter(o=>!closedOpportunity(o)).reduce((a,o)=>a+(Number(o.value)||0),0))+'</b></div></div></section></div>'
 +intelligencePanel()+'<section class="panel" style="margin-top:18px"><div class="panelhead"><div><h2>Recently added prospects</h2><p>Newest businesses entering your sales workspace.</p></div><button class="btn" data-view="crm">View prospects</button></div><div class="tablewrap">'+table(recentProspects)+'</div></section>';
}function crm(){if(selected)return detail();const items=state.companies.filter(c=>type(c)==="prospect"),tabs=[["prospects","Prospects",items.length],["contacts","Contacts",state.contacts.length],["sites","Sites",state.sites.length]],content=tab==="prospects"?table(items):tab==="contacts"?contacts(state.contacts):sites(state.sites);return heading("Prospecting","New businesses, speculative leads, contacts and early-stage follow-up.")+'<div class="toolbar"><div class="tabs">'+tabs.map(x=>'<button class="tab '+(tab===x[0]?"active":"")+'" data-tab="'+x[0]+'">'+x[1]+' ('+x[2]+')</button>').join("")+'</div><input id="filter" class="filter" placeholder="Filter this list…"></div><section class="panel"><div id="records" class="tablewrap">'+content+'</div></section>';}
function farming(){
 if(selected)return detail();
 const customers=state.companies.filter(c=>type(c)==="customer");
 const customerIds=new Set(customers.map(c=>c.id));
 const activeOpps=state.opportunities.filter(o=>customerIds.has(o.companyId)&&!closedOpportunity(o));
 const openTasks=state.tasks.filter(t=>customerIds.has(t.companyId)&&!["done","completed","closed"].includes(String(t.status||"").toLowerCase()));
 const totalValue=activeOpps.reduce((sum,o)=>sum+(Number(o.value)||0),0);
 const moneyFmt=n=>money(n);
 const rows=customers.map(c=>{
  const con=state.contacts.filter(x=>x.companyId===c.id);
  const main=con.find(x=>x.isPrimary)||con[0]||{};
  const eq=state.equipment.filter(x=>x.companyId===c.id);
  const opportunities=state.opportunities.filter(x=>x.companyId===c.id);
  const live=opportunities.filter(x=>!closedOpportunity(x));
  const tasks=state.tasks.filter(x=>x.companyId===c.id&&!["done","completed","closed"].includes(String(x.status||"").toLowerCase())).sort((a,b)=>String(a.dueDate||"9999-99-99").localeCompare(String(b.dueDate||"9999-99-99")));
  const loc=[c.town||c.location,c.postcode].filter(Boolean).join(" · ")||"Location not recorded";
  const fleet=eq.length?eq.slice(0,2).map(x=>[x.make,x.model].filter(Boolean).join(" ")).filter(Boolean).join(", ")+(eq.length>2?" +"+(eq.length-2):""):"Not recorded";
  const requirement=live.length?live.slice(0,2).map(x=>x.title||x.name||"Equipment requirement").join(" · ")+(live.length>2?" +"+(live.length-2):""):"No live requirement";
  const next=tasks[0];
  const stage=live.length?[...new Set(live.map(o=>o.stage||"Prospecting"))].join(" · "):(opportunities.length?"Won / closed":"Account care");
  const value=live.reduce((sum,x)=>sum+(Number(x.value)||0),0);
  const contact=[main.name,main.jobTitle].filter(Boolean).join(" · ")||main.email||main.phone||"Contact not recorded";
  const contactWays=[main.phone,main.email].filter(Boolean).join(" · ");
  const search=[name(c),loc,contact,contactWays,fleet,requirement,stage,next?.title].join(" ").toLowerCase();
  return '<tr class="farm-row" data-company="'+esc(c.id)+'" data-search="'+esc(search)+'"><td><div class="farm-account"><span class="farm-monogram">'+esc(name(c).split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase())+'</span><span><b>'+esc(name(c))+'</b><small>'+esc(c.industry||"Customer account")+'</small></span></div></td><td><b>'+esc(contact)+'</b><small>'+esc(contactWays||"")+'</small></td><td>'+esc(loc)+'</td><td>'+esc(fleet)+'</td><td><b>'+esc(requirement)+'</b><small>'+live.length+' live · '+opportunities.length+' total</small></td><td><span class="farm-stage">'+esc(stage)+'</span></td><td class="farm-value">'+(live.length?moneyFmt(value):"—")+'</td><td><b>'+esc(next?.title||"No action scheduled")+'</b><small>'+(next?.dueDate?esc(next.dueDate):"Set a next step")+'</small></td></tr>';
 }).join("");
 const demo=customers.length?"":'<tr class="farm-example"><td><div class="farm-example-label">EXAMPLE ONLY · NOT SAVED</div><div class="farm-account"><span class="farm-monogram">EI</span><span><b>Example Industrial Ltd</b><small>Illustrative customer account</small></span></div></td><td><b>Jamie Evans · Operations</b><small>Contact details appear here</small></td><td>South Wales</td><td>2 forklifts · 1 stacker</td><td><b>3T electric replacement</b><small>1 live requirement</small></td><td><span class="farm-stage">Quoted</span></td><td class="farm-value">£24,950</td><td><b>Call after demonstration</b><small>Illustrative next step</small></td></tr>';
 return heading("Accounts","Your existing customers, equipment, live requirements and next actions.",false)
 +'<div class="farm-toolbar"><div><span class="farm-live-dot"></span><b>LIVE CRM VIEW</b><span class="farm-sep">·</span>'+customers.length+' customer accounts</div><div class="farm-tools"><input id="farming-filter" class="farm-filter" placeholder="Find a customer, contact or machine…"><button class="btn" data-view="crm">Open CRM</button></div></div>'
 +'<div class="farm-stats"><div class="farm-stat"><span>Customer accounts</span><b>'+customers.length+'</b><small>Existing customers in CRM</small></div><div class="farm-stat"><span>Live requirements</span><b>'+activeOpps.length+'</b><small>Open customer opportunities</small></div><div class="farm-stat"><span>Estimated pipeline value</span><b>'+moneyFmt(totalValue)+'</b><small>Open customer opportunities only</small></div><div class="farm-stat"><span>Next actions</span><b>'+openTasks.length+'</b><small>Outstanding customer follow-ups</small></div></div>'
 +'<section class="farm-panel"><div class="farm-panelhead"><div><div class="farm-kicker">ACCOUNT PORTFOLIO</div><h2>Customer base</h2><p>One line per customer. Select an account to open its full record.</p></div><span class="farm-count">'+customers.length+' ACCOUNTS</span></div><div class="farm-table-wrap"><table class="farm-table" id="farming-table"><thead><tr><th>Customer / account</th><th>Main contact</th><th>Location</th><th>Equipment</th><th>What is in play?</th><th>Stage</th><th>Value</th><th>Next action</th></tr></thead><tbody>'+(rows||demo)+'</tbody></table></div><div class="farm-legend"><span><i class="farm-dot gold"></i> Live customer account</span><span><i class="farm-dot blue"></i> Open requirement</span><span>Click a real customer row to inspect contacts, equipment, sites, opportunities and activity history.</span></div></section>'
 +'<div id="matrix-host">'+renderAccountMatrix(state,today(),matrixFilter,matrixPage)+'</div>'+(!customers.length?'<p class="farm-note">This is a visual example only. Your real customer accounts will appear here automatically when customer records are added to the CRM. The sample row is not stored and is not included in the figures above.</p>':'');
}
function detail(){
 const c=company(selected);if(!c){selected="";return crm();}
 const con=state.contacts.filter(x=>x.companyId===selected),main=primaryContact(selected);
 const ts=state.tasks.filter(x=>x.companyId===selected&&!doneTask(x)).sort((a,b)=>String(a.dueDate||"9999-99-99").localeCompare(String(b.dueDate||"9999-99-99")));
 const acts=state.activities.filter(x=>x.companyId===selected).sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))).slice(0,20);
 const eqs=state.equipment.filter(x=>x.companyId===selected),ops=state.opportunities.filter(x=>x.companyId===selected),siteRows=state.sites.filter(x=>x.companyId===selected);
 const dateLabel=v=>{if(!v)return "Date not recorded";const d=new Date(v);return Number.isNaN(d.getTime())?String(v):d.toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"});};
 const contactBlock=con.map(x=>'<div class="detailrow contact-line"><b>'+esc(x.name||"Unnamed")+'</b> · '+esc(x.jobTitle||"")+' · '+esc(x.phone||"No telephone")+' · '+esc(x.email||"No email")+(x.isPrimary?' <span class="pill customer">Primary</span>':'')+'</div>').join("")||'<div class="detailrow">No contacts attached.</div>';
 const actionBlock=ts.map(x=>{const label=!x.dueDate?"No date":x.dueDate<today()?"Overdue":x.dueDate===today()?"Due today":"Upcoming",cls=x.dueDate&&x.dueDate<today()?" overdue":x.dueDate===today()?" due-today":"";return '<div class="detailrow detail-task-row"><div class="detail-task-info"><b>'+esc(x.title||"Follow-up")+'</b><small>'+esc(x.dueDate||"No date set")+' · '+esc(x.status||"Open")+'</small><span class="detail-task-state'+cls+'">'+label+'</span></div><button class="btn primary" data-task-complete="'+esc(x.id)+'">Complete</button></div>';}).join("")||'<div class="detailrow">No outstanding actions.</div>';
 const newestReview=acts.find(reviewable);const activityBlock=acts.map(x=>'<div class="detailrow"><b>'+esc(x.title||x.type||"Activity")+'</b> · '+esc(dateLabel(x.createdAt))+'<div class="muted">'+esc(x.description||x.notes||"")+'</div><a class="btn" href="/copilot.html?companyId='+encodeURIComponent(c.id)+'&activityId='+encodeURIComponent(x.id)+'">Prepare next steps with AI</a> <button class="btn" data-perf-key="activities" data-perf-evidence="'+esc(x.id)+'">Confirm contribution</button>'+(reviewable(x)?' <button class="btn" data-ai-capture="'+esc(x.id)+'">Prepare CRM updates</button>':x.aiReviewedAt?' <span class="muted">Reviewed</span>':"")+'</div>').join("")||'<div class="detailrow">No activity yet.</div>';
 const opportunityBlock=ops.map(x=>'<div class="detailrow opportunity-line"><b>'+esc(x.title||x.name||"Opportunity")+'</b> · '+esc(x.stage||x.status||"Prospecting")+' · '+money(x.value)+' estimated total · '+esc(priceLabel(x))+' quoted · '+esc(x.kind||"Equipment")+' <button class="btn" data-opp-edit="'+esc(x.id)+'">Edit</button><button class="btn" data-opp-quote="'+esc(x.id)+'">Draft quote</button>'+(!closedOpportunity(x)?' <button class="btn" data-survey-opportunity="'+esc(x.id)+'">Book survey</button>':"")+'</div>').join("")||'<div class="detailrow">No opportunities recorded.</div>';
 return heading(type(c)==="customer"?"Accounts":"Prospecting","Company 360 · contacts, fleet, sites, commercial activity and next actions.",false)
 +'<section class="panel detail"><div class="detail-actions"><button class="btn" id="back">← Back to '+(type(c)==="customer"?"Accounts":"Prospecting")+'</button><div class="detail-action-group">'+(type(c)==="prospect"?'<button class="btn" data-convert-company="'+esc(c.id)+'">Convert to customer</button>':'')+'<button class="btn" data-create="contact" data-context-company="'+esc(c.id)+'">＋ Add contact</button><button class="primary" data-edit-company="'+esc(c.id)+'">✎ Edit company</button></div></div>'
 +'<h2>'+esc(name(c))+'</h2><span class="pill '+type(c)+'">'+(type(c)==="customer"?"Customer":"Prospect")+'</span>'
 +'<div class="company-snapshot"><div><span>Fleet records</span><b>'+eqs.length+'</b></div><div><span>Sites</span><b>'+siteRows.length+'</b></div><div><span>Live opportunities</span><b>'+ops.filter(o=>!closedOpportunity(o)).length+'</b></div><div><span>Open actions</span><b>'+ts.length+'</b></div></div>'+'<div class="account-quick-actions"><a class="btn" href="/copilot.html?companyId='+encodeURIComponent(c.id)+'" target="_blank" rel="noopener">✦ AI Copilot</a><a class="btn" href="/email.html?companyId='+encodeURIComponent(c.id)+'" target="_blank" rel="noopener">✉ Email</a><a class="btn" href="/road.html?company='+encodeURIComponent(c.id)+'" target="_blank" rel="noopener">⌖ Road Mode</a><button class="btn" data-log-interaction>＋ Log interaction</button><button class="btn" data-perf-key="companies" data-perf-evidence="'+esc(c.id)+'">Confirm source credit</button>'+(newestReview?'<button class="primary" data-ai-capture="'+esc(newestReview.id)+'">Prepare updates from latest note</button>':"")+'<button class="btn" data-create="task" data-context-company="'+esc(c.id)+'">＋ Follow-up</button><button class="btn" data-create="equipment" data-context-company="'+esc(c.id)+'">＋ Record equipment</button><button class="btn" data-create="site" data-context-company="'+esc(c.id)+'">＋ Add site</button></div>'
 +'<div class="detailsection"><h3>Company details</h3><div class="detailrow">'+esc([c.address,c.town||c.location,c.postcode].filter(Boolean).join(", ")||"Address not recorded")+'</div><div class="detailrow">Website: '+esc(c.website||"—")+' · Industry: '+esc(c.industry||"—")+' · Source: '+esc(c.source||"—")+'</div><div class="detailrow"><b>Main contact:</b> '+esc(main?.name||"Not recorded")+' · '+esc(main?.jobTitle||"")+' · '+esc(main?.phone||"No telephone")+' · '+esc(main?.email||"No email")+'</div></div>'
 +'<div class="detailsection"><h3>Contacts · '+con.length+'</h3>'+contactBlock+'</div>'
 +'<div class="detailsection"><h3>Equipment · '+eqs.length+'</h3>'+(eqs.map(x=>'<div class="detailrow">'+esc([x.make,x.model].filter(Boolean).join(" ")||"Equipment record")+(x.serial?" · Serial "+esc(x.serial):"")+(x.hours?" · "+esc(x.hours)+" hours":"")+(x.siteName?" · "+esc(x.siteName):"")+(x.status==="reported"?" · Reported fleet":"")+(x.contractEndDate?" · Contract ends "+esc(x.contractEndDate):"")+(x.serviceDueDate?" · Service "+esc(x.serviceDueDate):"")+(x.trainingReviewDate?" · Training review "+esc(x.trainingReviewDate):"")+' <button class="btn" data-edit-equipment="'+esc(x.id)+'">Edit / review dates</button></div>').join("")||'<div class="detailrow">No equipment linked.</div>')+'</div>'
 +'<div class="detailsection"><div class="detail-section-heading"><h3>Opportunities · '+ops.length+'</h3><button class="btn" data-create="opportunity" data-context-company="'+esc(c.id)+'">＋ Add opportunity</button></div>'+opportunityBlock+'</div>'
 +'<div class="detailsection"><h3>Sites · '+siteRows.length+'</h3>'+(siteRows.map(x=>'<div class="detailrow">'+esc(x.name||"Site")+(x.address?" · "+esc(x.address):"")+(x.postcode?" · "+esc(x.postcode):"")+'</div>').join("")||'<div class="detailrow">No sites linked.</div>')+'</div>'
 +'<div class="detailsection"><h3>Outstanding actions · '+ts.length+'</h3>'+actionBlock+'</div>'
 +'<div class="detailsection"><h3>Recent activity · '+acts.length+'</h3>'+activityBlock+'</div></section>';
}function pipeline(){
 const stages=SALES_STAGES,open=state.opportunities.filter(o=>!closedOpportunity(o)),total=open.reduce((a,o)=>a+(Number(o.value)||0),0);
 return heading("Sales Pipeline","Every equipment requirement from first qualification to the final decision.")
 +'<div class="toolbar"><span class="muted">'+open.length+' open opportunities · '+money(total)+' open pipeline value · '+state.opportunities.length+' total records</span><button class="primary" data-create="opportunity">＋ New opportunity</button></div>'
 +'<div class="columns pipeline-columns">'+stages.map(stage=>{
  const rows=state.opportunities.filter(o=>stageLabel(o)===stage);
  return '<section class="column"><h3>'+stage+' <span>'+rows.length+'</span></h3>'+(rows.map(o=>{
   const c=company(o.companyId),value=Number(o.value)||0;
   return '<article class="opp"><b>'+esc(o.title||o.name||"Opportunity")+'</b><small>'+esc(c?name(c):o.companyName||"Unlinked company")+'</small><strong>'+money(value)+'</strong><small>Estimated total · '+esc(priceLabel(o))+' quoted</small><small>'+esc(o.kind||"Equipment")+(o.model?" · "+esc(o.model):"")+(o.quantity?" · Qty "+esc(o.quantity):"")+'</small>'+dealHealth(o,today()).slice(0,3).map(s=>'<small class="deal-health">'+esc(s)+'</small>').join("")+'<div class="opp-controls"><select data-opp-stage="'+esc(o.id)+'">'+stages.map(s=>'<option value="'+esc(s)+'"'+(s===stageLabel(o)?" selected":"")+'>'+s+'</option>').join("")+'</select><button class="btn" data-opp-edit="'+esc(o.id)+'">Edit</button><button class="btn" data-opp-quote="'+esc(o.id)+'">Quote</button></div></article>';
  }).join("")||'<div class="muted">No opportunities</div>')+'</section>';
 }).join("")+'</div>';
}
function equipment(){return heading("Equipment","Equipment records linked to customers, sites and sales activity.")+'<div class="toolbar"><span class="muted">'+state.equipment.length+' equipment records</span><button class="primary" data-create="equipment">＋ Add equipment</button></div>'+(state.equipment.length?'<div class="equipmentgrid">'+state.equipment.map(e=>'<div class="equipmentcard"><span>▤</span><h3>'+esc([e.make,e.model].filter(Boolean).join(" ")||"Equipment record")+'</h3><p>'+esc(e.companyName||"No customer linked")+'</p><p>Serial: '+esc(e.serial||e.serialNumber||"Not recorded")+'</p>'+(e.status==="reported"?'<p>Reported fleet description</p>':'')+'<button class="btn" data-edit-equipment="'+esc(e.id)+'">Edit / review dates</button></div>').join("")+'</div>':'<section class="panel"><div class="empty"><b>No equipment recorded yet</b><p>Add machines and link them to customer records.</p><button class="btn" data-create="equipment">＋ Add equipment</button></div></section>');}
function settings(){return heading("Settings","Workspace preferences, data portability and system status.",false)+'<div class="settingsgrid"><section class="panel"><div class="panelhead"><h2>Workspace settings</h2></div><div class="panelbody"><div class="field"><label>Sales territory</label><input id="territory" value="'+esc(state.settings.territory)+'"></div><button class="primary" id="save-settings">Save settings</button></div></section><section class="panel"><div class="panelhead"><h2>Data portability</h2></div><div class="panelbody"><p class="muted">Export CRM records or restore a previous JSON backup.</p><button class="btn" id="export">↓ Export CRM data</button><div class="field" style="margin-top:15px"><label>Import backup</label><input type="file" id="import" accept="application/json"></div></div></section><section class="panel"><div class="panelhead"><h2>Application status</h2></div><div class="panelbody"><div class="detailrow">Version: <b>0.15 · Commercial Intelligence Centre</b></div><div class="detailrow">Cloud storage: <b>Private cloud storage · save status shown above</b></div><div class="detailrow">Email sending: <b>Intentionally suspended</b></div><div class="detailrow">AI assistant: <b>Groq free tier · no paid fallback</b></div></div></section></div>';}

function calKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function calParse(key){const a=String(key||"").split("-").map(Number);return new Date(a[0],(a[1]||1)-1,a[2]||1);}
function calLabel(key){if(!key)return "No date";return calParse(key).toLocaleDateString("en-GB",{day:"numeric",month:"short"});}
function calBusinessDay(key,amount){const d=calParse(key);let n=0;while(n<amount){d.setDate(d.getDate()+1);if(d.getDay()!==0&&d.getDay()!==6)n++;}return calKey(d);}
function calType(t){return t?.eventType||t?.category||(t?.calendarEvent?"other":"follow-up");}
function calTypeLabel(type){return ({"site-survey":"Site survey","part-ex-valuation":"Part-ex valuation","prospecting-day":"New business day","customer-visit":"Customer visit","training":"Training","other":"Other appointment","follow-up":"Follow-up","call":"Phone call","quotation":"Quotation"}[type]||"Follow-up");}
function calEventsFor(key){return state.tasks.filter(t=>String(t.dueDate||"")===key).sort((a,b)=>String(a.startTime||"").localeCompare(String(b.startTime||"")));}
function calendar(){
 const y=calendarMonth.getFullYear(),m=calendarMonth.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,days=new Date(y,m+1,0).getDate(),cells=Math.ceil((offset+days)/7)*7;
 const monthName=calendarMonth.toLocaleDateString("en-GB",{month:"long",year:"numeric"});
 const monthPrefix=y+"-"+String(m+1).padStart(2,"0");
 const monthTasks=state.tasks.filter(t=>String(t.dueDate||"").startsWith(monthPrefix));
 const counts=["site-survey","part-ex-valuation","prospecting-day","customer-visit"].map(k=>monthTasks.filter(t=>calType(t)===k).length);
 const stats=[["Site surveys",counts[0]],["Part-ex valuations",counts[1]],["Prospecting days",counts[2]],["Customer visits",counts[3]]];
 let cellsHtml="";
 for(let n=0;n<cells;n++){
  const dayNumber=n-offset+1,d=new Date(y,m,dayNumber),key=calKey(d),inMonth=d.getMonth()===m,events=calEventsFor(key),todayFlag=key===today();
  const visible=events.slice(0,3).map(t=>{
   const type=calType(t),done=["done","completed","closed"].includes(String(t.status||"").toLowerCase());
   const time=t.allDay?"All day":t.startTime||"";
   return '<button class="cal-event '+esc(type.replace(/[^a-z-]/g,""))+(done?" is-done":"")+'" data-cal-open="'+esc(t.id)+'" title="'+esc((time?time+" · ":"")+t.title)+'"><span>'+esc(time?time+" ":"")+'</span>'+esc(t.title||calTypeLabel(type))+'</button>';
  }).join("");
  const more=events.length>3?'<button class="cal-more" data-cal-more="'+key+'">+'+(events.length-3)+' more</button>':"";
  cellsHtml+='<div class="cal-day '+(!inMonth?"outside":"")+(todayFlag?" is-today":"")+'"><div class="cal-dayhead"><b>'+d.getDate()+'</b><button class="cal-add" data-cal-add="'+key+'" title="Add booking">+</button></div><div class="cal-dayevents">'+visible+more+'</div></div>';
 }
 return heading("Sales Calendar","Plan the month. Book site surveys, part-ex valuations, customer visits and protected prospecting days.",false)
 +'<div class="cal-stats">'+stats.map(s=>'<div class="cal-stat"><b>'+s[1]+'</b><span>'+s[0]+'</span></div>').join("")+'</div>'
 +'<section class="panel calendar-panel"><div class="cal-toolbar"><div><h2>'+monthName+'</h2><p>Appointments and CRM follow-ups in one calendar</p></div><div class="cal-controls"><button class="btn" data-cal-today>Today</button><button class="btn" data-cal-prev aria-label="Previous month">‹</button><button class="btn" data-cal-next aria-label="Next month">›</button><button class="primary" data-cal-new="'+calKey(new Date())+'">＋ Add booking</button></div></div>'
 +'<div class="cal-legend"><span class="site-survey">Site survey</span><span class="part-ex-valuation">Part-ex valuation</span><span class="prospecting-day">New business day</span><span class="customer-visit">Customer visit</span><span class="training">Training</span><span class="follow-up">Follow-up / phone</span></div>'
 +'<div class="cal-grid"><div class="cal-weekdays">'+["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(x=>'<div>'+x+'</div>').join("")+'</div><div class="cal-month">'+cellsHtml+'</div></div>'
 +'<div class="cal-foot"><span>Appointments are stored in the existing CRM tasks, so they also appear in My Work and Road Mode.</span><span>'+monthTasks.length+' scheduled items this month</span></div></section>';
}
function calendarModal(dateKey,editId="",sourceTaskId="",contextCompany="",contextOpportunity=""){
 const editing=editId?state.tasks.find(t=>t.id===editId):null;calendarEditId=editing?.id||"";calendarSourceTaskId=sourceTaskId;calendarContextCompany=contextCompany||selected;calendarContextOpportunity=contextOpportunity;const sourceTask=state.tasks.find(t=>t.id===sourceTaskId&&!doneTask(t));
 const when=editing?.dueDate||dateKey||calKey(new Date()),typeValue=editing?.eventType||calType(editing||{}),companyOptions=state.companies.slice().sort((a,b)=>name(a).localeCompare(name(b))).map(c=>'<option value="'+esc(c.id)+'"'+((editing?.companyId||sourceTask?.companyId||calendarContextCompany)===c.id?" selected":"")+'>'+esc(name(c))+'</option>').join("");
 const types=[["site-survey","Site survey"],["part-ex-valuation","Part-ex valuation"],["prospecting-day","New business prospecting day"],["customer-visit","Customer visit"],["training","Training"],["other","Other appointment"]];
 const body='<div class="field"><label>Booking type</label><select id="cal-type">'+types.map(x=>'<option value="'+x[0]+'"'+((sourceTaskId||contextOpportunity?"site-survey":typeValue)===x[0]?" selected":"")+'>'+x[1]+'</option>').join("")+'</select></div>'
 +'<div class="field"><label>Title / purpose *</label><input id="cal-title" value="'+esc(editing?.title||(sourceTaskId||contextOpportunity?"Site survey":""))+'" placeholder="e.g. Site survey · 3T electric replacement"></div>'
 +'<div class="field"><label>Related customer or prospect</label><select id="cal-company"><option value="">No company linked · e.g. prospecting day</option>'+companyOptions+'</select></div>'
 +'<div class="field"><label>Related opportunity (optional)</label><select id="cal-opportunity"></select></div><div class="field"><label>Replace an outstanding action with this booking (optional)</label><select id="cal-source-task"></select><small class="muted">The selected reminder will be completed when the booking saves. Other actions are unchanged.</small></div>'
 +'<div class="field"><label>Date *</label><input id="cal-date" type="date" value="'+esc(when)+'"></div>'
 +'<div class="field"><label class="cal-check-label"><input id="cal-allday" type="checkbox" '+(editing?.allDay?"checked":"")+'> All-day booking</label></div>'
 +'<div class="cal-time-grid"><div class="field"><label>Start time</label><input id="cal-start" type="time" value="'+esc(editing?.startTime||"09:00")+'"></div><div class="field"><label>Finish time</label><input id="cal-end" type="time" value="'+esc(editing?.endTime||"12:00")+'"></div></div>'
 +'<div class="field"><label>Location / site address</label><input id="cal-location" value="'+esc(editing?.location||"")+'" placeholder="Customer depot, industrial estate or town"></div>'
 +'<div class="field"><label>Preparation notes</label><textarea id="cal-notes">'+esc(editing?.notes||"")+'</textarea></div>'
 +'<p class="muted cal-hint">Site surveys, valuations and customer visits should be linked to a company. Prospecting days can be left unlinked and booked as all-day work.</p>';
 modal(editing?"Edit calendar booking":"Add to sales calendar",editing?"Change the booking date, time or details.":"Create a booking in the shared CRM calendar.",body,'<button class="btn" data-close>Cancel</button><button class="primary" data-cal-save>'+(editing?"Save changes":"Save booking")+'</button>');
 let autoTitle=editing?.title||(sourceTaskId||contextOpportunity?"Site survey":"");const refreshLinks=()=>{const cid=$("#cal-company").value,op=$("#cal-opportunity"),task=$("#cal-source-task"),oldOp=op.value||editing?.opportunityId||calendarContextOpportunity||sourceTask?.opportunityId||"",oldTask=task.value||calendarSourceTaskId;const deals=state.opportunities.filter(o=>o.companyId===cid&&!closedOpportunity(o));op.innerHTML='<option value="">Choose later / no opportunity</option>'+deals.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.title||o.name)+'</option>').join("");op.value=deals.some(o=>o.id===oldOp)?oldOp:"";const available=state.tasks.filter(t=>cid&&t.companyId===cid&&!doneTask(t)&&!t.calendarEvent&&t.id!==calendarEditId);task.innerHTML='<option value="">Keep all existing actions open</option>'+available.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.title||"Follow-up")+'</option>').join("");task.value=available.some(t=>t.id===oldTask)?oldTask:"";};refreshLinks();$("#cal-company").addEventListener("change",()=>{calendarSourceTaskId="";calendarContextOpportunity="";refreshLinks();});
 const defaults={"site-survey":"Site survey","part-ex-valuation":"Part-ex valuation","prospecting-day":"New business prospecting day","customer-visit":"Customer visit","training":"Training","other":"Other appointment"};
 $("#cal-type").addEventListener("change",()=>{if(!$("#cal-title").value||$("#cal-title").value===autoTitle){autoTitle=defaults[$("#cal-type").value]||"Other appointment";$("#cal-title").value=autoTitle;}$("#cal-allday").checked=$("#cal-type").value==="prospecting-day";});
}
async function saveCalendarEvent(){
 const value=id=>$("#"+id)?.value?.trim()||"",type=value("cal-type"),title=value("cal-title"),due=value("cal-date"),cid=value("cal-company"),c=company(cid),allDay=$("#cal-allday").checked;
 if(!title)return toast("Give this booking a title or purpose.");if(!due)return toast("Choose a booking date.");
 if(["site-survey","part-ex-valuation","customer-visit"].includes(type)&&!c)return toast("Link this booking to the relevant customer or prospect.");
 const isAllDay=allDay||type==="prospecting-day",start=isAllDay?"":value("cal-start"),end=isAllDay?"":value("cal-end");
 if(!isAllDay&&start&&end&&end<=start)return toast("The finish time must be later than the start time.");
 const oppId=value("cal-opportunity"),sourceId=value("cal-source-task"),opp=oppId?state.opportunities.find(o=>o.id===oppId&&o.companyId===cid&&!closedOpportunity(o)):null,source=sourceId?state.tasks.find(t=>t.id===sourceId&&t.companyId===cid&&!doneTask(t)&&!t.calendarEvent):null;if(oppId&&!opp)return toast("Choose an open opportunity belonging to this company.");if(sourceId&&!source)return toast("Choose an open reminder belonging to this company.");if(source?.opportunityId&&oppId&&source.opportunityId!==oppId)return toast("The reminder belongs to a different opportunity.");const before=calendarEditId?JSON.parse(JSON.stringify(state.tasks.find(t=>t.id===calendarEditId)||{})):null;
 let item=calendarEditId?state.tasks.find(t=>t.id===calendarEditId):null;
 if(!item){item={id:id(),status:"open",createdAt:new Date().toISOString(),source:"FSI Calendar"};state.tasks.unshift(item);}
 Object.assign(item,{title,companyId:cid,companyName:c?name(c):"",dueDate:due,type:"appointment",category:"appointment",eventType:type,calendarEvent:true,allDay:isAllDay,startTime:start,endTime:end,location:value("cal-location"),notes:value("cal-notes"),opportunityId:oppId||source?.opportunityId||"",updatedAt:new Date().toISOString()});if(source){const now=new Date().toISOString();source.status="completed";source.completedAt=now;source.updatedAt=now;source.replacedByTaskId=item.id;item.replacesTaskId=source.id;}
 const ok=await save();if(ok){calendarEditId="";close();calendarMonth=new Date(calParse(due).getFullYear(),calParse(due).getMonth(),1);render();toast(before?"Calendar booking updated.":source?"Booking saved; selected reminder completed.":"Booking saved to the shared CRM calendar.");}
 else{if(before)Object.assign(item,before);else state.tasks=state.tasks.filter(x=>x!==item);toast("Booking was not saved. Previous state restored.");}
}
function openCalendarEvent(idValue){
 const item=state.tasks.find(t=>t.id===idValue);if(!item)return;
 const type=calType(item),c=company(item.companyId),done=["done","completed","closed"].includes(String(item.status||"").toLowerCase());
 const detail='<div class="cal-detail"><span class="cal-category '+esc(type.replace(/[^a-z-]/g,""))+'">'+esc(calTypeLabel(type))+'</span><h3>'+esc(item.title||"Calendar item")+'</h3><p><b>Date:</b> '+esc(calLabel(item.dueDate))+(item.allDay?" · All day":(item.startTime?" · "+esc(item.startTime):"")+(item.endTime?" to "+esc(item.endTime):""))+'</p>'
 +(c?'<p><b>Company:</b> '+esc(name(c))+'</p>':"")+(item.location?'<p><b>Location:</b> '+esc(item.location)+'</p>':"")+(item.notes?'<p><b>Notes:</b> '+esc(item.notes)+'</p>':"")
 +(item.surveyActivityId?'<p class="cal-saved">Survey findings are saved against this customer.</p>':"")
 +'</div>';
 let foot='<button class="btn" data-close>Close</button>';if(item.calendarEvent)foot+='<button class="btn" data-cal-edit="'+esc(item.id)+'">Edit booking</button>';
 if(type==="site-survey"&&!item.surveyActivityId)foot+='<button class="primary" data-cal-survey="'+esc(item.id)+'">Record survey findings</button>';
 if(type==="part-ex-valuation"&&!item.valuationActivityId)foot+='<button class="primary" data-cal-valuation="'+esc(item.id)+'">Record valuation</button>';
 if(!done)foot+='<button class="btn" data-cal-complete="'+esc(item.id)+'">Mark complete</button>';
 foot+='<button class="btn danger" data-cal-delete="'+esc(item.id)+'">Delete</button>';
 modal("Calendar booking",done?"This booking is marked complete.":"Review this booking and record the outcome.",detail,foot);
}
async function openCalendarDay(key){
 const events=calEventsFor(key),body=events.map(t=>'<button class="cal-day-list-item" data-cal-open="'+esc(t.id)+'"><b>'+esc(t.title||calTypeLabel(calType(t)))+'</b><small>'+esc(calTypeLabel(calType(t)))+' · '+esc(t.allDay?"All day":t.startTime||"Time not set")+'</small></button>').join("")||'<p class="muted">No bookings on this date.</p>';
 modal("All bookings · "+calLabel(key),events.length+" calendar items",'<div class="cal-day-list">'+body+'</div>','<button class="btn" data-close>Close</button>');
}
async function completeCalendarEvent(idValue){
 const item=state.tasks.find(t=>t.id===idValue);if(!item)return;
 const before=JSON.parse(JSON.stringify(item));item.status="completed";item.completedAt=new Date().toISOString();
 if(await save()){close();render();toast("Calendar item marked complete.");}else{Object.assign(item,before);toast("Could not save the completion. Please retry.");}
}
async function deleteCalendarEvent(idValue){
 if(!confirm("Delete this calendar item?"))return;
 const before=state.tasks.slice();state.tasks=state.tasks.filter(t=>t.id!==idValue);
 if(await save()){close();render();toast("Calendar item deleted.");}else{state.tasks=before;toast("Could not delete this item.");}
}
function surveyModal(eventId){
 const item=state.tasks.find(t=>t.id===eventId),c=item&&company(item.companyId);if(!item||!c||item.surveyActivityId)return toast("Survey already recorded or booking unavailable.");const deals=state.opportunities.filter(o=>o.companyId===c.id&&!closedOpportunity(o)),initial=deals.some(o=>o.id===item.opportunityId)?item.opportunityId:deals.length===1?deals[0].id:deals.length===0?"new":"";
 const body='<div class="survey-context"><b>'+esc(name(c))+'</b><span>'+esc(item.title)+' · '+esc(calLabel(item.dueDate))+'</span></div>'
 +'<div class="field"><label>Which commercial requirement is this survey for?</label><select id="sv-opportunity"><option value="">Choose the requirement</option>'+deals.map(o=>'<option value="'+esc(o.id)+'"'+(initial===o.id?' selected':'')+'>'+esc(o.title||o.name)+' · '+esc(o.stage)+'</option>').join('')+'<option value="new" '+(initial==='new'?'selected':'')+'>Create a genuinely new opportunity</option></select><small class="muted">Choose an existing requirement whenever possible. Existing quotes and commercial terms will be preserved.</small></div>'+roleInput('sv-','performed-role','Who performed the survey?')
 +'<div class="survey-grid"><div class="field"><label>Application / area of use</label><input id="sv-application" placeholder="e.g. Palletised goods, loading bays, racking"></div><div class="field"><label>Typical / maximum load</label><input id="sv-load" placeholder="e.g. 2,000 kg"></div><div class="field"><label>Required lift height</label><input id="sv-height" placeholder="e.g. 5.5 metres"></div><div class="field"><label>Operating pattern</label><input id="sv-shifts" placeholder="e.g. Two shifts, 8 hours each"></div><div class="field"><label>Aisle width / operating space</label><input id="sv-aisle" placeholder="Measurements or unknown"></div><div class="field"><label>Existing fleet / machines</label><input id="sv-fleet" placeholder="Make, model, age and quantities"></div><div class="field"><label>Attachments / special requirements</label><input id="sv-attachments" placeholder="Sideshift, clamps, fork extensions…"></div><div class="field"><label>Power / fuel preference</label><input id="sv-power" placeholder="Electric, LPG, diesel, lithium…"></div><div class="field"><label>Charging / refuelling arrangements</label><input id="sv-charging" placeholder="Charging area, opportunity charging, unknown"></div><div class="field"><label>Floor / site conditions</label><input id="sv-floor" placeholder="Indoor/outdoor, gradients, surface"></div></div>'
 +'<div class="field"><label>Other findings, constraints and customer priorities</label><textarea id="sv-notes" rows="4" placeholder="What matters to the customer? Record measurements still to verify, safety issues, timings and decision process."></textarea></div>'
 +'<div class="field"><label>Indicative opportunity value (£, optional)</label><input id="sv-value" type="number" min="0" step="100" placeholder="Leave blank if not yet known"></div>'
 +'<p class="muted cal-hint">FSI will save the survey against the company, update the selected opportunity (or create a new one) and retain or add a linked quotation-preparation task. AI Copilot can then structure the findings and help with equipment matching and quotation checks.</p>';
 modal("Record site survey","Capture the operating requirements before preparing a quotation.",body,'<button class="btn" data-close>Cancel</button><button class="primary" data-save-survey="'+esc(eventId)+'">Save survey & update opportunity</button>');
}
async function saveSurvey(eventId){
 const item=state.tasks.find(t=>t.id===eventId),c=item&&company(item.companyId);if(!item||!c||item.surveyActivityId)return toast("Survey already recorded or booking unavailable.");
 const val=k=>$("#"+k)?.value?.trim()||"",choice=val("sv-opportunity"),existing=choice&&choice!=="new"?state.opportunities.find(o=>o.id===choice&&o.companyId===c.id&&!closedOpportunity(o)):null;
 if(!choice||choice!=="new"&&!existing)return toast("Select the existing requirement or explicitly create a new one.");
 if(choice==="new"&&state.opportunities.some(o=>o.companyId===c.id&&!closedOpportunity(o))&&!confirm("Create a separate requirement rather than update an existing open opportunity?"))return;
 const requirements={application:val("sv-application"),load:val("sv-load"),liftHeight:val("sv-height"),shifts:val("sv-shifts"),aisleWidth:val("sv-aisle"),existingFleet:val("sv-fleet"),attachments:val("sv-attachments"),power:val("sv-power"),charging:val("sv-charging"),floor:val("sv-floor"),notes:val("sv-notes")};
 const lines=Object.entries(requirements).filter(([,v])=>v).map(([k,v])=>k.replace(/[A-Z]/g,m=>" "+m.toLowerCase())+": "+v);
 if(!lines.length)return toast("Add at least one survey finding before saving.");
 const entered=val("sv-value"),amount=entered===""?null:Number(entered);if(amount!==null&&(!Number.isFinite(amount)||amount<0))return toast("Enter a valid indicative total or leave it blank.");
 const summary=lines.join("\n"),now=new Date().toISOString(),activityId=id(),oppId=existing?.id||id(),taskId=id(),performedRole=val("sv-performed-role")||"unknown";
 const activity={id:activityId,companyId:c.id,companyName:name(c),opportunityId:oppId,type:"site-survey",title:"Site survey findings",description:summary,notes:summary,requirements,appointmentId:item.id,performedRole,createdAt:now,source:"FSI Calendar"};
 state.activities.unshift(activity);
 item.status="completed";item.completedAt=now;item.updatedAt=now;item.surveyActivityId=activityId;item.opportunityId=oppId;
 const opp=existing||{id:oppId,title:"Equipment requirement · "+name(c),name:"Equipment requirement · "+name(c),companyId:c.id,companyName:name(c),stage:"Qualified",status:"open",source:"Site survey",createdAt:now,stageChangedAt:now};
 if(!existing)state.opportunities.unshift(opp);
 if(stageLabel(opp)==="Prospecting"){opp.stage="Qualified";opp.stageChangedAt=now;}
 if(!opp.qualifiedAt)opp.qualifiedAt=today();
 if(amount!==null){opp.value=amount;opp.estimateKnown=true;}
 Object.assign(opp,{surveyActivityId:activityId,surveyNotes:summary,requirements:{...(opp.requirements||{}),...Object.fromEntries(Object.entries(requirements).filter(([,v])=>v))},updatedAt:now});
 const prior=state.tasks.find(t=>t.companyId===c.id&&t.opportunityId===oppId&&!doneTask(t)&&t.type==="quotation");
 const needsQuote=!["Quoted","Negotiation"].includes(stageLabel(opp));
 if(needsQuote&&!prior)state.tasks.unshift({id:taskId,title:"Prepare quotation · "+name(c),companyId:c.id,companyName:name(c),opportunityId:oppId,type:"quotation",category:"follow-up",dueDate:calBusinessDay(item.dueDate||today(),1),status:"open",notes:"Prepare a quotation using the site survey findings. Review equipment fit, specification, availability and commercial terms.",source:"Site survey",surveyActivityId:activityId,createdAt:now});
 const ok=await save();
 if(!ok){toast("Survey could not be saved. No CRM changes were confirmed.");return;}
 close();calendarMonth=new Date(calParse(item.dueDate).getFullYear(),calParse(item.dueDate).getMonth(),1);render();
 const copilotUrl="/copilot.html?companyId="+encodeURIComponent(c.id)+"#fsi-survey="+encodeURIComponent(JSON.stringify({notes:summary}));
 modal(existing?"Survey saved · opportunity updated":"Survey saved · opportunity created","The findings are attached to "+name(c)+".",'<div class="survey-success"><b>Next step: review the same opportunity</b><p>'+ (needsQuote?(prior?"Existing quotation reminder retained.":"One linked quotation-preparation task added."):"Existing quoted or negotiation stage retained; no new quotation task created.")+'</p><button class="primary" data-opp-edit="'+esc(oppId)+'">Open opportunity</button> <a class="btn" href="'+copilotUrl+'" target="_blank" rel="noopener">Review survey with AI</a></div>','<button class="primary" data-close>Done</button>');
}
function valuationModal(eventId){
 const item=state.tasks.find(t=>t.id===eventId),c=item&&company(item.companyId);if(!item||!c)return;
 const body='<div class="survey-context"><b>'+esc(name(c))+'</b><span>'+esc(item.title)+' · '+esc(calLabel(item.dueDate))+'</span></div>'
 +'<div class="survey-grid"><div class="field"><label>Manufacturer</label><input id="val-make" placeholder="e.g. Toyota"></div><div class="field"><label>Model</label><input id="val-model" placeholder="e.g. 8FBEKT"></div><div class="field"><label>Year</label><input id="val-year" type="number" min="1980" max="2100" placeholder="Year"></div><div class="field"><label>Serial number</label><input id="val-serial" placeholder="Serial / chassis number"></div><div class="field"><label>Hours</label><input id="val-hours" type="number" min="0" placeholder="Hour meter reading"></div><div class="field"><label>Indicative part-ex value (£)</label><input id="val-value" type="number" min="0" step="100" placeholder="Estimated value"></div></div>'
 +'<div class="field"><label>Condition / known defects</label><textarea id="val-condition" rows="3" placeholder="Tyres, battery, mast, forks, damage, service history…"></textarea></div>'
 +'<div class="field"><label>Valuation notes / photographs to obtain</label><textarea id="val-notes" rows="3" placeholder="Any follow-up information required before a firm valuation."></textarea></div>';
 modal("Record part-ex valuation","Capture the truck details and your indicative assessment.",body,'<button class="btn" data-close>Cancel</button><button class="primary" data-save-valuation="'+esc(eventId)+'">Save valuation</button>');
}
async function saveValuation(eventId){
 const item=state.tasks.find(t=>t.id===eventId),c=item&&company(item.companyId);if(!item||!c)return;
 const v=idValue=>$("#"+idValue)?.value?.trim()||"";
 const valuation={make:v("val-make"),model:v("val-model"),year:v("val-year"),serial:v("val-serial"),hours:v("val-hours"),value:Number(v("val-value"))||0,condition:v("val-condition"),notes:v("val-notes")};
 if(!valuation.make&&!valuation.model&&!valuation.serial)return toast("Enter at least the truck make, model or serial number.");
 const before=JSON.parse(JSON.stringify(state)),now=new Date().toISOString(),activityId=id();
 const description="Part-ex valuation · "+[valuation.make,valuation.model,valuation.serial].filter(Boolean).join(" ")+" · "+(valuation.value?"Indicative £"+valuation.value:"Value not entered");
 state.activities.unshift({id:activityId,companyId:c.id,companyName:name(c),type:"part-ex-valuation",title:"Part-ex valuation",description,valuation,appointmentId:item.id,createdAt:now,source:"FSI Calendar"});
 item.status="completed";item.completedAt=now;item.valuationActivityId=activityId;
 const ok=await save();if(!ok){state=before;toast("Valuation could not be saved.");return;}
 close();render();toast("Part-ex valuation saved to the customer activity history.");
}

function globalSearch(q){
 const raw=q.trim().toLowerCase(),box=$("#global-search-results");if(!box)return;if(raw.length<2){box.hidden=true;box.innerHTML="";return;}
 const results=[],push=(label,detail,cid,view="crm")=>{if(cid)results.push({label,detail,cid,view});};
 for(const c of state.companies){if([name(c),c.town,c.location,c.postcode,c.address,c.website,c.industry].join(" ").toLowerCase().includes(raw))push(name(c),(type(c)==="customer"?"Customer":"Prospect")+" · "+[c.town||c.location,c.postcode].filter(Boolean).join(" "),c.id,type(c)==="customer"?"farming":"crm");}
 for(const ct of state.contacts){const co=company(ct.companyId);if([ct.name,ct.jobTitle,ct.email,ct.phone,ct.companyName].join(" ").toLowerCase().includes(raw))push(ct.name||"Contact",[(co?name(co):ct.companyName||"Unlinked company"),ct.jobTitle,ct.phone,ct.email].filter(Boolean).join(" · "),ct.companyId,co&&type(co)==="customer"?"farming":"crm");}
 for(const o of state.opportunities){const co=company(o.companyId);if([o.title,o.name,o.model,o.kind,o.stage,o.competitor,o.blocker,o.nextAction,o.notes].join(" ").toLowerCase().includes(raw))push(o.title||o.name||"Opportunity",[(co?name(co):o.companyName||"Unlinked company"),o.stage,money(o.quotedValue||o.value)].filter(Boolean).join(" · "),o.companyId,co&&type(co)==="customer"?"farming":"crm");}
 for(const e of state.equipment){const co=company(e.companyId);if([e.make,e.model,e.serial,e.companyName].join(" ").toLowerCase().includes(raw))push([e.make,e.model].filter(Boolean).join(" ")||"Equipment",[(co?name(co):e.companyName||"Unlinked company"),e.serial].filter(Boolean).join(" · "),e.companyId,co&&type(co)==="customer"?"farming":"crm");}
 for(const site of state.sites){const co=company(site.companyId);if([site.name,site.address,site.postcode,site.companyName].join(" ").toLowerCase().includes(raw))push(site.name||"Site",[(co?name(co):site.companyName||"Unlinked company"),site.address,site.postcode].filter(Boolean).join(" · "),site.companyId,co&&type(co)==="customer"?"farming":"crm");}
 for(const task of state.tasks){const co=company(task.companyId);if([task.title,task.notes,task.companyName].join(" ").toLowerCase().includes(raw))push(task.title||"Task",[(co?name(co):task.companyName||"Unlinked company"),task.dueDate,task.status].filter(Boolean).join(" · "),task.companyId,co&&type(co)==="customer"?"farming":"crm");}
 const unique=results.filter((x,i,a)=>a.findIndex(y=>y.cid===x.cid&&y.label===x.label)===i).slice(0,12);
 box.innerHTML=unique.length?unique.map(x=>'<button type="button" class="global-search-result" data-search-company="'+esc(x.cid)+'" data-search-view="'+x.view+'"><b>'+esc(x.label)+'</b><small>'+esc(x.detail)+'</small></button>').join(""):'<div class="global-search-empty">No matching records found.</div>';box.hidden=false;
}
function render(){const p=$("#page");if(!storageLoaded){p.innerHTML='<section class="panel panelbody"><h1>Workspace unavailable</h1><p>Records could not be loaded. No empty or incomplete CRM data is shown. Reload to try again.</p><button class="btn" id="retry-load">Reload records</button></section>';$("#retry-load").addEventListener("click",()=>location.reload());return;}p.innerHTML=view==="work"?work():view==="crm"?crm():view==="farming"?farming():view==="pipeline"?pipeline():view==="performance"?renderPerformance(state,today(),perfPeriod,perfRole):view==="calendar"?calendar():view==="equipment"?equipment():settings();$$(".nav").forEach(n=>n.classList.toggle("active",n.dataset.view===view));$("#prospect-count").textContent=state.companies.filter(c=>type(c)==="prospect").length;$("#page-new")?.addEventListener("click",menu);$("#work-filter")?.addEventListener("change",e=>{workFilter=e.target.value;workPage=0;render();});$("#perf-period")?.addEventListener("change",e=>{perfPeriod=e.target.value;render();});$("#perf-role")?.addEventListener("change",e=>{perfRole=e.target.value;render();});
$("#cal-prev")?.addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);render();});
$("#cal-next")?.addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);render();});
$("#cal-today")?.addEventListener("click",()=>{calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);render();});
$("#farming-filter")?.addEventListener("input",e=>{const q=e.target.value.toLowerCase();$$("#farming-table tbody tr[data-search]").forEach(row=>row.hidden=!row.dataset.search.includes(q));});$$("#page [data-opp-stage]").forEach(el=>el.addEventListener("change",async()=>changeOpportunityStage(el.dataset.oppStage,el.value)));
$$("[data-task-complete]").forEach(x=>x.addEventListener("click",()=>completeTask(x.dataset.taskComplete)));
$$("[data-task-open]").forEach(x=>x.addEventListener("click",()=>{const c=company(x.dataset.taskOpen);if(!c)return;view=type(c)==="customer"?"farming":"crm";tab="prospects";selected=c.id;render();}));
$$("[data-tab]").forEach(x=>x.addEventListener("click",()=>{tab=x.dataset.tab;selected="";render();}));$$("[data-company]").forEach(x=>x.addEventListener("click",e=>{if(e.target.closest("button,a,input,select"))return;selected=x.dataset.company;render();}));$("#back")?.addEventListener("click",()=>{selected="";render();});$("#filter")?.addEventListener("input",e=>{const q=e.target.value.toLowerCase(),a=tab==="prospects"||tab==="customers"?state.companies.filter(c=>type(c)===(tab==="prospects"?"prospect":"customer")).filter(c=>[name(c),c.town,c.website].join(" ").toLowerCase().includes(q)):tab==="contacts"?state.contacts.filter(c=>[c.name,c.email,c.companyName].join(" ").toLowerCase().includes(q)):state.sites.filter(c=>[c.name,c.address,c.companyName].join(" ").toLowerCase().includes(q));$("#records").innerHTML=tab==="prospects"||tab==="customers"?table(a):tab==="contacts"?contacts(a):sites(a);$$("[data-company]").forEach(x=>x.addEventListener("click",()=>{selected=x.dataset.company;render();}));});$("#save-settings")?.addEventListener("click",guardedMutation(async()=>{const previous=state.settings.territory;state.settings.territory=$("#territory").value;if(await save())toast("Settings saved.");else{state.settings.territory=previous;$("#territory").value=previous;toast("Settings were not saved. Previous value restored.");}}));$("#export")?.addEventListener("click",()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="fsi-backup-"+today()+".json";a.click();URL.revokeObjectURL(u);});$("#import")?.addEventListener("change",guardedMutation(async e=>{const f=e.target.files?.[0];if(!f)return;try{const raw=JSON.parse(await f.text());if(!raw||!["companies","contacts","sites","equipment","opportunities","tasks","activities"].every(k=>Array.isArray(raw[k])&&raw[k].every(v=>v&&typeof v==="object"&&!Array.isArray(v))))throw Error("Invalid backup");const x=norm(raw);if(confirm("Replace the current records with this backup?")){const previous=state;state=x;if(await save()){render();toast("Backup imported and saved.");}else{state=previous;render();toast("Backup was not imported because cloud saving failed. Existing records restored.");}}}catch{toast("Backup file could not be read or is not a valid complete CRM backup.");}}));}
function modal(title,sub,body,foot){$("#overlay").hidden=false;$("#modal").classList.add("open");$("#modal").innerHTML='<div class="modal"><div class="modalhead"><div><h2>'+esc(title)+'</h2><p>'+esc(sub)+'</p></div><button class="close" data-close>×</button></div><div class="modalbody">'+body+'</div><div class="modalfoot">'+foot+'</div></div>';document.body.style.overflow="hidden";}
function close(){captureReview=null;interactionCompany="";interactionActivityId="";$("#overlay").hidden=true;$("#modal").classList.remove("open");$("#modal").innerHTML="";document.body.style.overflow="";}
function menu(){modal("What would you like to create?","Quick actions are available throughout FSI.",'<div class="quickgrid">'+[["prospect","＋","New prospect","Add a potential customer"],["customer","▦","New customer","Register an existing account"],["opportunity","◈","New opportunity","Record a sales requirement"],["task","✓","Task / reminder","Create a follow-up action"],["site","⌖","Customer site","Record a customer location"],["equipment","▤","Equipment","Add a machine or fleet item"]].map(x=>'<button class="quick" data-create="'+x[0]+'"><span class="quickicon">'+x[1]+'</span><span><b>'+x[2]+'</b><small>'+x[3]+'</small></span></button>').join("")+'</div><p class="muted" style="margin-top:13px">Start with the essentials. Add more detail as the relationship develops.</p>','<span class="muted">Universal quick-create</span><button class="btn" data-close>Cancel</button>');}
function stepper(n){return '<div class="steps">'+["Business","Contact","Next action"].map((x,i)=>'<div><div class="step '+(i===n?"active":i<n?"done":"")+'"><span>'+(i<n?"✓":i+1)+'</span>'+x+'</div><div class="stepbar '+(i<n?"done":"")+'"></div></div>').join("")+'</div>';}
function field(l,k,v,p,t="text",area=false){return '<div class="field"><label>'+l+'</label>'+(area?'<textarea data-draft="'+k+'" placeholder="'+esc(p)+'">'+esc(v)+'</textarea>':'<input data-draft="'+k+'" type="'+t+'" value="'+esc(v)+'" placeholder="'+esc(p)+'">')+'</div>';}
function duplicates(){const n=s=>String(s||"").toLowerCase().replace(/\b(limited|ltd|plc|llp)\b/g,"").replace(/[^a-z0-9]/g,""),q=n(draft.company);return state.companies.filter(c=>n(c.name||c.companyName)===q&&q);}
function prospect(n,error=""){let b='<h3 class="modaltitle">Add a potential customer</h3><p class="modalsub">One quick form. Only the business name is required. You can add or change everything else later.</p>';const d=duplicates();if(d.length)b+='<div class="alert"><b>Possible existing record</b>'+d.map(c=>esc(name(c))).join(" · ")+'. Check before creating another company.</div>';const grid='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">';b+='<h4 class="eyebrow">Business details</h4>'+grid+field("Business name *","company",draft.company,"e.g. ABC Distribution Ltd")+field("Street address","address",draft.address,"Building, street, industrial estate")+field("Town","town",draft.town,"e.g. Swansea")+field("Postcode","postcode",draft.postcode,"e.g. SA11 1AA")+field("Website (optional)","website",draft.website,"https://www.company.co.uk","url")+'</div><h4 class="eyebrow" style="margin-top:16px">Main contact · optional</h4>'+grid+field("Contact name","contact",draft.contact,"Full name")+field("Job title","jobTitle",draft.jobTitle,"e.g. Warehouse Manager")+field("Email address","email",draft.email,"name@company.co.uk","email")+field("Telephone","phone",draft.phone,"Contact telephone","tel")+'</div><h4 class="eyebrow" style="margin-top:16px">Next step</h4><div class="field"><label>How did you find this prospect?</label><select id="source">'+["Outbound","Referral","Website","Event","Existing relationship","Other"].map(x=>'<option '+(draft.source===x?"selected":"")+'>'+x+'</option>').join("")+'</select></div><label class="checkrow"><input id="origin-confirm" type="checkbox" '+(draft.originConfirmed?'checked':'')+'> I personally sourced this new prospect (counts towards my performance)</label><div class="field"><label>Next action</label><div class="radiolist">'+[["Call","Phone call first (recommended)"],["Intro email","Send introductory email, then phone"],["Site visit","Arrange a site visit"],["Research","Research before contacting"]].map(x=>'<label class="radio"><input name="action" type="radio" value="'+x[0]+'" '+(draft.action===x[0]?"checked":"")+'>'+x[1]+'</label>').join("")+'</div></div><div class="field"><label>Follow-up date</label><input type="date" id="due" value="'+esc(draft.due)+'"></div>'+field("Initial note (optional)","note",draft.note,"e.g. Large warehouse, existing Toyota fleet…","text",true)+'<div class="preview"><b>Ready to save</b><p>FSI will create the company, any contact details entered, a note and a linked follow-up task.</p></div>';if(error)b+='<div class="error">'+esc(error)+'</div>';modal("Create prospect","A simple CRM entry · one screen",b,'<button class="btn" data-step-back>Cancel</button><button class="primary" data-step-next>Save prospect</button>');}
function capture(){$$("#modal [data-draft]").forEach(e=>draft[e.dataset.draft]=e.value);if($("#no-contact"))draft.noContact=$("#no-contact").checked;if($("#source"))draft.source=$("#source").value;if($("#origin-confirm"))draft.originConfirmed=$("#origin-confirm").checked;if($("#due"))draft.due=$("#due").value;const a=$('input[name="action"]:checked');if(a)draft.action=a.value;}
function openProspect(){draft={company:"",address:"",town:"",postcode:"",website:"",contact:"",jobTitle:"",email:"",phone:"",noContact:false,source:"Outbound",originConfirmed:false,note:"",action:"Call",due:day(1)};prospect(0);}
function prospectSaved(cid){const c=company(cid);if(!c)return;modal("Prospect saved","The company has been saved to your CRM workspace.",'<div class="empty"><div class="emptyicon">✓</div><b>'+esc(c.name)+'</b><p>Company details and the linked follow-up are saved to cloud storage.</p></div>','<button class="btn" data-close>Close</button><button class="primary" data-view-created="'+cid+'">View prospect</button>');}
async function createProspect(){if(!draft.company.trim())return prospect(0,"Please enter the business name first.");if(draft.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email))return prospect(0,"Please check the contact email address.");const d=duplicates();if(d.length&&!confirm("A similar company exists: "+d.map(name).join(", ")+". Create a separate record anyway?"))return;const cid=id(),now=new Date().toISOString(),c={id:cid,name:draft.company.trim(),companyName:draft.company.trim(),recordType:"prospect",type:"prospect",status:"prospect",address:draft.address.trim(),town:draft.town.trim(),location:draft.town.trim(),postcode:draft.postcode.trim(),website:draft.website.trim(),source:draft.source,originRole:draft.originConfirmed?"personal":"unknown",originConfirmed:!!draft.originConfirmed,createdAt:now,updatedAt:now};state.companies.unshift(c);if(draft.contact.trim()||draft.email.trim()||draft.phone.trim())state.contacts.unshift({id:id(),companyId:cid,companyName:c.name,name:draft.contact.trim(),jobTitle:draft.jobTitle.trim(),email:draft.email.trim(),phone:draft.phone.trim(),isPrimary:true,createdAt:now});if(draft.note.trim())state.activities.unshift({id:id(),companyId:cid,companyName:c.name,type:"note",description:draft.note.trim(),source:draft.source,createdAt:now});state.activities.unshift({id:id(),companyId:cid,companyName:c.name,type:"prospect-created",description:"Prospect created via quick-create",source:draft.source,createdAt:now});state.tasks.unshift({id:id(),companyId:cid,companyName:c.name,title:draft.action+" · "+c.name,type:draft.action.toLowerCase(),dueDate:draft.due||"",status:"open",createdAt:now});const saved=await save();if(saved){prospectSaved(cid);}else{toast("Prospect save not confirmed. Your form is retained. Check the cloud status before retrying.");}}
function editCompany(cid){
 const c=company(cid);if(!c)return;
 const contact=state.contacts.find(x=>x.companyId===cid);
 const manual=!!(c.geoSource==="manual"||c.locationPinnedAt||(!c.geocodedPostcode&&c.lat!==undefined&&c.lng!==undefined));
 const body='<div class="field"><label>Business name *</label><input id="edit-company-name" value="'+esc(name(c))+'" required></div>'+
 '<div class="field"><label>Street address</label><input id="edit-company-address" value="'+esc(c.address||"")+'" placeholder="Building, street, industrial estate"></div>'+
 '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:0 12px"><div class="field"><label>Town / city</label><input id="edit-company-town" value="'+esc(c.town||c.location||"")+'" placeholder="e.g. Neath"></div><div class="field"><label>Postcode</label><input id="edit-company-postcode" value="'+esc(c.postcode||"")+'" placeholder="e.g. SA11 1AA" autocomplete="postal-code"></div></div>'+
 '<div class="field"><label>Website</label><input id="edit-company-website" value="'+esc(c.website||"")+'" placeholder="https://"></div>'+
 '<div class="detailsection" style="margin-top:18px"><h3>Main contact</h3><p class="muted" style="font-size:11px;margin:0 0 10px">'+(contact?"Update the existing linked contact.":"No contact is linked yet. Saving these details will create the first contact.")+'</p>'+
 '<div class="field"><label>Contact name</label><input id="edit-contact-name" value="'+esc(contact?.name||"")+'" placeholder="Full name"></div>'+
 '<div class="field"><label>Job title</label><input id="edit-contact-job" value="'+esc(contact?.jobTitle||"")+'" placeholder="e.g. Warehouse Manager"></div>'+
 '<div class="field"><label>Email address</label><input id="edit-contact-email" type="email" value="'+esc(contact?.email||"")+'" placeholder="name@company.co.uk"></div>'+
 '<div class="field"><label>Telephone number</label><input id="edit-contact-phone" type="tel" value="'+esc(contact?.phone||"")+'" placeholder="Direct line or mobile" autocomplete="tel"></div></div>'+
 (manual?'<div class="alert" style="margin-top:12px"><b>This company has a precise manual map pin.</b><label style="display:flex;align-items:flex-start;gap:9px;margin-top:8px;font-weight:600"><input id="edit-keep-pin" type="checkbox" checked style="margin-top:2px"> Keep the precise pin if the postcode changes. Uncheck to replace it with the new postcode position.</label></div>':'<p class="muted" style="font-size:11px;margin-top:10px">Changing the postcode will refresh the automatic map position the next time Road Mode is opened.</p>');
 modal("Edit company details","Update the company and its main contact. Other linked contacts, notes, opportunities and follow-ups are preserved.",body,'<button class="btn" data-close>Cancel</button><button class="primary" data-save-company="'+esc(cid)+'">Save changes</button>');
}
async function saveCompanyEdit(cid){
 const c=company(cid);if(!c)return;
 const value=id=>$("#"+id)?.value?.trim()||"";
 const nextName=value("edit-company-name");if(!nextName)return toast("Please enter a company name.");const key=s=>String(s||"").toLowerCase().replace(/\b(limited|ltd|plc|llp)\b/g,"").replace(/[^a-z0-9]/g,"");if(state.companies.some(x=>x.id!==cid&&key(name(x))===key(nextName)))return toast("Another company already uses that name. Open the existing company instead.");
 const nextEmail=value("edit-contact-email");
 if(nextEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail))return toast("Please check the contact email address.");
 const old=JSON.parse(JSON.stringify(c)),oldName=name(c),nextPostcode=value("edit-company-postcode");
 const postcodeKey=v=>String(v||"").toUpperCase().replace(/\s+/g,"");
 const postcodeChanged=postcodeKey(c.postcode)!==postcodeKey(nextPostcode);
 const manual=!!(c.geoSource==="manual"||c.locationPinnedAt||(!c.geocodedPostcode&&c.lat!==undefined&&c.lng!==undefined));
 const keepPin=manual&&postcodeChanged?!!$("#edit-keep-pin")?.checked:true;
 const contact=primaryContact(cid),oldContact=contact?JSON.parse(JSON.stringify(contact)):null;
 const nextContact={name:value("edit-contact-name"),jobTitle:value("edit-contact-job"),email:nextEmail,phone:value("edit-contact-phone")};
 const hasContactDetails=Object.values(nextContact).some(Boolean),now=new Date().toISOString();
 c.name=nextName;c.companyName=nextName;c.address=value("edit-company-address");c.town=value("edit-company-town");c.location=c.town;c.postcode=nextPostcode;c.website=value("edit-company-website");c.updatedAt=now;
 if(postcodeChanged){if(manual&&keepPin){c.geoSource="manual";}else{for(const k of ["lat","lng","locationPinnedAt","geoSource","geocodedPostcode","geocodeAttemptedPostcode","geocodeQuality","geocodeStatus","geocodedAt"])delete c[k];}}
 if(contact){Object.assign(contact,nextContact,{companyName:nextName,updatedAt:now});}
 else if(hasContactDetails){state.contacts.unshift({id:id(),companyId:cid,companyName:nextName,...nextContact,isPrimary:true,createdAt:now,updatedAt:now});}
 if(oldName!==nextName)for(const collection of ["contacts","sites","equipment","opportunities","tasks","activities"])for(const record of state[collection])if(record.companyId===cid)record.companyName=nextName;
 const saved=await save();
 if(saved){close();render();toast(contact||hasContactDetails?"Company and contact details saved.":"Company details saved.");}
 else{for(const k of Object.keys(c))delete c[k];Object.assign(c,old);if(contact&&oldContact)Object.assign(contact,oldContact);if(!contact&&hasContactDetails)state.contacts=state.contacts.filter(x=>!(x.companyId===cid&&x.isPrimary&&x.createdAt===now));if(oldName!==nextName)for(const collection of ["contacts","sites","equipment","opportunities","tasks","activities"])for(const record of state[collection])if(record.companyId===cid)record.companyName=oldName;}
}
function simple(kind,contextId=""){const contextCompany=company(contextId)||company(selected),context=contextCompany?.id||"";
 if(kind==="contact"){
  const opts=state.companies.slice().sort((a,b)=>name(a).localeCompare(name(b))).map(c=>'<option value="'+esc(c.id)+'"'+(context===c.id?" selected":"")+'">'+esc(name(c))+'</option>').join("");
  modal("Add contact","Add another person to an existing company record.",'<div class="field"><label>Company *</label><select id="simple-company"><option value="">Choose a company</option>'+opts+'</select></div><div class="field"><label>Contact name *</label><input id="simple-name" required></div><div class="field"><label>Job title</label><input id="simple-jobTitle"></div><div class="field"><label>Email</label><input id="simple-email" type="email"></div><div class="field"><label>Telephone</label><input id="simple-phone" type="tel"></div><label class="checkrow"><input id="simple-primary" type="checkbox"> Make this the primary contact</label>','<button class="btn" data-close>Cancel</button><button class="primary" data-simple-save="contact">Add contact</button>');
  return;
 }
 const cfg={customer:[["name","Company name *"],["address","Street address"],["town","Town / city"],["postcode","Postcode"],["contact","Main contact"],["email","Email address"],["phone","Telephone number"]],opportunity:[["title","Opportunity name *"],["value","Estimated total opportunity value (£)"],["quotedValue","Quoted amount / rate (£)"],["grossProfit","Expected gross profit (£)"],["quantity","Quantity"],["model","Machine / product"],["probability","Probability (%)"],["expectedCloseDate","Expected close date"],["competitor","Competitor"],["blocker","Blocker / risk"],["nextAction","Next action"],["term","Hire / service term"],["quotedAt","Actual quotation date (if issued)"],["quoteValidity","Quote validity (days)"],["deliveryTime","Delivery / availability"],["notes","Internal notes"],["customerTerms","Customer-facing terms"]],task:[["title","Task description *"],["dueDate","Due date"]],site:[["name","Site / location name *"],["address","Address"],["postcode","Postcode"]],equipment:[["make","Manufacturer"],["model","Model / description *"],["serial","Serial number"],["contractEndDate","Hire contract end"],["serviceDueDate","Service due"],["trainingReviewDate","Training review"]]}[kind];
 const linked=["opportunity","task","site","equipment"].includes(kind)?'<div class="field"><label>Related company'+(kind==="task"?"":" *")+'</label><select id="simple-company"><option value="">'+(kind==="task"?"No company linked":"Choose a company")+'</option>'+state.companies.map(c=>'<option value="'+esc(c.id)+'"'+(context===c.id?" selected":"")+'">'+esc(name(c))+'</option>').join("")+'</select></div>':"";
 const f=(cfg||[]).map(x=>'<div class="field"><label>'+x[1]+'</label><input id="simple-'+x[0]+'" type="'+(["dueDate","expectedCloseDate","contractEndDate","serviceDueDate","trainingReviewDate","quotedAt"].includes(x[0])?"date":["email"].includes(x[0])?"email":["value","quotedValue","grossProfit","quantity","probability","quoteValidity"].includes(x[0])?"number":"text")+'" '+(x[0]==="dueDate"?'value="'+day(1)+'"':x[0]==="probability"?'min="0" max="100"':"")+'></div>').join("");
 const oppExtra=kind==="opportunity"?'<div class="field"><label>Opportunity type</label><select id="simple-kind"><option>New truck sale</option><option>Used truck sale</option><option>Contract hire</option><option>Casual hire</option><option>Training</option><option>Service / maintenance</option><option>Other</option></select></div><div class="field"><label>Price basis</label><select id="simple-priceBasis"><option>One-off</option><option>Per day</option><option>Per week</option><option>Per month</option></select></div><div class="field"><label>Stage</label><select id="simple-stage">'+SALES_STAGES.map(s=>'<option>'+s+'</option>').join("")+'</select></div>':"";
 modal(({customer:"New customer",opportunity:"New opportunity",task:"New task or reminder",site:"New site",equipment:"New equipment"})[kind],"Quick-create record",linked+f+oppExtra+(kind==="opportunity"?commercialFields("simple-"):""),'<button class="btn" data-close>Cancel</button><button class="primary" data-simple-save="'+kind+'">Create</button>');
}
async function saveSimple(k){
 const v=x=>$("#simple-"+x)?.value?.trim()||"",cid=$("#simple-company")?.value||"",c=company(cid),now=new Date().toISOString();
 if(k==="contact"){
  if(!c)return toast("Choose the company this contact belongs to.");
  if(!v("name"))return toast("Enter the contact name.");if(v("email")&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email")))return toast("Please check the contact email address.");
  const same=state.contacts.filter(x=>x.companyId===cid),primary=!same.length||$("#simple-primary")?.checked,before=structuredClone(state.contacts);
  if(primary)for(const x of same)x.isPrimary=false;
  state.contacts.unshift({id:id(),companyId:cid,companyName:name(c),name:v("name"),jobTitle:v("jobTitle"),email:v("email"),phone:v("phone"),isPrimary:primary,createdAt:now,updatedAt:now});
  if(await save()){close();render();toast("Contact added to "+name(c)+".");}else{state.contacts=before;toast("Contact was not saved. Original contacts restored.");}return;
 }
 if(k==="customer"){
  if(!v("name"))return toast("Please enter a company name.");if(v("email")&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email")))return toast("Please check the contact email address.");
  const companyKey=s=>String(s||"").toLowerCase().replace(/\b(limited|ltd|plc|llp)\b/g,"").replace(/[^a-z0-9]/g,"");if(state.companies.some(x=>companyKey(name(x))===companyKey(v("name"))))return toast("A company with that name already exists. Open its existing CRM record instead of creating a duplicate.");
  const o={id:id(),name:v("name"),companyName:v("name"),recordType:"customer",type:"customer",status:"customer",address:v("address"),town:v("town"),postcode:v("postcode"),createdAt:now};
  state.companies.unshift(o);if(v("contact")||v("email")||v("phone"))state.contacts.unshift({id:id(),companyId:o.id,companyName:o.name,name:v("contact"),email:v("email"),phone:v("phone"),isPrimary:true,createdAt:now});
 }
 if(k==="opportunity"){
  if(!c)return toast("Choose the company this opportunity belongs to.");
  if(!v("title"))return toast("Please enter an opportunity name.");
  const financial=Object.fromEntries(["value","quotedValue","grossProfit","quantity","probability","quoteValidity"].map(k=>[k,Number(v(k)||0)]));const error=opportunityError(financial);if(error)return toast(error);const evidence=commercialData("simple-");const ce=commercialError(evidence,v("stage")||"Prospecting");if(ce)return toast(ce);
  state.opportunities.unshift({...evidence,stageChangedAt:now,id:id(),title:v("title"),name:v("title"),companyId:cid,companyName:name(c),value:Number(v("value"))||0,quotedValue:Number(v("quotedValue"))||0,grossProfit:Number(v("grossProfit"))||0,quantity:Number(v("quantity"))||0,model:v("model"),probability:Number(v("probability"))||0,expectedCloseDate:v("expectedCloseDate"),competitor:v("competitor"),blocker:v("blocker"),nextAction:v("nextAction"),term:v("term"),quotedAt:v("quotedAt"),quoteValidity:Number(v("quoteValidity"))||0,deliveryTime:v("deliveryTime"),customerTerms:v("customerTerms"),priceBasis:v("priceBasis")||"One-off",notes:v("notes"),kind:v("kind")||"New truck sale",stage:v("stage")||"Prospecting",status:["Won","Lost","Deferred"].includes(v("stage"))?v("stage").toLowerCase():"open",createdAt:now,updatedAt:now});
 }
 if(k==="task"){if(!v("title"))return toast("Please enter a task description.");state.tasks.unshift({id:id(),title:v("title"),companyId:cid,companyName:c?name(c):"",dueDate:v("dueDate"),status:"open",createdAt:now});}
 if(k==="site"){if(!c)return toast("Choose the company for this site.");if(!v("name"))return toast("Please enter a site name.");state.sites.unshift({id:id(),name:v("name"),companyId:cid,companyName:c?name(c):"",address:v("address"),postcode:v("postcode"),createdAt:now});}
 if(k==="equipment"){if(!v("model"))return toast("Please enter a model or description.");if(!c)return toast("Choose the company for this machine.");state.equipment.unshift({id:id(),make:v("make"),model:v("model"),serial:v("serial"),contractEndDate:v("contractEndDate"),serviceDueDate:v("serviceDueDate"),trainingReviewDate:v("trainingReviewDate"),companyId:cid,companyName:name(c),createdAt:now});}
 const saved=await save();if(saved){close();render();toast("Record saved to cloud.");}else toast("Record save not confirmed. Your form is retained; check the cloud status before retrying.");
}
function printDraftQuotation(oppId){
 const o=state.opportunities.find(x=>x.id===oppId),c=o&&company(o.companyId);if(!o||!c)return toast("Link this opportunity to a company before drafting a quotation.");
 const contact=primaryContact(c.id),ref=o.quoteReference||("FSI-DRAFT-"+String(o.id).slice(-6).toUpperCase()),date=new Date().toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
 const address=[c.address,c.town||c.location,c.postcode].filter(Boolean).join(", "),basis=o.priceBasis||"One-off",basisLabel=basis==="Per week"?"Weekly rate":basis==="Per day"?"Daily rate":basis==="Per month"?"Monthly rate":"Quoted value";
 const amount=Number(o.quotedValue)||0,price=amount>0?exactMoney(amount)+(basis==="One-off"?"":" / "+basis.replace("Per ","")):"Pricing to be confirmed";
 const escape=esc;
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(ref)+' · Draft quotation</title><style>*{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#23384d;margin:0;background:#f1f4f7}.sheet{max-width:850px;margin:28px auto;background:#fff;padding:48px 54px;box-shadow:0 8px 30px #10243b1a}.top{display:flex;justify-content:space-between;gap:25px;border-bottom:3px solid #142d4e;padding-bottom:22px}.brand{font-size:24px;font-weight:800;letter-spacing:.14em;color:#142d4e}.brand small{display:block;font-size:9px;letter-spacing:.12em;color:#718398;margin-top:5px}.draft{color:#a36e1e;font-weight:800;letter-spacing:.14em;font-size:10px;text-align:right}.meta{font-size:11px;color:#74859a;line-height:1.7;text-align:right}.title{margin:32px 0 20px;font-size:26px;color:#142d4e}.two{display:grid;grid-template-columns:1fr 1fr;gap:30px}.label{font-size:9px;letter-spacing:.12em;color:#74859a;font-weight:800;margin-bottom:8px}.customer{font-size:13px;line-height:1.7}.table{margin-top:28px;border:1px solid #e0e7ee;border-radius:8px;overflow:hidden}.row{display:grid;grid-template-columns:1fr 140px 150px;gap:15px;padding:14px 16px;border-bottom:1px solid #e7edf2}.row.head{background:#f3f6f9;color:#687d91;font-size:10px;font-weight:800;text-transform:uppercase}.row:last-child{border:0}.value{text-align:right;font-weight:700}.terms{margin-top:28px;padding:17px;background:#f6f8fa;border-left:3px solid #d4a346;line-height:1.6;font-size:12px}.foot{margin-top:35px;border-top:1px solid #e2e8ee;padding-top:14px;color:#7e8fa0;font-size:10px;line-height:1.6}.actions{max-width:850px;margin:12px auto;display:flex;justify-content:flex-end;gap:8px}.actions button{border:0;border-radius:8px;padding:11px 18px;background:#142d4e;color:#fff;font-weight:700;cursor:pointer}@media print{body{background:white}.sheet{margin:0 auto;box-shadow:none;padding:10mm}.actions{display:none}}</style></head><body><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div><main class="sheet"><header class="top"><div><div class="brand">FSI<small>COMMERCIAL WORKSPACE</small></div></div><div><div class="draft">DRAFT QUOTATION</div><div class="meta">'+escape(ref)+'<br>'+escape(date)+'<br>Prepared for review</div></div></header><h1 class="title">'+escape(o.title||o.name||"Equipment proposal")+'</h1><div class="two"><div><div class="label">PREPARED FOR</div><div class="customer"><b>'+escape(name(c))+'</b><br>'+escape(address||"Address not recorded")+(contact?.name?"<br>For the attention of "+escape(contact.name):"")+'</div></div><div><div class="label">PROPOSAL DETAILS</div><div class="customer">'+escape(o.kind||"Equipment proposal")+'<br>'+(o.term?"Term: "+escape(o.term)+"<br>":"")+(o.deliveryTime?"Availability: "+escape(o.deliveryTime):"Availability to be confirmed")+'</div></div></div><section class="table"><div class="row head"><span>Description</span><span>Quantity</span><span class="value">'+escape(basisLabel)+'</span></div><div class="row"><span><b>'+escape(o.model||o.title||"Equipment / service")+'</b><br>'+escape(o.title||"")+'</span><span>'+escape(Number(o.quantity)>0?o.quantity:"To confirm")+'</span><span class="value">'+escape(price)+'</span></div></section><div class="terms"><b>Commercial terms</b><br>'+escape(o.customerTerms||"Commercial terms, VAT treatment, delivery, warranty, payment terms and availability must be confirmed in the final quotation.")+(o.quoteValidity>0?"<br>Draft validity: "+escape(o.quoteValidity)+" days from the date above.":"")+'</div><div class="foot">This document is a draft generated from the FSI opportunity record. It is not an order confirmation or final contractual offer. Confirm specification, pricing, VAT treatment, availability, delivery, warranty and payment terms before issuing to the customer.</div></main></body></html>';
 const win=window.open("","_blank");if(!win)return toast("The quotation window was blocked. Allow pop-ups for FSI and try again.");win.document.open();win.document.write(html);win.document.close();win.focus();win.opener=null;
}
function opportunityEditorFields(o){
 const field=(id,label,type="text")=>'<div class="field"><label>'+label+'</label><input id="oe-'+id+'" type="'+type+'" value="'+esc(o?.[id]??"")+'"></div>';
 const select=(id,label,options)=>'<div class="field"><label>'+label+'</label><select id="oe-'+id+'">'+options.map(v=>'<option value="'+esc(v)+'"'+((id==="stage"?stageLabel(o):String(o?.[id]||""))===v?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select></div>';
 return '<div class="field"><label>Opportunity name *</label><input id="oe-title" value="'+esc(o?.title||o?.name||"")+'"></div>'
 +select("kind","Opportunity type",["New truck sale","Used truck sale","Contract hire","Casual hire","Training","Service / maintenance","Other"])
 +select("stage","Sales stage",SALES_STAGES)
 +field("model","Machine / product")+field("quantity","Quantity","number")+field("value","Estimated total opportunity value (£)","number")+field("quotedValue","Quoted amount / rate (£)","number")+select("priceBasis","Price basis",["One-off","Per day","Per week","Per month"])+field("grossProfit","Expected gross profit (£)","number")+field("probability","Probability (%)","number")+field("expectedCloseDate","Expected close date","date")+field("competitor","Competitor")+field("blocker","Blocker / risk")+field("nextAction","Next action")+field("term","Hire / service term")+field("quotedAt","Actual quotation date (if issued)","date")+field("quoteValidity","Quote validity (days)","number")+field("deliveryTime","Delivery / availability")
 +'<div class="field"><label>Customer-facing terms</label><textarea id="oe-customerTerms">'+esc(o?.customerTerms||"")+'</textarea></div><div class="field"><label>Notes</label><textarea id="oe-notes">'+esc(o?.notes||"")+'</textarea></div>'+commercialFields("oe-",o);
}
function decisionFields(o){
 const co=company(o.companyId),tasks=state.tasks.filter(t=>t.companyId===o.companyId&&!doneTask(t)&&!t.calendarEvent&&(!t.opportunityId||t.opportunityId===o.id));
 return '<section id="decision-handover" hidden class="perf-evidence-fields"><h3>Finish this sale</h3><p class="muted">Close only the actions you confirm are no longer needed. Other requirements and appointments are not affected.</p>'+(co&&type(co)==="prospect"?'<label class="checkrow"><input id="oe-convert-account" type="checkbox" checked> Convert the same prospect to a customer if won</label>':"")+
 tasks.map(t=>'<label class="checkrow"><input type="checkbox" data-close-sale-task="'+esc(t.id)+'"> '+esc(t.title||"Follow-up")+(t.opportunityId===o.id?" · linked to this deal":" · not yet linked; verify")+'</label>').join("")+
 '<div class="field"><label>Optional next action after decision</label><input id="oe-aftersales" placeholder="e.g. Arrange delivery or review service"></div><div class="field"><label>Next action date</label><input id="oe-aftersales-date" type="date" value="'+day(1)+'"></div></section>';
}
function decisionHandover(o,next,now){
 const terminal=["Won","Lost"].includes(next.stage),transition=terminal&&o.stage!==next.stage;
 if(!transition)return {apply:()=>{},error:""};
 const ids=$$("[data-close-sale-task]:checked").map(x=>x.dataset.closeSaleTask),tasks=ids.map(id=>state.tasks.find(t=>t.id===id&&t.companyId===o.companyId&&!doneTask(t)&&!t.calendarEvent&&(!t.opportunityId||t.opportunityId===o.id)));
 if(tasks.some(t=>!t))return {error:"An action has changed. Review the deal before closing.",apply:()=>{}};
 const nextTitle=$("#oe-aftersales")?.value.trim()||"",due=$("#oe-aftersales-date")?.value||"";
 if(nextTitle&&!validDate(due))return {error:"Choose a date for the next action.",apply:()=>{}};
 const co=company(o.companyId),convert=next.stage==="Won"&&co&&type(co)==="prospect"&&$("#oe-convert-account")?.checked;
 return {error:"",apply:()=>{const activityId=id();state.activities.unshift({id:activityId,companyId:o.companyId,companyName:name(co),opportunityId:o.id,type:"sale-decision",title:"Opportunity "+next.stage.toLowerCase(),description:next.title+" · "+next.stage,createdAt:now,source:"FSI opportunity",completedTaskIds:ids});
 for(const task of tasks){task.status="completed";task.completedAt=now;task.updatedAt=now;task.outcomeActivityId=activityId;task.opportunityId=o.id;}
 if(convert)Object.assign(co,{recordType:"customer",type:"customer",status:"customer",updatedAt:now});
 if(nextTitle&&!state.tasks.some(t=>t.companyId===o.companyId&&t.opportunityId===o.id&&!doneTask(t)&&String(t.title).trim().toLowerCase()===nextTitle.toLowerCase()&&t.dueDate===due))state.tasks.unshift({id:id(),companyId:o.companyId,companyName:name(co),opportunityId:o.id,sourceActivityId:activityId,title:nextTitle,dueDate:due,status:"open",type:"follow-up",createdAt:now,updatedAt:now});
 }};
}
function editOpportunity(oppId,requestedStage=""){const o=state.opportunities.find(x=>x.id===oppId);if(!o)return;modal("Edit opportunity",name(company(o.companyId))+" · Update its sales position.",opportunityEditorFields(o)+decisionFields(o),'<button class="btn" data-close>Cancel</button><button class="btn" data-opp-quote="'+esc(o.id)+'">Draft saved quotation</button><button class="primary" data-opp-save="'+esc(o.id)+'">Save changes</button>');const stage=$("#oe-stage"),sync=()=>{const transition=["Won","Lost"].includes(stage.value)&&o.stage!==stage.value;$("#decision-handover").hidden=!transition;if(transition){$(".perf-evidence-fields details")?.setAttribute("open","");$("#oe-closedAt").closest("details").open=true;}};if(SALES_STAGES.includes(requestedStage))stage.value=requestedStage;stage.addEventListener("change",sync);sync();}
async function saveOpportunity(oppId){
 const o=state.opportunities.find(x=>x.id===oppId);if(!o)return;
 const v=id=>$("#oe-"+id)?.value?.trim()||"",next={title:v("title"),name:v("title"),kind:v("kind"),stage:v("stage"),model:v("model"),quantity:Number(v("quantity"))||0,value:Number(v("value"))||0,quotedValue:Number(v("quotedValue"))||0,grossProfit:Number(v("grossProfit"))||0,probability:Number(v("probability"))||0,expectedCloseDate:v("expectedCloseDate"),competitor:v("competitor"),blocker:v("blocker"),nextAction:v("nextAction"),term:v("term"),quotedAt:v("quotedAt"),quoteValidity:Number(v("quoteValidity"))||0,deliveryTime:v("deliveryTime"),customerTerms:v("customerTerms"),priceBasis:v("priceBasis")||"One-off",notes:v("notes"),updatedAt:new Date().toISOString()};
 if(!next.title)return toast("An opportunity needs a name.");const error=opportunityError(next);if(error)return toast(error);
 const evidence=commercialData("oe-",o),ce=commercialError(evidence,next.stage);if(ce)return toast(ce);const handover=decisionHandover(o,next,next.updatedAt);if(handover.error)return toast(handover.error);const before=JSON.parse(JSON.stringify(o));if(o.stage!==next.stage)next.stageChangedAt=next.updatedAt;Object.assign(o,next,evidence);handover.apply();o.status=["Won","Lost","Deferred"].includes(o.stage)?o.stage.toLowerCase():"open";
 if(await save()){if(selected===o.companyId&&type(company(o.companyId))==="customer")view="farming";close();render();toast("Opportunity and confirmed handover saved.");}else{Object.assign(o,before);toast("Opportunity was not saved. Previous details restored.");}
}
async function changeOpportunityStage(oppId,stage){
 const o=state.opportunities.find(x=>x.id===oppId);if(!o||!SALES_STAGES.includes(stage))return;
 if(["Won","Lost"].includes(stage)&&o.stage!==stage){render();editOpportunity(oppId,stage);return;}if(o.stage==="Won"&&stage!=="Won"&&(o.bookedValue!=null||o.realisedGp!=null)){render();return toast("Use Edit to review booked value and decision details before reopening a won deal.");}const old={stage:o.stage,status:o.status,stageChangedAt:o.stageChangedAt};if(o.stage!==stage)o.stageChangedAt=new Date().toISOString();o.stage=stage;o.status=["Won","Lost","Deferred"].includes(stage)?stage.toLowerCase():"open";o.updatedAt=new Date().toISOString();
 if(await save()){render();toast("Opportunity moved to "+stage+".");}else{Object.assign(o,old);render();toast("Stage change was not saved.");}
}
async function makePrimaryContact(contactId){
 const ct=state.contacts.find(x=>x.id===contactId);if(!ct)return;
 const before=state.contacts.filter(x=>x.companyId===ct.companyId).map(x=>({...x}));
 state.contacts.filter(x=>x.companyId===ct.companyId).forEach(x=>x.isPrimary=x.id===contactId);
 if(await save()){render();toast("Primary contact updated.");}else{for(const old of before){const x=state.contacts.find(y=>y.id===old.id);if(x)Object.assign(x,old);}render();toast("Primary contact change was not saved.");}
}
async function convertCompany(cid){
 const c=company(cid);if(!c||type(c)==="customer")return;
 if(!confirm("Convert "+name(c)+" from prospect to customer? The existing record, contacts and history will be retained."))return;
 const old={recordType:c.recordType,type:c.type,status:c.status};c.recordType="customer";c.type="customer";c.status="customer";c.updatedAt=new Date().toISOString();
 if(await save()){render();toast(name(c)+" is now a customer. No duplicate record was created.");}
 else{for(const k of ["recordType","type","status"])if(old[k]===undefined)delete c[k];else c[k]=old[k];render();toast("Conversion was not saved. The prospect record remains unchanged.");}
}
function newMenu(){modal("What would you like to create?","Quick actions are available throughout FSI.",'<div class="quickgrid">'+[["prospect","＋","New prospect","Add a potential customer"],["customer","▦","New customer","Register an existing account"],["opportunity","◈","New opportunity","Record a sales requirement"],["task","✓","Task / reminder","Create a follow-up action"],["site","⌖","Site visit","Record a customer location"],["equipment","▤","Equipment","Add a machine or fleet item"]].map(x=>'<button class="quick" data-create="'+x[0]+'"><span class="quickicon">'+x[1]+'</span><span><b>'+x[2]+'</b><small>'+x[3]+'</small></span></button>').join("")+'</div><p class="muted" style="margin-top:13px">Start with the essentials. Add more detail as the relationship develops.</p>','<span class="muted">Universal quick-create</span><button class="btn" data-close>Cancel</button>');}
document.addEventListener("click",async e=>{const t=e.target.closest("button");if(!t)return;if(t.id==="new-button"){newMenu();return;}if(t.hasAttribute("data-close")){close();return;}if(t.dataset.view){go(t.dataset.view);return;}if(t.dataset.create){const k=t.dataset.create;close();if(k==="prospect")openProspect();else simple(k,t.dataset.contextCompany||selected);return;}if(t.hasAttribute("data-log-interaction")){interactionModal();return;}if(t.dataset.aiCapture){await prepareCapture(t.dataset.aiCapture);return;}if(t.hasAttribute("data-capture-approve")){await approveCapture(false);return;}if(t.hasAttribute("data-capture-reviewed")){await approveCapture(true);return;}if(t.dataset.alertPage){alertPage=Math.max(0,alertPage+Number(t.dataset.alertPage));render();return;}if(t.dataset.signalCompany){const co=company(t.dataset.signalCompany);if(co){close();selected=co.id;view=type(co)==="customer"?"farming":"crm";render();}return;}if(t.dataset.editEquipment){editEquipmentRecord(t.dataset.editEquipment);return;}if(t.dataset.saveEquipment){await saveEquipmentRecord(t.dataset.saveEquipment);return;}if(t.dataset.perfDrill){openPerformanceDrill(t.dataset.perfDrill);return;}if(t.dataset.perfEvidence){evidenceRoleModal(t.dataset.perfKey,t.dataset.perfEvidence);return;}if(t.dataset.perfSave){await saveEvidence(t.dataset.perfKey,t.dataset.perfSave);return;}if(t.dataset.matrixPage){matrixPage=Math.max(0,matrixPage+Number(t.dataset.matrixPage));render();return;}if(t.dataset.matrixCompany){openMatrixCell(t.dataset.matrixCompany,t.dataset.matrixCat);return;}if(t.dataset.workPage){workPage=Math.max(0,workPage+Number(t.dataset.workPage));render();return;}if(t.dataset.taskOutcome){openTaskOutcome(t.dataset.taskOutcome);return;}if(t.dataset.taskReschedule){rescheduleModal(t.dataset.taskReschedule);return;}if(t.dataset.rescheduleSave){await rescheduleTask(t.dataset.rescheduleSave);return;}if(t.hasAttribute("data-discard-outcome")){if(confirm("Discard this unsaved outcome?")){writeActionDraft(interactionCompany,null);close();}return;}if(t.hasAttribute("data-save-interaction")){await saveInteraction();return;}if(t.hasAttribute("data-step-back")){capture();close();newMenu();return;}if(t.hasAttribute("data-step-next")){capture();await createProspect();return;}if(t.dataset.simpleSave){await saveSimple(t.dataset.simpleSave);return;}if(t.dataset.viewCreated){const x=t.dataset.viewCreated;close();go("crm");tab="prospects";selected=x;render();return;}if(t.id==="quick-prospect"){openProspect();return;}if(t.dataset.editCompany){editCompany(t.dataset.editCompany);return;}if(t.dataset.convertCompany){await convertCompany(t.dataset.convertCompany);return;}if(t.dataset.oppEdit){editOpportunity(t.dataset.oppEdit);return;}if(t.dataset.oppQuote){printDraftQuotation(t.dataset.oppQuote);return;}if(t.dataset.oppSave){await saveOpportunity(t.dataset.oppSave);return;}if(t.dataset.primaryContact){await makePrimaryContact(t.dataset.primaryContact);return;}if(t.dataset.searchCompany){const cid=t.dataset.searchCompany,co=company(cid);view=t.dataset.searchView||"crm";tab=co&&type(co)==="customer"?"customers":"prospects";selected=cid;$("#global-search-results").hidden=true;render();return;}if(t.dataset.saveCompany){await saveCompanyEdit(t.dataset.saveCompany);return;}
if(t.dataset.bookSurvey){const task=state.tasks.find(x=>x.id===t.dataset.bookSurvey&&!doneTask(x));if(task)calendarModal(today(),"",task.id,task.companyId,task.opportunityId||"");return;}if(t.dataset.surveyOpportunity){const o=state.opportunities.find(x=>x.id===t.dataset.surveyOpportunity&&!closedOpportunity(x));if(o)calendarModal(today(),"","",o.companyId,o.id);return;}if(t.dataset.calNew!==undefined){calendarModal(t.dataset.calNew);return;}
if(t.dataset.calAdd!==undefined){calendarModal(t.dataset.calAdd);return;}
if(t.dataset.calOpen){openCalendarEvent(t.dataset.calOpen);return;}if(t.dataset.calEdit){calendarModal("",t.dataset.calEdit);return;}if(t.dataset.calMore){openCalendarDay(t.dataset.calMore);return;}
if(t.dataset.calComplete){await completeCalendarEvent(t.dataset.calComplete);return;}
if(t.dataset.calDelete){await deleteCalendarEvent(t.dataset.calDelete);return;}
if(t.dataset.calSurvey){surveyModal(t.dataset.calSurvey);return;}
if(t.dataset.saveSurvey){await saveSurvey(t.dataset.saveSurvey);return;}
if(t.dataset.calValuation){valuationModal(t.dataset.calValuation);return;}
if(t.dataset.saveValuation){await saveValuation(t.dataset.saveValuation);return;}
if(t.hasAttribute("data-cal-prev")){calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);render();return;}
if(t.hasAttribute("data-cal-next")){calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);render();return;}
if(t.hasAttribute("data-cal-today")){calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);render();return;}
if(t.hasAttribute("data-cal-save")){await saveCalendarEvent();return;}
});
$("#overlay").addEventListener("click",close);$("#mobile-menu").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
const search=$("#search");search.addEventListener("input",()=>globalSearch(search.value));search.addEventListener("keydown",e=>{if(e.key==="Escape")$("#global-search-results").hidden=true;});document.addEventListener("click",e=>{if(!e.target.closest(".search"))$("#global-search-results").hidden=true;});document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();search.focus();}});
// Serialize every CRM-changing UI action, including direct event handlers.
saveEvidence=guardedMutation(saveEvidence);
approveCapture=guardedMutation(approveCapture);
saveEquipmentRecord=guardedMutation(saveEquipmentRecord);
saveInteraction=guardedMutation(saveInteraction);
rescheduleTask=guardedMutation(rescheduleTask);
completeTask=guardedMutation(completeTask);
saveCalendarEvent=guardedMutation(saveCalendarEvent);
completeCalendarEvent=guardedMutation(completeCalendarEvent);
deleteCalendarEvent=guardedMutation(deleteCalendarEvent);
saveSurvey=guardedMutation(saveSurvey);
saveValuation=guardedMutation(saveValuation);
createProspect=guardedMutation(createProspect);
saveCompanyEdit=guardedMutation(saveCompanyEdit);
saveSimple=guardedMutation(saveSimple);
saveOpportunity=guardedMutation(saveOpportunity);
changeOpportunityStage=guardedMutation(changeOpportunityStage);
makePrimaryContact=guardedMutation(makePrimaryContact);
convertCompany=guardedMutation(convertCompany);
await load();
const roadCompanyId=new URLSearchParams(location.search).get("company");
if(roadCompanyId && state.companies.some(c=>c.id===roadCompanyId)){view=type(company(roadCompanyId))==="customer"?"farming":"crm";selected=roadCompanyId;render();}
const deepLink=new URLSearchParams(location.search);
if(storageLoaded&&deepLink.get("activityId")&&deepLink.get("capture")==="review"){const activity=state.activities.find(a=>a.id===deepLink.get("activityId")&&a.companyId===roadCompanyId);if(activity)prepareCapture(activity.id);}
else if(storageLoaded&&deepLink.get("task"))openTaskOutcome(deepLink.get("task"));
else if(storageLoaded&&roadCompanyId&&company(roadCompanyId)&&deepLink.get("capture")==="call")interactionModal("","call");