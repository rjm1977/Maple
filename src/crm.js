import {atlasOneQuery,atlasOneResults} from "/atlas-one.js";
import {resolveAtlasCatalogue} from "/atlas-data-core.js";
import {atlasCommercialBrief} from "/atlas-commercial.js";
import {createAtlasResearchClient} from "/atlas-research.js";
import {createFusionClient,fusionSearch,planFusionBookmark} from "/atlas-fusion.js";
import {atlasProfile,atlasAdvice,createAtlasAIClient} from "/atlas-ai.js";
import {atlasMapsUrl,atlasSource,atlasCheck,atlasReadiness,atlasSavedChecks,atlasContactHold,planQuickCheck,atlasQuestion} from "/atlas-quick-check.js";
import {coverageArms,coverageModel,coverageLocations,coverageStatuses,manualCoverageStatuses,evidenceText,renderServiceCoverage} from "/service-coverage.js";
import {sitesFor,siteFor} from "/account-locations.js";
import {mountAccountMap,removeAccountMap} from "/account-map.js";
import {radar,clueTypes} from "/radar.js";
import {commercialLoop} from "/commercial-loop.js";
import {commercialCortex} from "/commercial-cortex.js";
import {stockScreen,stockFocusPlan} from "/stock-workspace.js";
import {searchMemory,memoryIndex,accountMemory} from "/commercial-memory.js";
import {priorities,brief,searchLinks,companyResearchLinks,evidenceSignals,signalTypes,publicUrl,calculator,nearbyAccounts,decisionReasons} from "/revenue.js";
import {renderPerformance,drillRecords,renderAccountMatrix} from "/performance-ui.js";
import {accountMatrix,dealHealth,serviceCategories} from "/performance.js";
import {commercialAlerts,noteSource,validDate,compatibleScope,closedTask,closedDeal,commercialIssues,recordedEstimate,dealLifecycle,cancelledTask,knownEstimate,validRecordScope,portfolioFinance,sumMoney,moneyAmount,decimalNumber,quotationBasis,quotedAmount} from "/intelligence.js";
import {captureSource,captureProposals,captureMatch,captureDeals,planCapture} from "/capture-plan.js";
import {simpleCaptureBundle} from "/capture-bundle.js";
import {territories,hunterMatch} from "/hunter.js";
import {industrialZones,industrialMatches} from "/industrial-hunter.js";
import {hunterShortlist,prospectBrief,planHunterCapture} from "/hunter-qualification.js";
import {leadSources,leadMatches,planLeadIntake} from "/lead-intake.js";
import {atlasSectors,validateAtlas,searchAtlas,atlasMatches,planAtlasCapture} from "/industrial-atlas.js";
import {createAtlasStorage,createCatalogueStorage} from "/atlas-storage.js";
import {validateGeo,geoSectors} from "/atlas-geo.js";
import {prepareTerritory,territoryAnchors} from "/territory-commander.js";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],id=()=>globalThis.crypto?.randomUUID?.()||"fsi-"+Date.now().toString(36)+Math.random().toString(36).slice(2),today=()=>new Date().toLocaleDateString("en-CA"),day=n=>{const d=new Date(today()+"T12:00:00");d.setDate(d.getDate()+n);return d.toLocaleDateString("en-CA")},esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),money=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:0}).format(Number(n)||0),empty=()=>({schemaVersion:6,companies:[],contacts:[],sites:[],equipment:[],opportunities:[],tasks:[],activities:[],settings:{territory:"South Wales, West Wales, South Gloucestershire, Bristol and Herefordshire"}});
const coverageSelections=new Map();
const coverageSelection=cid=>coverageSelections.get(cid)||{site:"",arm:""};
const entry = new URLSearchParams(location.search).get("start");
let activeLane="",focusFromRadar=false,radarRecord="";const accountViews=new Map();
let state=empty(),version=null,view=entry==="360"?"radar360":"work",tab="prospects",selected="",draft={},queue=Promise.resolve(),toastTimer;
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
const doneTask=closedTask;
const closedOpportunity=closedDeal;
const openTaskCount=()=>state.tasks.filter(t=>!doneTask(t)).length;
const actionDraftKey="fsi-action-draft-v1";
function readActionDraft(cid){try{return JSON.parse(sessionStorage.getItem(actionDraftKey)||"{}")[cid]||null;}catch{return null;}}
function writeActionDraft(cid,data){try{const drafts=JSON.parse(sessionStorage.getItem(actionDraftKey)||"{}");if(data)drafts[cid]=data;else delete drafts[cid];sessionStorage.setItem(actionDraftKey,JSON.stringify(drafts));return true;}catch{return false;}}

function clueFields(prefix,pending={},cid=""){
 const r=radar(state,today()).find(x=>x.companyId===cid);
 return '<details class="sell-more radar-capture" '+(pending.commercialClue||r?"open":"")+'><summary>Revenue Radar · commercial clue</summary>'+(r?'<div class="radar-evidence"><b>'+esc(r.kind)+'</b><p>'+esc(r.reason)+'</p><small>'+esc(r.source)+'</small><label class="checkrow"><input type="checkbox" id="'+prefix+'radar-reviewed" data-radar-key="'+esc(r.id)+'" '+(pending.radarReviewedKey===r.id?"checked":"")+'> I reviewed this signal; no separate reminder needed unless entered above</label></div>':"")+
 '<p class="muted">Optional. Flag a genuine observation. Your existing note is the evidence.</p>'+selectField(prefix,"clue","What did you learn?",[["","No new commercial clue"],...clueTypes.map(k=>[k,k])],pending.commercialClue||"")+perfField(prefix,"clue-date","Review date if confirmed",pending.clueReviewDate||"","date")+'</details>';
}

function captureActionDraft(){if(!interactionCompany||!$("#interaction-title"))return;const value=k=>$("#interaction-"+k)?.value||"";const data={activityId:interactionActivityId,siteId:value("siteId"),type:value("type"),outcome:value("outcome"),performedRole:value("performed-role"),decisionMaker:!!$("#interaction-decision-maker")?.checked,title:value("title"),notes:value("notes"),next:value("next"),date:value("date"),complete:value("complete"),commercialClue:value("clue"),clueReviewDate:value("clue-date"),radarReviewedKey:$("#interaction-radar-reviewed")?.checked?$("#interaction-radar-reviewed").dataset.radarKey:""};const stored=writeActionDraft(interactionCompany,data);$("#interaction-draft-status").textContent=stored?"Draft retained in this browser tab until saved.":"Draft storage unavailable; keep this page open.";}
async function interactionModal(taskId="",initialType="",compact=false,routedContact=""){
 const c=company(selected);if(!c)return;
 interactionCompany=c.id;const previous=readActionDraft(c.id),saved=previous&&state.activities.some(a=>a.id===previous.activityId&&a.companyId===c.id);
 if(saved)writeActionDraft(c.id,null);
 const pending=previous&&!saved?previous:null;
 interactionActivityId=pending?.activityId||id();
 const tasks=state.tasks.filter(t=>t.companyId===c.id&&!doneTask(t)&&!["site-survey","part-ex-valuation"].includes(calType(t))).sort((a,b)=>String(a.dueDate||"9999").localeCompare(String(b.dueDate||"9999")));
 const task=tasks.find(t=>t.id===taskId);
 const kind=initialType||({call:"call","intro email":"email","customer-visit":"site-visit"}[String(task?.eventType||task?.type||"").toLowerCase()])||"call";
 const types=[["call","Telephone call"],["email","Email / correspondence"],["meeting","Meeting"],["site-visit","Site visit"],["note","General note"]];
 const chosen=pending?pending.complete||"":task?.id||"";
 const deal=task?.opportunityId?state.opportunities.find(o=>o.id===task.opportunityId&&o.companyId===c.id&&compatibleScope(state,c.id,task.siteId,o.siteId)):null;
 const sid=pending?pending.siteId||"":task?.siteId||deal?.siteId||(task?"":coverageSelection(c.id).site);
 const candidates=state.contacts.filter(x=>x.companyId===c.id&&(!sid||!x.siteId||x.siteId===sid));
 const contact=candidates.find(x=>x.id===routedContact)||(sid&&candidates.find(x=>x.siteId===sid))||candidates.find(x=>x.isPrimary)||candidates[0],phone=String(contact?.phone||"").trim();
 modal("Record outcome",name(c)+" · Record once, move the work forward.",
 '<p class="muted" id="interaction-draft-status">'+(pending?"Recovered an unsaved draft for this company. Review which original action it completes before saving.":"Your draft stays in this tab if you refresh.")+'</p>'
 +'<div class="field"><label>Interaction type</label><select id="interaction-type">'+types.map(([k,label])=>'<option value="'+k+'"'+(k===(pending?.type||kind)?" selected":"")+'>'+label+'</option>').join("")+'</select></div>'
 +selectField("interaction-","siteId","Location / depot",siteOptions(c.id),sid).replace("<label>","<label for=\"interaction-siteId\">")
 +(phone?'<p><a class="btn" href="tel:'+esc(phone.replace(/[^+0-9]/g,""))+'">Call '+esc(contact?.name||name(c))+' · '+esc(phone)+'</a></p>':"")
 +'<div class="field" id="call-outcome-field"><label>Call result (optional)</label><select id="interaction-outcome">'+[["","Choose result"],["connected","Spoke to contact"],["no-answer","No answer"],["voicemail","Left voicemail"],["callback","Requested callback"],["not-interested","Not interested"]].map(([v,label])=>'<option value="'+v+'"'+(v===(pending?.outcome||"")?" selected":"")+'>'+label+'</option>').join("")+'</select></div>'
 +roleInput("interaction-","performed-role","Who performed this interaction?",pending?.performedRole||"unknown")+'<label class="checkrow"><input id="interaction-decision-maker" type="checkbox" '+(pending?.decisionMaker?"checked":"")+'> Confirmed decision-maker conversation (connected call only)</label>'
 +'<div class="field"><label>What happened? (notes or subject required unless call result selected)</label><textarea id="interaction-notes" rows="4" placeholder="Dictate or type what happened, requirements and the next step.">'+esc(pending?.notes||"")+'</textarea></div>'
 +'<div class="field"><label>Short subject (optional)</label><input id="interaction-title" value="'+esc(pending?.title||task?.title||"")+'"></div>'
 +'<div class="field"><label>Complete an existing action (optional)</label><select id="interaction-complete"><option value="">Leave existing actions open</option>'+tasks.map(t=>'<option value="'+esc(t.id)+'"'+(t.id===chosen?" selected":"")+'>'+esc(t.title||"Follow-up")+' · '+esc(t.dueDate||"No date")+'</option>').join("")+'</select></div>'
 +'<div class="field"><label>Next action (optional)</label><input id="interaction-next" value="'+esc(pending?.next||"")+'" placeholder="e.g. Send quotation or arrange site survey"></div>'
 +'<div class="field"><label>Next action due date</label><input id="interaction-date" type="date" value="'+esc(pending?.date||day(2))+'"></div>'+clueFields("interaction-",pending||{},c.id),
 '<button class="btn" data-close>Keep draft & close</button><button class="btn" data-discard-outcome>Discard draft</button><button class="btn" data-save-interaction>Save outcome only</button><button class="primary" data-save-and-capture>Save &amp; prepare CRM updates</button>');
 const updateCallField=()=>{$("#call-outcome-field").hidden=$("#interaction-type").value!=="call";};updateCallField();$("#interaction-type").addEventListener("change",updateCallField);
 for(const input of $$("#modal input,#modal select,#modal textarea")){input.addEventListener("input",captureActionDraft);input.addEventListener("change",captureActionDraft);}if(compact)compactInteraction(c,task);
}
async function saveInteraction(){
 const c=company(interactionCompany);if(!c||selected!==c.id)return toast("Open the correct company record before saving.");
 const value=k=>$("#interaction-"+k)?.value?.trim()||"",typeValue=value("type")||"note",notes=value("notes"),next=value("next"),due=value("date"),title=value("title")||({"call":"Telephone call","email":"Correspondence","meeting":"Meeting","site-visit":"Site visit","note":"General note"}[typeValue]||"Interaction");
 const outcome=typeValue==="call"?value("outcome"):"";if(!notes&&!value("title")&&!outcome)return toast("Record a few words or select a call result.");
 if(next&&!due)return toast("Choose a date for the next action.");const commercialClue=value("clue"),clueReviewDate=value("clue-date"),radarReviewedKey=$("#interaction-radar-reviewed")?.checked?$("#interaction-radar-reviewed").dataset.radarKey:"";if(commercialClue&&(!clueTypes.includes(commercialClue)||!notes))return toast("A commercial clue requires your actual conversation note.");if(clueReviewDate&&(!commercialClue||!validDate(clueReviewDate)))return toast("Choose a clue and a valid review date.");if(radarReviewedKey&&(!notes||!radar(state,today()).some(r=>r.id===radarReviewedKey&&r.companyId===c.id)))return toast("Record the review outcome in notes before marking the signal reviewed.");
 const taskId=value("complete"),task=taskId?state.tasks.find(t=>t.id===taskId&&t.companyId===c.id&&!doneTask(t)):null;
 if(taskId&&!task)return toast("The selected action is no longer open. Reload and review before saving.");
 const siteId=value("siteId");if(siteId&&!siteFor(state.sites,c.id,siteId)||task?.siteId&&task.siteId!==siteId)return toast("Choose the site that matches the original action.");
 const linkedDeal=task?.opportunityId?state.opportunities.find(o=>o.id===task.opportunityId&&o.companyId===c.id&&compatibleScope(state,c.id,siteId,o.siteId)):null;
 if(task?.opportunityId&&!linkedDeal)return toast("Correct the original action’s company or depot link before recording its outcome.");
 captureActionDraft();
 if(state.activities.some(a=>a.id===interactionActivityId&&a.companyId===c.id)){writeActionDraft(c.id,null);close();render();return toast("This outcome is already saved.");}
 const now=new Date().toISOString(),activityId=interactionActivityId;
 state.activities.unshift({id:activityId,companyId:c.id,companyName:name(c),siteId,type:typeValue,title,subject:title,description:([{"connected":"Spoke to contact","no-answer":"No answer","voicemail":"Left voicemail","callback":"Requested callback","not-interested":"Not interested"}[outcome],notes].filter(Boolean).join(" · ")),notes,outcome,performedRole:value("performed-role")||"unknown",decisionMakerConfirmed:outcome==="connected"&&!!$("#interaction-decision-maker")?.checked,source:"company-record",commercialClue,clueReviewDate,radarReviewedKey,completedTaskId:task?.id||"",opportunityId:linkedDeal?.id||"",createdAt:now,updatedAt:now});
 if(task){task.status="completed";task.completedAt=now;task.updatedAt=now;task.outcomeActivityId=activityId;}
 if(next)state.tasks.unshift({id:activityId+"-next",companyId:c.id,companyName:name(c),siteId,title:next,dueDate:due,status:"open",type:"follow-up",sourceActivityId:activityId,radarKey:radarReviewedKey,opportunityId:linkedDeal?.id||"",createdAt:now,updatedAt:now});
 if(await save()){writeActionDraft(c.id,null);const returnTo=sellingReturn;close();if(returnTo){view=returnTo;selected="";sellingReturn="";}render();toast("Outcome saved"+(task?", original action completed":"")+(next?", next action created":"")+".");return activityId;}
 else toast("Save not confirmed. Your draft remains in this tab; reload to check saved records.");
}
function openTaskOutcome(taskId){
 const task=state.tasks.find(t=>t.id===taskId&&!doneTask(t));if(!task)return toast("This action is no longer open.");
 if(["site-survey","part-ex-valuation"].includes(calType(task))){openCalendarEvent(taskId);return;}
 const c=company(task.companyId);if(!c){openCalendarEvent(taskId);return;}
 if(view==="work"){selected=c.id;interactionModal(taskId,"",true);sellingReturn="work";return;}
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
const priceLabel=o=>quotedAmount(o)!==null?exactMoney(quotedAmount(o))+(quotationBasis(o)==="One-off"?"":quotationBasis(o)?" / "+quotationBasis(o).replace("Per ","").toLowerCase():" · basis unconfirmed"):"Not yet quoted";
function opportunityError(o){
 for(const k of ["value","quotedValue","grossProfit"]){if(o[k]!=null&&o[k]!==""&&moneyAmount(o[k],{allowNegative:k==="grossProfit"})===null)return "Use valid GBP amounts with at most two decimal places.";}for(const k of ["quantity","probability","quoteValidity"]){if(o[k]!=null&&o[k]!==""&&(decimalNumber(o[k])===null||decimalNumber(o[k])<0))return "Quantities, probability and validity must be valid non-negative numbers.";}
 if(Number(o.probability)>100)return "Probability must be between 0 and 100.";
 if(!Number.isInteger(Number(o.quantity||0))||!Number.isInteger(Number(o.quoteValidity||0)))return "Quantity and quote validity must be whole numbers.";
 return "";
}
function go(v){sellingReturn="";modePage=0;view=v;selected="";$("#sidebar").classList.remove("open");render();}
function heading(t,s,btn=true){return '<div class="heading"><div><div class="eyebrow">FSI COMMERCIAL WORKSPACE</div><h1>'+t+'</h1><p>'+s+'</p></div>'+(btn?'<button class="primary" id="page-new">＋ New record</button>':'')+'</div>';}
function kpi(l,v,f,i,t,a){return '<div class="kpi" style="--tint:'+t+';--accent:'+a+'"><div class="kpi-top"><span>'+l+'</span><span class="kpi-icon">'+i+'</span></div><div class="kpi-value">'+v+'</div><small>'+f+'</small></div>';}
function table(items){if(!items.length)return '<div class="empty"><div class="emptyicon">▦</div><b>No records here yet</b><p>Add a business to start building your CRM.</p><button class="primary" id="quick-prospect">＋ Add a prospect</button></div>';return '<table><thead><tr><th>Business</th><th>Location</th><th>Contact</th><th>Added</th><th>Status</th></tr></thead><tbody>'+items.map(c=>{const ct=primaryContact(c.id);return '<tr data-company="'+esc(c.id)+'"><td><div class="company"><span class="symbol">'+esc(name(c).split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase())+'</span><span><b>'+esc(name(c))+'</b><small>'+esc(c.website||"Company record")+'</small></span></div></td><td>'+esc(c.town||c.location||"—")+'</td><td>'+esc(ct?.name||ct?.email||"Not yet added")+'</td><td>'+esc(c.createdAt?new Date(c.createdAt).toLocaleDateString("en-GB"):"—")+'</td><td><span class="pill '+type(c)+'">'+(type(c)==="customer"?"Customer":"Prospect")+'</span></td></tr>';}).join("")+'</tbody></table>';}
function contacts(items){
 if(!items.length)return '<div class="empty"><b>No contacts yet</b><p>Add a prospect or customer and attach a contact.</p><button class="primary" data-create="contact">＋ Add a contact</button></div>';
 return '<div class="toolbar"><span class="muted">'+items.length+' linked contacts</span><button class="primary" data-create="contact">＋ Add contact</button></div><table><thead><tr><th>Contact</th><th>Company</th><th>Job title</th><th>Email</th><th>Telephone</th><th>Primary</th></tr></thead><tbody>'+items.map(c=>'<tr><td><b>'+esc(c.name||"Unnamed")+'</b></td><td>'+esc(c.companyName||name(company(c.companyId)))+'</td><td>'+esc(c.jobTitle||"—")+'</td><td>'+esc(c.email||"—")+'</td><td>'+esc(c.phone||"—")+'</td><td>'+(c.isPrimary?'<span class="pill customer">Primary</span>':'<button class="btn" data-primary-contact="'+esc(c.id)+'">Make primary</button>')+'</td></tr>').join("")+'</tbody></table>';
}
function sites(items){if(!items.length)return '<div class="empty"><b>No sites yet</b><p>Record customer locations and depots here.</p></div>';return '<table><thead><tr><th>Site</th><th>Company</th><th>Address</th></tr></thead><tbody>'+items.map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.companyName||"—")+'</td><td>'+esc(s.address||"—")+'</td></tr>').join("")+'</tbody></table>';}

// AI proposes new linked records only; the salesperson reviews each item.
function reviewable(a){return a&&a.companyId&&company(a.companyId)&&!a.aiReviewedAt&&String(a.notes||a.description||a.body||"").trim().length>=15&&!["prospect-created","system","ai-review","market-signal","sale-decision"].includes(a.type);}
function intelligencePanel(){
 const highlighted=new Set(priorities(state,today()).filter(r=>!r.taskId).slice(0,5).map(r=>r.id));const alerts=commercialAlerts(state,today()).filter(a=>!highlighted.has(a.id)),pending=state.activities.filter(reviewable).sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))),size=5,pages=Math.max(1,Math.ceil(alerts.length/size));
 alertPage=Math.min(alertPage,pages-1);
 const rows=alerts.slice(alertPage*size,(alertPage+1)*size).map(a=>'<div class="signal-row"><div><b>'+esc(a.title)+'</b><small>'+esc(a.companyName)+' · '+esc(a.reason)+'</small><small>'+ (a.existingActions?esc(a.existingActions+" existing open action(s) · review before adding another"):"No existing open action")+'</small></div><button class="btn" data-signal-company="'+esc(a.companyId)+'">Review account</button></div>').join("");
 const reviews=pending.slice(0,3).map(a=>'<div class="signal-row"><div><b>'+esc(name(company(a.companyId)))+'</b><small>'+esc(noteSource(a).slice(0,110))+'</small></div><button class="btn" data-ai-capture="'+esc(a.id)+'">Prepare updates</button></div>').join("");
 return '<section class="panel intelligence-panel"><div class="panelhead"><div><h2>Commercial intelligence</h2><p>Recorded dates and activity, not AI guesses. No automatic tasks.</p></div><span class="pill">'+alerts.length+' signals</span></div><div class="panelbody">'+(rows||'<p class="muted">No dated commercial signals yet. Record contract, service and training review dates on equipment.</p>')+(alerts.length>size?'<div class="toolbar"><button class="btn" data-alert-page="-1" '+(!alertPage?"disabled":"")+'>Previous</button><span class="muted">'+(alertPage*size+1)+'–'+Math.min((alertPage+1)*size,alerts.length)+' of '+alerts.length+'</span><button class="btn" data-alert-page="1" '+(alertPage>=pages-1?"disabled":"")+'>Next</button></div>':"")+'<h3>Notes ready for review · '+pending.length+'</h3><p class="muted">Latest three. Review any saved activity from its company record.</p>'+(reviews||'<p class="muted">No unreviewed notes.</p>')+'</div></section>';
}
function captureForm(activity,result){
 const c=company(activity.companyId);if(!c)return;
 const proposals=captureProposals(result.proposals,activity),deals=captureDeals(state,activity),newDeals=proposals.filter(p=>p.kind==="opportunity"&&!captureMatch(state,activity,p)),linkedTasks=state.tasks.filter(t=>t.companyId===c.id&&t.sourceActivityId===activity.id&&!t.aiCaptureKind&&!doneTask(t));
 const bundle=simpleCaptureBundle(state,activity,proposals);
 captureReview={activityId:activity.id,companyId:c.id,version,proposals,bundle};
 const labels={opportunity:"Potential opportunity · value not confirmed",equipment:"Reported fleet · not a verified asset",task:"Follow-up reminder"};
 const rows=proposals.map((p,i)=>{const exists=p.kind==="task"?state.tasks.some(t=>t.id===activity.id+"-capture-"+p.key):captureMatch(state,activity,p),off=exists?"disabled":"";
 const linkChoices=[["","No specific opportunity"],...deals.map(o=>[o.id,"Existing: "+(o.title||o.name)]),...newDeals.map(o=>["new:"+o.key,"New: "+o.title])];
 return '<div class="capture-proposal"><label class="checkrow"><input type="checkbox" id="cap-check-'+i+'" '+off+'> '+esc(labels[p.kind])+'</label><label>Review / edit description</label><input id="cap-title-'+i+'" maxlength="180" value="'+esc(p.title)+'" '+off+'><small>Evidence: “'+esc(p.evidence)+'”</small>'+(p.kind==="task"?'<label>Confirm follow-up date</label><input id="cap-date-'+i+'" type="date" value="'+esc(p.dueDate)+'" '+off+'><label>Connect to opportunity (optional)</label><select id="cap-link-'+i+'" '+off+'>'+linkChoices.map(([k,l])=>'<option value="'+esc(k)+'" '+(k&&k===activity.opportunityId?'selected':'')+'>'+esc(l)+'</option>').join("")+'</select>'+(linkedTasks.length?'<label class="checkrow"><input type="checkbox" id="cap-separate-'+i+'"> This is separate from the existing action(s): '+esc(linkedTasks.map(t=>t.title).join("; "))+'</label>':""):"")+(exists?'<p class="muted">Matching record already exists. No duplicate will be created.</p>':"")+'</div>';}).join("");
 modal("Intelligent Capture · review proposed updates",name(c)+" · "+(activity.siteId?(siteFor(state.sites,c.id,activity.siteId)?.name||"Recorded depot"):"No specific depot")+" · Nothing saved until approved.",
 '<div class="capture-source"><b>Saved conversation</b><p>'+esc(captureSource(activity))+'</p></div><p>'+esc(result.summary||"Review the extracted suggestions.")+'</p>'+(result.diagnostics?'<p class="muted">Grounded AI proposals: '+result.diagnostics.providerAccepted+' · Explicit dated reminders checked by commercial rules: '+result.diagnostics.explicitDatedTasks+'</p>':"")+(bundle?'<div class="capture-source"><b>Ready to approve together</b><p>'+esc(bundle[0].title)+'</p><p>'+esc(bundle[1].title)+' · '+esc(bundle[1].dueDate)+' · linked to the new opportunity</p><p>Review both items and their source evidence below. No price, booking or email is inferred.</p></div>':"")+rows+(proposals.length?"":'<p class="muted">No evidence-backed proposals. You can still use the normal company record.</p>')+(Array.isArray(result.questions)&&result.questions.length?'<h3>Clarify before proceeding</h3><ul>'+result.questions.map(q=>'<li>'+esc(q)+'</li>').join("")+'</ul>':"")+'<p id="capture-status" class="muted">Select only what you want saved. Existing records are not overwritten. Confirm dates and links yourself.</p>',
 '<button class="btn" data-close>Cancel</button><button class="btn" data-capture-reviewed>Mark reviewed only</button><button class="btn" data-capture-approve>Approve selected</button>'+(bundle?'<button class="primary" data-capture-bundle>Approve both &amp; link</button>':""));
}
async function prepareCapture(activityId){
 if(captureBusy||mutationBusy||!storageLoaded)return;
 const activity=state.activities.find(a=>a.id===activityId),c=activity&&company(activity.companyId);
 if(!activity||!c)return toast("Saved note not found.");
 if(activity.aiReviewedAt)return toast("This note has already been reviewed. Open the linked records to make changes.");
 if(Array.isArray(activity.aiPendingProposals)&&activity.aiPendingProposals.length&&activity.aiCaptureSource===captureSource(activity))return captureForm(activity,{proposals:activity.aiPendingProposals,summary:"Continue reviewing the saved suggestions. Previously approved records are retained.",questions:[]});
 const key=JSON.stringify([version,activityId]),cached=captureCache.get(key);
 if(cached&&cached.expires>Date.now())return captureForm(activity,cached.result);
 if(Date.now()<captureCooldown)return toast("Free AI is cooling down. Use the company record manually or try again shortly.");
 captureBusy=true;const requestVersion=version;
 modal("Preparing CRM updates",name(c)+" · Reading the saved activity.",
 '<div id="capture-loading"><p>Checking this note for separate opportunities, reported fleet and follow-ups.</p><p class="muted">One free-tier AI request. No changes will be made automatically.</p></div>',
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
async function approveCapture(reviewOnly=false,bundleMode=false){
 const review=captureReview;if(!review||review.version!==version)return toast("CRM changed. Reload and review the note again.");
 const activity=state.activities.find(a=>a.id===review.activityId&&a.companyId===review.companyId),c=company(review.companyId);
 if(!activity||!c||activity.aiReviewedAt)return toast("This note is no longer available for review.");
 const now=new Date().toISOString();let plan;
 if(reviewOnly){if(!confirm("Mark this note reviewed without creating records?"))return;plan={records:[],activityPatch:{aiReviewedAt:now,aiApprovedIds:activity.aiApprovedIds||[],aiPendingProposals:[]}};}
 else {
  const choices=bundleMode?simpleCaptureBundle(state,activity,review.proposals):review.proposals.flatMap((p,i)=>$("#cap-check-"+i)?.checked?[{key:p.key,title:$("#cap-title-"+i)?.value,dueDate:$("#cap-date-"+i)?.value||"",link:$("#cap-link-"+i)?.value||"",confirmSeparate:!!$("#cap-separate-"+i)?.checked}]:[]);
  if(bundleMode&&(!choices||choices.some(choice=>{const i=review.proposals.findIndex(p=>p.key===choice.key);return $("#cap-title-"+i)?.value!==choice.title||(review.proposals[i].kind==="task"&&($("#cap-date-"+i)?.value!==choice.dueDate||$("#cap-link-"+i)?.value))||$("#cap-check-"+i)?.checked;})))return toast("The proposals have been edited or selected. Use Approve selected to review your changes.");
  try{plan=planCapture(state,activity.id,review.proposals,choices,now);}catch(e){return toast(e.message);}
 }
 for(const {collection,record} of plan.records)state[collection].unshift(record);
 Object.assign(activity,plan.activityPatch);
 if(await save()){captureReview=null;close();render();toast(plan.records.length+" approved CRM record(s) saved; "+(plan.activityPatch.aiPendingProposals?.length?"remaining suggestions available for review.":"note marked reviewed."));}
 else $("#capture-status").textContent="Save not confirmed. Your selections remain here. Reload to verify before retrying.";
}
function siteOptions(cid){return [["","No specific site recorded"],...sitesFor(state.sites,cid).map(s=>[s.id,s.name||s.postcode||"Site"])];}
function editEquipmentRecord(eid){
 const e=state.equipment.find(x=>x.id===eid);if(!e)return;
 const fields=[["make","Manufacturer"],["model","Model / description"],["serial","Serial number"],["incumbentSupplier","Current supplier (if confirmed)"],["contractEndDate","Hire contract end"],["serviceDueDate","Service due"],["trainingReviewDate","Training review"]];
 modal("Edit equipment",name(company(e.companyId))+" · Enter only known dates.",
 selectField("fleet-","siteId","Location / depot",siteOptions(e.companyId),e.siteId)+" "+selectField("fleet-","supplierRelationship","Supplier relationship",[["","Unknown"],["own","Our company"],["external","External supplier"]],e.supplierRelationship)+fields.map(([k,l])=>'<div class="field"><label>'+l+'</label><input id="fleet-'+k+'" type="'+(k.endsWith("Date")?"date":"text")+'" value="'+esc(e[k]||(k==="make"?e.brand:k==="serial"?e.serialNumber:k==="model"?e.name:"")||"")+'"></div>').join(""),
 '<button class="btn" data-close>Cancel</button><button class="primary" data-save-equipment="'+esc(eid)+'">Save equipment</button>');
}
async function saveEquipmentRecord(eid){
 const e=state.equipment.find(x=>x.id===eid);if(!e)return;
 const fields=["make","model","serial","siteId","incumbentSupplier","supplierRelationship","contractEndDate","serviceDueDate","trainingReviewDate"],data=Object.fromEntries(fields.map(k=>[k,$("#fleet-"+k)?.value.trim()||""]));
 if(!data.model)return toast("Enter a model or description.");if(data.siteId&&!siteFor(state.sites,e.companyId,data.siteId))return toast("Choose a site for this company.");if(!["","own","external"].includes(data.supplierRelationship)||data.supplierRelationship==="external"&&!data.incumbentSupplier)return toast("Confirm the external supplier name or leave the relationship unknown.");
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
 if(data.bookedValue!==null&&moneyAmount(data.bookedValue)===null)return "Enter a valid booked total or leave blank.";
 if(["qualifiedAt","closedAt","realisedGpDate"].some(k=>data[k]&&(!validDate(data[k])||data[k]>today())))return "Use a valid actual date, not a future date.";
 if(data.bookedValue!==null&&stage!=="Won")return "Only a confirmed won opportunity may carry booked value. Clear the amount or mark won.";if(data.realisedGp!==null&&(moneyAmount(data.realisedGp,{allowNegative:true})===null||stage!=="Won"||!data.realisedGpDate))return "Realised GP needs a valid confirmed amount, date and won stage.";if(data.realisedGp===null&&data.realisedGpDate)return "Enter a verified GP amount or clear its date.";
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
function selectCoverage(cid,sid,arm=""){
 const c=company(cid);if(!c||cid!==selected||sid&&!siteFor(state.sites,cid,sid))return;
 const y=window.scrollY;coverageSelections.set(cid,{site:sid,arm});render();window.scrollTo(0,y);
 const button=$$("[data-coverage-arm],[data-coverage-site]").find(b=>arm?b.dataset.coverageArm===arm:b.dataset.coverageSite===sid);
 button?.focus({preventScroll:true});
}
function openCoverageArm(cid,armId){
 const c=company(cid);if(!c||selected!==cid)return;
 const current=coverageSelection(cid),model=coverageModel(state,c,current.site,today()),arm=model.rows.find(x=>x.id===armId);if(!arm)return;
 const target=model.site||c,record=target.serviceCoverage?.[armId]||{};
 const options=[["","Use linked CRM evidence"],...manualCoverageStatuses.map(k=>[k,coverageStatuses[k]])];
 const field=(id,label,input)=>'<div class="field"><label for="coverage-'+id+'">'+label+'</label>'+input+'</div>';
 const input=(id,type,val,length=240)=>'<input id="coverage-'+id+'" type="'+type+'" value="'+esc(val||"")+'" maxlength="'+length+'">';
 const pick=(id,label,items,value)=>selectField("coverage-",id,label,items,value).replace("<label>","<label for=\"coverage-"+id+"\">");
 const contacts=model.contacts.map(x=>[x.id,[x.name||"Contact",x.jobTitle].filter(Boolean).join(" · ")]);
 const activities=state.activities.filter(a=>a.companyId===cid&&(!model.scope||a.siteId===model.scope)).sort((a,b)=>String(b.createdAt||"").localeCompare(a.createdAt||""));
 const retained=activities.find(a=>a.id===record.activityId);
 const visible=activities.slice(0,30);if(retained&&!visible.includes(retained))visible.push(retained);
 const evidence=visible.map(a=>[a.id,[String(a.createdAt||"").slice(0,10),String(a.title||a.notes||a.description||a.type||"Note").slice(0,85)].filter(Boolean).join(" · ")]);
 const scope=model.site?.name||model.site?.postcode||"Account as a whole";
 modal(arm.title,name(c)+' · '+scope,'<p>'+esc(arm.scope)+'</p>'
 +pick("status","Confirm where we stand",options,record.status)
 +field("note","Evidence or exact service (required to confirm)",input("note","text",record.note))
 +field("supplier","Other supplier (if known)",input("supplier","text",record.supplier,120))
 +pick("contact","Contact for this service",[["","Not recorded"],...contacts],record.contactId)
 +pick("date-kind","Confirmed date type",[["review","Review date"],["agreement-end","Agreement ends"]],record.dateKind||"review")
 +field("review-date","Confirmed date (optional)",input("review-date","date",record.reviewDate))
 +pick("activity","Link an existing CRM note",[["","No linked note"],...evidence],record.activityId)
 +'<p id="coverage-message" role="status"></p>',
 '<button class="btn" data-close>Close</button><button class="primary" data-coverage-save="'+armId+'" data-coverage-company="'+esc(cid)+'" data-coverage-edit-site="'+esc(model.scope)+'">Save coverage</button>');
}
const saveCoverageArm=guardedMutation(async(cid,armId,sid="")=>{
 const c=company(cid),site=siteFor(state.sites,cid,sid);if(!c||selected!==cid||sid&&!site||!coverageArms.some(a=>a.id===armId))return;
 const target=site||c,read=k=>$("#coverage-"+k)?.value.trim()||"";
 const status=read("status"),note=evidenceText(read("note")),reviewDate=read("review-date"),contactId=read("contact"),activityId=read("activity");
 const fail=message=>{$("#coverage-message").textContent=message;};
 if(status&&(!manualCoverageStatuses.includes(status)||!note))return fail("Add a short note confirming the exact service or supplier.");
 if(status&&reviewDate&&!validDate(reviewDate))return fail("Enter a valid confirmed date.");
 if(status&&contactId&&!state.contacts.some(r=>r.id===contactId&&r.companyId===cid))return fail("Choose a contact from this account.");
 if(status&&activityId&&!state.activities.some(r=>r.id===activityId&&r.companyId===cid&&(!sid||r.siteId===sid)))return fail("Choose a note from this location.");
 if(!status&&!target.serviceCoverage?.[armId]){close();return;}
 const next={...target.serviceCoverage};
 if(status)next[armId]={status,note,reviewDate,dateKind:read("date-kind")==="agreement-end"?"agreement-end":"review",supplier:status==="supplied"?"":read("supplier").slice(0,120),contactId,activityId,checkedAt:new Date().toISOString()};else delete next[armId];
 target.serviceCoverage=next;
 if(await save()){close();selectCoverage(cid,sid,armId);toast("Service coverage saved.");}else fail("Not saved. Your note is still here.");
});
function openCoverageNote(aid){
 const a=state.activities.find(x=>x.id===aid&&x.companyId===selected);
 const sid=coverageSelection(selected).site;
 if(!a||sid&&a.siteId!==sid)return;
 modal(a.title||"Saved evidence note",String(a.createdAt||"").slice(0,10),'<p style="white-space:pre-wrap">'+esc(a.notes||a.description||a.body||"No note text recorded.")+'</p>','<button class="primary" data-close>Done</button>');
}
function openMatrixCell(cid,cat){
 const row=accountMatrix(state,today()).find(r=>r.company.id===cid),cell=row?.cells.find(c=>c.cat===cat);if(!row||!cell)return;
 const body='<p><b>'+esc(cat)+'</b> · '+esc(cell.label)+'</p>'+cell.opportunities.map(oid=>{const o=state.opportunities.find(x=>x.id===oid);return o?'<div class="signal-row"><div><b>'+esc(o.title||o.name)+'</b><small>'+esc(o.stage||o.status)+'</small></div><button class="btn" data-opp-edit="'+esc(oid)+'">Inspect deal</button></div>':"";}).join("")+cell.equipment.map(eid=>'<div class="signal-row"><span>Recorded equipment review</span><button class="btn" data-edit-equipment="'+esc(eid)+'">Review dates</button></div>').join("")+(cell.status==="unknown"?'<p class="muted">No verified evidence. Review the account before treating this category as a lead.</p>':"");
 modal("Account growth evidence",name(row.company),body,'<button class="btn" data-close>Close</button><button class="primary" data-signal-company="'+esc(cid)+'">Open account</button>');
}


let researchTerm="warehousing manufacturing",researchArea="South Wales",signalCompanyId="";
function researchLinksHtml(links){return links.map(l=>'<a class="btn research-link" href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.label)+' ↗</a>').join("");}

let marketFeed=null,marketBusy=false,marketSelected=null;
const marketNameKey=s=>String(s||"").toLowerCase().replace(/\b(limited|ltd|plc|llp)\b/g,"").replace(/[^a-z0-9]/g,"");
function marketSeen(m){return state.activities.find(a=>a.marketProcessId===m.id&&a.marketReleaseId===m.releaseId);}
function marketBody(){
 if(!marketFeed)return '<p role="status">Searching published notices…</p>';
 const rows=Array.isArray(marketFeed.signals)?marketFeed.signals:[];
 const source=esc(marketFeed.source||"Find a Tender");const captured=rows.filter(marketSeen).length;
 return '<div class="market-summary"><div><small>Notices checked</small><strong>'+esc(marketFeed.scanned||0)+'</strong></div><div><small>Matching signals</small><strong>'+rows.length+'</strong></div><div><small>Recorded revisions</small><strong>'+captured+'</strong></div></div><div class="radar-evidence"><b>'+source+'</b><p>'+esc(marketFeed.checkedAt?new Date(marketFeed.checkedAt).toLocaleString("en-GB"):"Not checked")+' · '+(marketFeed.complete?"Window scanned":"Partial scan; more notices may exist")+'</p><small>'+esc(marketFeed.scope||"")+'</small></div>'+(marketFeed.error?'<p class="error">'+esc(marketFeed.error)+'</p>':"")+
 '<div class="market-list">'+(rows.length?rows.map((m,i)=>'<article class="sell-row radar-row"><div class="sell-row-main"><small class="radar-label">'+esc(m.stage)+'</small><b>'+esc(m.buyer)+'</b><span>'+esc(m.title)+'</span><small>'+esc(m.reason)+' · '+esc(m.area)+'</small>'+(m.deadline?'<small>Published deadline: '+esc(m.deadline.slice(0,10))+'</small>':"")+(m.suppliers?.length?'<small>Recorded active award suppliers: '+esc(m.suppliers.join(", "))+'</small>':"")+(m.contractEnds?.length?'<small>Recorded active contract ends: '+esc(m.contractEnds.map(x=>x.slice(0,10)).join(", "))+'</small>':"")+'</div><div class="sell-deal"><a class="btn" href="'+esc(publicUrl(m.sourceUrl)||"https://www.find-tender.service.gov.uk/Search")+'" target="_blank" rel="noopener noreferrer">Official notice ↗</a><button class="primary" data-market-pick="'+i+'" '+(marketSeen(m)?"disabled":"")+'>'+(marketSeen(m)?"Already recorded":"Review & capture")+'</button></div></article>').join(""):'<p class="muted">No matching notices in this scan. This does not mean there are no relevant tenders.</p>')+'</div><p class="muted">'+esc(marketFeed.wales||"")+'</p><a class="btn" href="https://www.sell2wales.gov.wales/Search/Search_MainPage.aspx" target="_blank" rel="noopener noreferrer">Search Sell2Wales ↗</a><p class="muted">Public procurement data: Cabinet Office, Open Government Licence where applicable. Buyer location is not a confirmed delivery site. No tender is automatically imported.</p>';
}
async function openMarket(){
 modal("Revenue Radar · market listening","One shortlist of public commercial evidence. Review the source before adding a lead.",'<div id="market-inbox">'+marketBody()+'</div>','<button class="btn" data-close>Close</button><button class="primary" data-market-refresh>Check notices</button>');
 if(marketFeed||marketBusy)return;await refreshMarket();
}
async function refreshMarket(){
 if(marketBusy)return;marketBusy=true;const el=$("#market-inbox");if(el)el.innerHTML='<p role="status">Checking recent public notices…</p>';
 try{const res=await fetch("/api/market",{signal:AbortSignal.timeout(13000)});const data=await res.json();if(!Array.isArray(data.signals))throw Error("Invalid feed");marketFeed=data;}catch{marketFeed={signals:[],error:"Market feed unavailable. Use the official portals; existing CRM remains available.",complete:false};}
 finally{marketBusy=false;const host=$("#market-inbox");if(host)host.innerHTML=marketBody();}
}
function chooseMarket(i){
 const m=marketFeed?.signals?.[Number(i)];if(!m||marketSeen(m))return;marketSelected=m;
 const matches=state.companies.filter(c=>marketNameKey(name(c))===marketNameKey(m.buyer));
 const options=[["","Choose account or create prospect"],...(!matches.length?[["new","Create a new prospect"]]:[]),...state.companies.map(c=>[c.id,name(c)])];
 modal("Review market signal",m.buyer+' · '+m.stage,'<div class="radar-evidence"><b>'+esc(m.title)+'</b><p>'+esc(m.reason)+' · '+esc(m.area)+'</p><a href="'+esc(publicUrl(m.sourceUrl)||"https://www.find-tender.service.gov.uk/Search")+'" target="_blank" rel="noopener noreferrer">Read official notice ↗</a></div>'+selectField("mi-","account","Link to an account",options,matches.length===1?matches[0].id:"")+'<p class="muted">'+(matches.length?"A matching business exists. Use its existing account or choose another verified account.":"No exact name match; check existing records before creating a prospect.")+'</p><label class="checkrow"><input id="mi-confirm" type="checkbox"> I checked the official notice and want to keep this as research evidence</label>'+perfField("mi-","next","Optional follow-up (research / contact)", "Review procurement requirements")+perfField("mi-","due","Follow-up date",day(1),"date")+'<p class="muted">No opportunity, revenue or personal credit is created automatically. Use the official procurement contact process.</p>','<button class="btn" data-market-back>Back</button><button class="primary" data-market-capture>Save signal</button>');
}
async function captureMarket(){
 const m=marketSelected,cid=$("#mi-account")?.value,confirmChecked=$("#mi-confirm")?.checked,next=$("#mi-next")?.value.trim()||"",due=$("#mi-due")?.value||"";
 if(!m||!confirmChecked||!cid)return toast("Check the official notice and choose the account.");
 if(next&&!validDate(due))return toast("Enter a valid follow-up date.");
 if(marketSeen(m))return toast("This notice revision is already recorded.");
 const url=publicUrl(m.sourceUrl);if(!url||!m.id||!m.releaseId)return toast("Missing public source evidence.");
 let co=company(cid);const now=new Date().toISOString();
 if(cid==="new"){if(state.companies.some(c=>marketNameKey(name(c))===marketNameKey(m.buyer)))return toast("A matching company exists; choose the existing account.");const n=id();co={id:n,name:m.buyer,companyName:m.buyer,recordType:"prospect",type:"prospect",status:"prospect",source:"Public procurement",originRole:"unknown",originConfirmed:false,createdAt:now,updatedAt:now};state.companies.unshift(co);}
 if(!co)return toast("Choose a valid account.");
 const aid=id(),note=m.stage+" · "+m.title+" · "+m.reason+" · "+m.area+(m.deadline?" · published deadline "+m.deadline:"")+(m.suppliers?.length?" · recorded active award suppliers "+m.suppliers.join(", "):"")+(m.contractEnds?.length?" · recorded active contract ends "+m.contractEnds.join(", "):"");
 state.activities.unshift({id:aid,companyId:co.id,companyName:name(co),type:"market-signal",title:m.title,signalType:"Tender / procurement",description:note,notes:note,sourceUrl:url,observedDate:today(),source:"Find a Tender",marketProcessId:m.id,marketReleaseId:m.releaseId,createdAt:now});
 if(next&&!state.tasks.some(t=>t.companyId===co.id&&!doneTask(t)&&String(t.title||"").toLowerCase()===next.toLowerCase()))state.tasks.unshift({id:id(),companyId:co.id,companyName:name(co),type:"follow-up",status:"open",sourceActivityId:aid,title:next,dueDate:due,createdAt:now});
 if(await save()){marketSelected=null;close();render();toast("Market evidence saved. No opportunity inferred.");openMarket();}
}


// Hunter is an entry point to the existing CRM, not a new prospect database.
let hunterFeed=null,hunterArea="Neath Port Talbot",hunterBusy=false,hunterSelected=null;
let industrialFeed=null,industrialZone="Neath and Port Talbot",industrialBusy=false;
function industrialBody(){const f=industrialFeed;return '<div class="field"><label for="industrial-zone">Search area</label><select id="industrial-zone">'+Object.keys(industrialZones).map(z=>'<option '+(z===industrialZone?"selected":"")+'>'+esc(z)+'</option>').join("")+'</select></div><button class="primary" data-industrial-scan>Find mapped industrial premises</button><p class="muted">Research only. Check the current business occupier independently before creating a prospect. No map data is automatically stored in CRM. The public source has failed live verification; manual research remains available.</p>'+
 (f?'<p>'+esc(f.zone)+' · '+esc(f.scanned)+' mapped objects checked · '+f.facilities.length+' research candidates · '+(f.complete?"Bounded scan completed":"Partial / unavailable scan")+'</p>'+(f.error?'<p class="error">'+esc(f.error)+'</p>':"")+f.facilities.map(p=>{const match=industrialMatches(state,p.name);return '<article class="sell-row"><div class="sell-row-main"><small>'+esc(p.category)+'</small><b>'+esc(p.name)+'</b><span>'+esc(p.operatorRecorded?"Mapped operator; check independently":"Mapped site name; occupier unverified")+'</span><small>Need unknown · '+(match.length?"Possible existing account":"No exact name match")+'</small><details><summary>Qualification checklist</summary><ul>'+p.qualification.map(q=>'<li>'+esc(q)+'</li>').join("")+'</ul></details></div><div class="sell-deal"><a class="btn" href="'+esc(p.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Map source ↗</a><a class="btn" href="https://www.google.com/search?q='+encodeURIComponent(p.name+" "+f.zone+" official company website")+'" target="_blank" rel="noopener noreferrer">Verify business ↗</a>'+(match.length===1?'<button class="btn" data-signal-company="'+esc(match[0])+'">Open possible account</button>':'')+'</div></article>';}).join("")+'<p class="muted">'+esc(f.scope)+'</p>':"")+'<p class="muted">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors · ODbL</a>. Limited public Overpass service.</p>';
}
function openIndustrial(){modal("Industrial prospect discovery","Factories, warehouses and logistics premises · research before contact.",'<div id="industrial-body">'+industrialBody()+'</div>','<button class="btn" data-hunter-back>Hunter Engine</button><button class="primary" data-quick-prospect>Create independently verified prospect</button>');}
async function runIndustrial(){if(industrialBusy)return;const zone=$("#industrial-zone")?.value;if(!Object.hasOwn(industrialZones,zone))return;industrialZone=zone;industrialBusy=true;industrialFeed=null;$("#industrial-body").innerHTML='<p role="status">Checking mapped industrial facilities…</p>';try{const r=await fetch("/api/industrial-hunter?zone="+encodeURIComponent(zone),{signal:AbortSignal.timeout(13500)}),d=await r.json();if(!Array.isArray(d.facilities)||d.zone!==zone)throw Error(d.error||"Unavailable");industrialFeed=d;}catch(e){industrialFeed={zone,scanned:0,facilities:[],complete:false,error:String(e.message).slice(0,180),scope:"No results inferred."};}finally{industrialBusy=false;if($("#industrial-body"))$("#industrial-body").innerHTML=industrialBody();}}

let leadIntakeSource="website";
function openLeadIntake(source){
 if(!Object.hasOwn(leadSources,source))return;leadIntakeSource=source;
 modal(leadSources[source],source==="website"?"Record a company-level notification and prepare a call.":"Capture a business you have spotted while safely stopped.",'<div class="field"><label for="lead-name">Business name *</label><input id="lead-name" maxlength="180" autocomplete="off" placeholder="Company name from notification or sign"></div><div class="field"><label for="lead-account">CRM account</label><select id="lead-account"><option value="new">Create prospect</option></select></div><div class="field"><label for="lead-location">'+(source==="website"?"Town / premises (if known)":"Industrial estate / unit / town")+'</label><input id="lead-location" maxlength="250"></div><div class="field"><label for="lead-note">'+(source==="website"?"Notification details (business information only)":"What did you actually observe?")+'</label><textarea id="lead-note" rows="3" maxlength="2000" placeholder="'+(source==="website"?"e.g. Company notification showed a visit to equipment pages.":"e.g. Business sign, warehouse, loading bay. Dictate with your phone keyboard.")+'"></textarea></div>'+perfField("lead-","due","Call / follow-up date",source==="website"?today():day(1),"date")+'<p class="muted">User-reported evidence only. No visitor identity, equipment need, sales value, contact permission or personal sales credit is inferred. If an open follow-up of this type already exists it is retained; review its date separately.</p>','<button class="btn" data-close>Cancel</button><button class="primary" data-lead-save>Save lead &amp; follow-up</button>');
 const input=$("#lead-name"),account=$("#lead-account");input.addEventListener("input",()=>{const matches=leadMatches(state,input.value);account.innerHTML=matches.length?'<option value="">Choose matching account</option>'+matches.map(c=>'<option value="'+esc(c.id)+'">'+esc(name(c))+'</option>').join(""):'<option value="new">Create prospect</option>';});
}
async function saveLeadIntake(){
 const v=k=>$("#lead-"+k)?.value||"";let plan;
 try{plan=planLeadIntake(state,{source:leadIntakeSource,name:v("name"),choice:v("account"),location:v("location"),note:v("note"),due:v("due")},{today:today(),now:new Date().toISOString(),makeId:id});}catch(e){return toast(e.message);}
 for(const [k,r] of plan.records)state[k].unshift(r);
 if(await save()){close();render();toast(plan.existingTask?"Lead evidence saved; existing follow-up retained.":"Lead and follow-up saved.");}
}

let atlasCatalogueSource="none",atlasCatalogueWarning="",atlasSearchText="",atlasCatalogue=null,atlasFilter={districtPrefix:"",sector:"all",query:"",page:0},atlasSelected=null,atlasResults=null,atlasStorageLoaded=false,atlasStorageBusy=false,atlasStorageError="";
const atlasStorage=createAtlasStorage(),atlasAI=createAtlasAIClient(),atlasResearch=createAtlasResearchClient(),atlasFusion=createFusionClient();
let fusionVisible=[],fusionLimit=5;
let atlasCheckRow=null;
const atlasMapLink=(r,label="Check phone & site ↗")=>'<a class="btn" href="'+esc(atlasMapsUrl(r.name+" "+r.registeredOfficeDistrict))+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
function atlasSavedPanel(){
 const checks=atlasSavedChecks(state);
 if(!checks.length)return "";
 return '<details class="sell-more" '+(!atlasCatalogue?"open":"")+'><summary>Saved phone & site checks · '+checks.length+'</summary><p class="muted">Shared CRM checks, separate from the browser catalogue. Showing the latest 10.</p>'+checks.slice(0,10).map(c=>'<article class="sell-row"><div class="sell-row-main"><b>'+esc(c.name)+'</b><small>'+esc(atlasReadiness(c).label)+(c.phone?' · '+esc(c.phone):'')+'</small></div><button class="btn" data-atlas-saved-check="'+esc(c.companyNumber)+'">Open check</button></article>').join("")+'</details>';
}
function showAtlasCheck(row){
 if(!row)return;atlasCheckRow=row;
 const c=atlasCheck(state,row.companyNumber),r=atlasReadiness(c);
 const source=atlasSource(c?.source),hold=atlasContactHold(state,row),listed=!hold&&!c?atlasResearch.get(atlasCatalogue,row.companyNumber):null;
 const phone=r.call&&!hold?'<a class="primary" href="tel:'+esc(r.phone)+'">Call '+esc(c.phone)+'</a>':"";
 const visit=r.visit&&!hold?'<a class="btn" href="'+esc(atlasMapsUrl(c.site,"directions"))+'" target="_blank" rel="noopener noreferrer">Directions ↗</a>':"";
 modal("Check phone & trading site",row.name,
  '<p><b>'+esc(r.label)+'</b> · Registered office district '+esc(row.registeredOfficeDistrict)+'</p>'+
  '<div class="toolbar">'+atlasMapLink(row,"Open Google Maps ↗")+phone+visit+'</div>'+(hold?'<p><b>Review before contact:</b> '+esc(hold)+'</p>':'')+
  (listed?'<p><b>Atlas found possible public listing details.</b> Review the identity and verify with the business. Source: Overture Maps Places · '+esc(listed.retrievedDate)+'</p>'+(listed.website?'<a class="btn" href="'+esc(listed.website)+'" target="_blank" rel="noopener noreferrer">Listed website ↗</a>':''):'')+'<p>Try the company’s own website or ring the business to verify a number or site. A Maps listing alone is not confirmation.</p>'+
  '<div class="field"><label for="atlas-check-phone">Business phone</label><input id="atlas-check-phone" type="tel" inputmode="tel" value="'+esc(c?.phone||listed?.phone||"")+'"></div>'+
  '<div class="field"><label for="atlas-check-site">Trading site / postcode</label><input id="atlas-check-site" maxlength="240" value="'+esc(c?.site||listed?.site||"")+'"></div>'+
  '<div class="field"><label for="atlas-check-source">Source link (optional for listings)</label><input id="atlas-check-source" type="url" maxlength="550" value="'+esc(source)+'"></div>'+
  '<div class="field"><label for="atlas-check-status">What did you find?</label><select id="atlas-check-status">'+[["listed","Listed only"],["confirmed","Confirmed by the business"],["not-found","Not found"]].map(([k,l])=>'<option value="'+k+'" '+((c?.status||"listed")===k?"selected":"")+'>'+l+'</option>').join("")+'</select></div>'+
  '<label class="checkrow"><input id="atlas-check-contacted" type="checkbox" '+(c?.confirmedByCall?"checked":"")+'> I confirmed these details with the business by phone</label>'+
  (hold?'':'<p class="muted"><b>Call opener:</b> '+esc(atlasAdvice(atlasProfile(row.sicCodes),atlasAI.get(atlasProfile(row.sicCodes)))?.question||atlasCommercialBrief(row.sicCodes).question)+' This is a question, not a known requirement.</p>')+'<p id="atlas-check-error" class="muted" role="alert"></p>',
  '<button class="btn" data-atlas-open>Back to Atlas</button><button class="primary" data-atlas-check-save>Save check</button>');
}
async function saveQuickAtlasCheck(){
 const get=k=>$("#atlas-check-"+k)?.value||"";
 let check;try{check=planQuickCheck(state,atlasCheckRow,{phone:get("phone"),site:get("site"),source:get("source"),status:get("status"),confirmedByCall:$("#atlas-check-contacted")?.checked},new Date().toISOString());}
 catch(e){$("#atlas-check-error").textContent=e.message;return;}
 state.settings.atlasQuickChecks={...state.settings.atlasQuickChecks,[check.companyNumber]:check};
 if(await save()){if(view==="atlas")render();showAtlasCheck(atlasCheckRow);toast("Phone & site check saved.");}
 else $("#atlas-check-error").textContent="Save not confirmed. Your form is still here.";
}
function atlasAdviceText(profile,brief){const a=atlasAdvice(profile,atlasAI.get(profile));return a?"AI-assisted focus: "+a.product+" · "+a.question:"Suggested question: "+brief.question;}
async function refineAtlas(){const profiles=atlasResults?.rows.filter(r=>r.eligible&&!r.hold).map(r=>atlasProfile(r.sicCodes))||[];await atlasAI.refine(profiles);if(view!=="atlas")return;for(const el of document.querySelectorAll("[data-atlas-advice]")){const profile=el.dataset.atlasAdvice;el.textContent=atlasAdviceText(profile,atlasCommercialBrief(profile.split(",")));}}
function atlasListedHTML(r){const v=!r.hold&&!r.check?atlasResearch.get(atlasCatalogue,r.companyNumber):null;if(!v)return "";return '<small>Possible listing · Overture Maps Places · '+esc(v.retrievedDate)+'</small>'+(v.phone?'<p>Listed phone: '+esc(v.phone)+'</p>':'')+(v.site?'<p>Listed site: '+esc(v.site)+'</p>':'')+(v.website?'<a class="btn" href="'+esc(v.website)+'" target="_blank" rel="noopener noreferrer">Listed website ↗</a>':'')+'<small>Not independently verified.</small>';}
async function researchAtlas(){const current=atlasCatalogue;await atlasResearch.load(current);if(view!=="atlas"||current!==atlasCatalogue)return;for(const el of document.querySelectorAll("[data-atlas-research]")){const r=atlasResults?.rows.find(x=>x.companyNumber===el.dataset.atlasResearch);if(r)el.innerHTML=atlasListedHTML(r);}}
function fusionHTML(){
 const data=atlasFusion.get(),r=fusionSearch(data,state,atlasCatalogue,atlasFilter,fusionLimit);fusionVisible=r.rows;
 if(atlasFilter.needsArea)return "";
 if(!data)return atlasFusion.failed()?'<p class="muted">Mapped sites unavailable. Registered-company search still works.</p>':'<p class="muted" role="status">Looking for mapped businesses…</p>';
 const cards=r.rows.map(x=>{
 const focus={manufacturing:"Ask how materials and finished goods are moved.",logistics:"Ask who manages loading equipment and fleet hire.",wholesale:"Ask how stock and deliveries are handled.",waste:"Ask how material is moved and equipment maintained."}[x.sector];
 const saved=x.saved?' <small>Saved for research</small>':'';
 const website=x.website?'<a class="btn" href="'+esc(x.website)+'" target="_blank" rel="noopener noreferrer">Listed website ↗</a>':x.domain?'<a class="btn" href="'+esc("https://www.google.com/search?q="+encodeURIComponent(x.name+" "+x.domain))+'" target="_blank" rel="noopener noreferrer">Check website ↗</a>':'';
 return '<article class="atlas-site-card" data-fusion-site="'+esc(x.id)+'"><div><small class="atlas-sector">'+esc(x.sectorLabel)+(x.district?' · '+esc(x.district):'')+' · Mapped business</small><h3>'+esc(x.name)+'</h3><p>'+esc(focus)+'</p>'+(x.hold?'<p class="error">'+esc(x.hold)+'</p>':(x.phone?'<p>Listed phone: '+esc(x.phone)+'</p>':'')+(x.site?'<p>'+esc(x.site)+'</p>':'')+(x.domain?'<small>Listed domain: '+esc(x.domain)+'</small>':''))+'<p><small>Public listing · not independently verified.'+saved+'</small></p></div><div class="atlas-actions">'+(x.hold?'':website+'<a class="btn" href="'+esc(atlasMapsUrl(x.name+" "+x.latitude+","+x.longitude))+'" target="_blank" rel="noopener noreferrer">Check location ↗</a>'+(x.saved?'':'<button class="primary" data-fusion-save="'+esc(x.id)+'">Save for research</button>'))+'</div><details class="fusion-evidence"><summary>Evidence</summary><small>Overture Maps Places · '+esc(data.retrievedDate)+' · Buying intent unknown.</small>'+(x.companyNumber?'<p>Possible legal company: <a href="https://find-and-update.company-information.service.gov.uk/company/'+esc(x.companyNumber)+'" target="_blank" rel="noopener noreferrer">Companies House ↗</a></p>':'<p>Legal identity not established; no CRM company link created.</p>')+'</details></article>';
 }).join("");
 return '<div class="atlas-results-head"><div><h2>Mapped businesses</h2><small>'+r.total+' site matches · '+r.rows.length+' shown · regional pilot</small></div></div>'+(cards||'<p class="muted">No matching mapped sites. Registered-company results may cover more businesses.</p>')+(r.total>r.rows.length&&fusionLimit<50?'<button class="btn" data-fusion-more>Show more businesses</button>':r.total>r.rows.length?'<p class="muted">Refine your search to see other matches.</p>':'');
}
function fusionSavedHTML(){const rows=Object.values(state.settings?.atlasSiteSaved||{}).filter(x=>x&&typeof x.name==="string"&&typeof x.id==="string").slice(-20).reverse();return rows.length?'<details class="sell-more"><summary>Saved research sites · '+Object.keys(state.settings.atlasSiteSaved).length+'</summary>'+rows.map(x=>'<div class="toolbar"><button class="btn" data-fusion-reopen="'+esc(x.id)+'">'+esc(x.name)+'</button><small>'+esc(x.district||"Area not established")+'</small></div>').join("")+'</details>':"";}
async function refreshFusion(){await atlasFusion.load();if(view!=="atlas")return;const el=$("#atlas-fusion");if(el)el.innerHTML=fusionHTML();}
const saveFusionSite=guardedMutation(async(siteId)=>{const data=atlasFusion.get(),row=fusionSearch(data,state,atlasCatalogue,atlasFilter,fusionLimit).rows.find(x=>x.id===siteId);if(!row)return toast("This site is no longer in the shortlist.");try{state.settings.atlasSiteSaved=planFusionBookmark(state,row,new Date().toISOString());}catch(e){return toast(e.message);}if(await save()){render();toast("Site saved for research.");}});
function atlasBody(){
 const a=atlasCatalogue;
 if(!atlasStorageLoaded)return '<p role="status">Preparing Atlas…</p>';
 const file='<details class="sell-more atlas-admin"><summary>Catalogue settings</summary><p>Atlas uses a shared catalogue when available and retains a local copy. No CRM records imported automatically.</p><input id="atlas-file" type="file" accept=".json,application/json"><p id="atlas-error" role="status">'+esc(atlasStorageError)+'</p>'+(a?'<button class="btn" data-atlas-reset>Remove saved catalogue</button>':'')+'</details>';
 if(!a)return '<section class="atlas-empty"><h2>Atlas needs a research catalogue</h2><p>The shared catalogue is unavailable. A prepared catalogue can be loaded in Catalogue settings as a fallback.</p><p role="status">'+esc(atlasCatalogueWarning)+'</p><button class="btn" data-atlas-retry>Retry connection</button></section><form id="atlas-one-form" class="atlas-search"><label for="atlas-one-query">Find a business or area</label><div><input id="atlas-one-query" value="'+esc(atlasSearchText)+'" placeholder="e.g. warehouses in Neath"><button class="primary" type="submit">Find</button></div></form><div id="atlas-fusion">'+fusionHTML()+'</div>'+fusionSavedHTML()+atlasSavedPanel()+file;
 atlasResults=atlasOneResults(a,state,atlasFilter);atlasFilter.page=atlasResults.page;
 const rows=atlasResults.rows.map((r,i)=>{
  const check=r.check,ready=r.ready,hold=r.hold;
  const call=ready.call&&!hold?'<a class="primary" href="tel:'+esc(ready.phone)+'">Call '+esc(check.phone)+'</a>':'';
  const visit=ready.visit&&!hold?'<a class="btn" href="'+esc(atlasMapsUrl(check.site,"directions"))+'" target="_blank" rel="noopener noreferrer">Directions ↗</a>':'';
  return '<article class="atlas-card"><div><small class="atlas-sector">'+esc(r.sectorLabel)+' · '+esc(r.registeredOfficeDistrict)+' registered office</small><h3>'+esc(r.name)+'</h3><p>'+esc(r.reason)+'</p><small>Explore: '+esc(r.commercial.products.join(' · ')||'Qualify first')+'</small>'+(r.eligible&&!hold?'<p class="atlas-advice" data-atlas-advice="'+esc(atlasProfile(r.sicCodes))+'">'+esc(atlasAdviceText(atlasProfile(r.sicCodes),r.commercial))+'</p>':'')+'<p><small>'+esc(r.status)+' · '+esc(ready.label)+'</small></p>'+(hold?'<p class="error">'+esc(hold)+'</p>':'')+(check?.site?'<p>'+esc(check.site)+(ready.visit?'':' · unconfirmed')+'</p>':'')+'<div data-atlas-research="'+esc(r.companyNumber)+'">'+atlasListedHTML(r)+'</div></div><div class="atlas-actions">'+call+visit+'<button class="'+(call?'btn':'primary')+'" data-atlas-check="'+i+'">Company details</button>'+(r.eligible&&!hold?'<button class="btn" data-atlas-pick="'+i+'">Save prospect</button>':'')+'</div><details class="atlas-evidence"><summary>Sources &amp; evidence</summary><a class="btn" href="'+esc(r.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Company register ↗</a>'+atlasMapLink(r,'Maps ↗')+'<small>Buying intent unknown. Registered office is not a confirmed trading site.</small></details></article>';
 }).join("");
 return '<p class="muted" role="status">'+(atlasCatalogueSource==="shared"?'Shared Companies House catalogue':'Saved Companies House catalogue')+' · '+esc(a.sourceDate)+(atlasCatalogueWarning?' · '+esc(atlasCatalogueWarning):'')+'</p><form id="atlas-one-form" class="atlas-search" role="search"><label for="atlas-one-query">Find a business or area</label><div><input id="atlas-one-query" value="'+esc(atlasSearchText)+'" placeholder="e.g. warehouses in Neath, SA11, or company name" autocomplete="off"><button class="primary" type="submit">Find</button></div></form><div id="atlas-fusion">'+fusionHTML()+'</div><div class="atlas-results-head"><div><h2>Registered company results</h2><small>'+atlasResults.total.toLocaleString("en-GB")+' matches'+(atlasFilter.areaLabel?' · '+esc(atlasFilter.areaLabel)+' postal districts (registered offices)':'')+' · ranked by research readiness and sector</small></div><button class="btn" data-atlas-clear aria-label="Clear search">Clear</button></div>'+(rows||'<p class="atlas-empty">'+(atlasFilter.needsArea?'Enter a town or postcode. Atlas does not know your current location.':'No matches in the available catalogue. Try a company name or postcode.')+'</p>')+'<div class="toolbar"><button class="btn" data-atlas-page="-1" '+(atlasResults.page===0?"disabled":"")+'>Previous</button><small>Page '+(atlasResults.page+1)+' of '+atlasResults.pages+'</small><button class="btn" data-atlas-page="1" '+(atlasResults.page+1>=atlasResults.pages?"disabled":"")+'>Next</button></div><details class="sell-more atlas-admin"><summary>Advanced search &amp; data sources</summary><p>'+a.count.toLocaleString("en-GB")+' research candidates · snapshot '+esc(a.sourceDate)+' · '+a.malformedRows+' malformed rows excluded</p><div class="toolbar"><input id="atlas-district" aria-label="Registered office district" placeholder="Area SA or district SA11" value="'+esc(atlasFilter.districtPrefix)+'"><select id="atlas-sector" aria-label="Sector">'+Object.entries(atlasSectors).map(([k,v])=>'<option value="'+k+'" '+(k===atlasFilter.sector?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select><input id="atlas-query" aria-label="Company name" placeholder="Company name or number" value="'+esc(atlasFilter.query)+'"><button class="primary" data-atlas-search>Search</button></div><a class="btn" href="/atlas-map.html">Territory map ↗</a></details>'+fusionSavedHTML()+atlasSavedPanel()+file;
}
function atlasWorkspace(){return '<section class="atlas-one"><div class="atlas-hero"><div><span>INDUSTRIAL INTELLIGENCE</span><h1>Atlas</h1><p>Find your next business conversation.</p></div><svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" opacity=".4"/><circle cx="32" cy="32" r="18" fill="none" stroke="currentColor" opacity=".4"/><path d="M32 4v56M4 32h56M22 42l5-15 15-5-5 15z" fill="none" stroke="currentColor" stroke-width="2"/></svg></div><div id="atlas-body">'+atlasBody()+'</div></section>';}
function openAtlas(){close();go("atlas");}
function bindAtlasWorkspace(){
 if(!atlasStorageLoaded){restoreAtlas();return;}
 void refreshFusion();if(atlasCatalogue){void refineAtlas();void researchAtlas();}
 $("#atlas-one-form")?.addEventListener("submit",e=>{e.preventDefault();atlasSearchText=$("#atlas-one-query").value;atlasFilter=atlasOneQuery(atlasSearchText);fusionLimit=5;render();});
 const input=$("#atlas-file");if(input)input.addEventListener("change",async()=>{
  const f=input.files?.[0];if(!f||atlasStorageBusy)return;atlasStorageBusy=true;input.disabled=true;atlasStorageError="";
  try{if(f.size>35_000_000)throw Error("Catalogue exceeds 35 MB");const next=validateAtlas(JSON.parse(await f.text()));if($("#atlas-file")!==input)return;
   if(atlasCatalogue&&next.sourceDate<atlasCatalogue.sourceDate)throw Error("Older snapshot refused; remove the saved catalogue first if you intend to revert.");
   atlasCatalogue=await atlasStorage.save(next);atlasCatalogueSource="local";atlasCatalogueWarning="";atlasFilter=atlasOneQuery("");atlasSearchText="";atlasSelected=null;
   if(view==="atlas")render();toast("Atlas catalogue saved on this device.");
  }catch(e){atlasStorageError="Catalogue not replaced: "+(e?.message||"Browser storage failure");if($("#atlas-error"))$("#atlas-error").textContent=atlasStorageError;}
  finally{atlasStorageBusy=false;if($("#atlas-file")===input)input.disabled=false;}
 });
}
async function restoreAtlas(){
 if(atlasStorageBusy)return;atlasStorageBusy=true;
 try{const result=await resolveAtlasCatalogue(atlasStorage);atlasCatalogue=result.catalogue;atlasCatalogueSource=result.source;atlasCatalogueWarning=result.warning;atlasStorageError="";}
 catch(e){atlasStorageError="Saved catalogue unavailable: "+(e?.message||"Browser storage failure");}
 finally{atlasStorageLoaded=true;atlasStorageBusy=false;if(view==="atlas")render();}
}
async function removeAtlas(){
 if(atlasStorageBusy||!confirm("Remove the saved research catalogue from this browser? Your CRM records will remain."))return;
 atlasStorageBusy=true;
 try{await atlasStorage.clear();atlasCatalogue=null;atlasResults=null;atlasSelected=null;atlasStorageError="";if(view==="atlas")render();toast("Saved research catalogue removed.");}
 catch(e){atlasStorageError="Catalogue not removed: "+(e?.message||"Browser storage failure");if(view==="atlas")render();}
 finally{atlasStorageBusy=false;}
}

function pickAtlas(i){const r=atlasResults?.rows?.[i];if(!r||!r.eligible||r.hold)return;atlasSelected=r;const m=atlasMatches(state,r);modal("Qualify Atlas company",r.name,'<p>Registered office district '+esc(r.registeredOfficeDistrict)+' · SIC '+esc(r.sicCodes.join(", "))+'</p><a class="btn" href="'+esc(r.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Check official register ↗</a><p>Independently verify the operating site and relevant contact. Do not visit the registered office without checking.</p>'+selectField("atlas-","account","CRM account",[["","Choose account"],...(!m.length?[["new","Create prospect"]]:m.map(c=>[c.id,name(c)]))],m.length?"":"new")+'<label class="checkrow"><input id="atlas-confirm" type="checkbox"> I reviewed the source, verified the account identity if linking, and want to investigate this company</label>'+perfField("atlas-","due","Research follow-up",day(1),"date"),'<button class="btn" data-atlas-open>Back</button><button class="primary" data-atlas-save>Save research &amp; follow-up</button>');}
async function saveAtlas(){let plan;try{plan=planAtlasCapture(state,atlasSelected,{choice:$("#atlas-account")?.value,confirmed:$("#atlas-confirm")?.checked,due:$("#atlas-due")?.value,today:today(),now:new Date().toISOString(),makeId:id});}catch(e){return toast(e.message);}for(const [k,r] of plan.records){const i=state[k].findIndex(x=>x.id===r.id);if(i>=0)state[k][i]=r;else state[k].unshift(r);}if(await save()){atlasSelected=null;render();openAtlas();toast("Atlas research saved.");}}


// Territory plan is a projection only, not a separate CRM or scheduling system.
let territoryGeo=null,territoryLoaded=false,territoryError="",territoryOptions={date:"",anchorId:"",radius:3,minutes:60,objective:"balanced"};
const territoryStore=createCatalogueStorage({database:"fsi-industrial-atlas-geo-v1",validate:validateGeo});
function territoryBody(){
 if(!territoryLoaded)return '<p role="status">Checking saved geographical research…</p>';
 const opts=territoryOptions,anchors=territoryAnchors(state,territoryGeo),plan=prepareTerritory(state,territoryGeo,opts);
 const row=(r)=>'<article class="sell-row"><div class="sell-row-main"><b>'+esc(r.companyName)+' · '+esc(r.title)+'</b><small>'+esc(r.status||r.reason)+' · '+esc(r.due||"Undated")+(r.time?' · '+esc(r.time):'')+(r.hold?' · Contact/scope review required':'')+(r.source?' · '+esc(r.source):'')+'</small></div></article>';
 return '<div class="capture-source"><b>Prepare a selling day</b><p>Existing commitments stay visible. Select a recorded reference point and a research preparation budget. No appointment or driving route is created.</p>'+ (territoryError?'<p class="error">'+esc(territoryError)+'</p>':'')+(!territoryGeo?'<p>No saved geographical research catalogue. Your commitments still work. <a href="/atlas-map.html">Load territory map catalogue ↗</a></p>':'')+'</div><div class="field"><label for="tc-date">Day</label><input id="tc-date" type="date" value="'+esc(opts.date)+'"></div><div class="field"><label for="tc-anchor">Reference point (check its coordinates)</label><select id="tc-anchor"><option value="">Commitments only</option>'+anchors.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===opts.anchorId?"selected":"")+'>'+esc(a.name)+'</option>').join("")+'</select></div><div class="toolbar"><label>Preparation minutes <select id="tc-minutes">'+[15,30,60,90,120].map(n=>'<option '+(n===opts.minutes?"selected":"")+'>'+n+'</option>').join("")+'</select></label><label>Radius <select id="tc-radius">'+[1,3,5,10].map(n=>'<option value="'+n+'" '+(n===opts.radius?"selected":"")+'>'+n+' km</option>').join("")+'</select></label><label>Objective <select id="tc-objective">'+[["balanced","Balanced"],["hunter","New business"],["revenue","Existing accounts"]].map(([k,v])=>'<option value="'+k+'" '+(k===opts.objective?"selected":"")+'>'+v+'</option>').join("")+'</select></label><button class="primary" data-territory-prepare>Prepare</button></div><h3>Existing commitments · '+plan.commitments.length+'</h3>'+plan.commitments.slice(0,20).map(row).join("")+(plan.commitments.length>20?'<p>First 20 shown. Review all commitments in My Work or Calendar.</p>':'')+(!plan.commitments.length?'<p>No recorded due or overdue commitments on this day.</p>':'')+(plan.needsReview.length?'<details class="sell-more"><summary>'+plan.needsReview.length+' undated or incorrectly linked actions</summary>'+plan.needsReview.slice(0,20).map(row).join("")+'</details>':'')+'<h3>Research preparation · '+plan.selected.length+' candidates</h3><p>'+plan.available.newResearch+' new research · '+plan.available.possibleExisting+' possible existing accounts · '+plan.available.operatingStatusUnknown+' unknown operating status · '+plan.available.excluded+' excluded</p>'+plan.selected.map(r=>'<article class="sell-row"><div class="sell-row-main"><b>'+esc(r.name)+'</b><small>'+esc(geoSectors[r.sector])+' · '+r.distance.toFixed(1)+' km straight-line · '+esc(r.reason)+'</small><details><summary>Prepared qualification questions</summary><p>'+esc(r.guide.disclaimer)+'</p><ul>'+r.guide.questions.map(q=>'<li>'+esc(q)+'</li>').join("")+'</ul><p>Research hypotheses: '+esc(r.guide.hypotheses.join("; "))+'</p></details></div></article>').join("")+(!plan.selected.length?'<p>Choose a reference point and load the geographical catalogue to find relevant locations.</p>':'')+'<p class="muted">'+plan.unusedMinutes+' minutes unallocated preparation time. '+esc(plan.limitations.join(" "))+'</p>';
}
async function openTerritory(){
 if(!territoryOptions.date)territoryOptions.date=today();
 territoryLoaded=false;modal("Territory Commander","Read-only planning and materials handling research.",'<div id="territory-body">'+territoryBody()+'</div>','<button class="btn" data-hunter-back>Hunter</button><button class="btn" data-close>Close</button>');
 try{territoryGeo=await territoryStore.load();territoryError="";}catch(e){territoryGeo=null;territoryError="Saved geography unavailable. "+(e.message||"");}
 territoryLoaded=true;if(!territoryAnchors(state,territoryGeo).some(a=>a.id===territoryOptions.anchorId))territoryOptions.anchorId="";
 if($("#territory-body"))$("#territory-body").innerHTML=territoryBody();
}
function runTerritory(){
 const next={date:$("#tc-date")?.value,anchorId:$("#tc-anchor")?.value||"",radius:Number($("#tc-radius")?.value),minutes:Number($("#tc-minutes")?.value),objective:$("#tc-objective")?.value};
 try{prepareTerritory(state,territoryGeo,next);territoryOptions=next;$("#territory-body").innerHTML=territoryBody();}catch(e){toast(e.message);}
}

function hunterBody(){
 const f=hunterFeed,shortlist=hunterShortlist(state,f?.prospects),counts={new:0,existing:0,recorded:0};for(const r of shortlist)counts[r.status]++;
 return '<div class="capture-source"><b>Capture your own leads</b><p>Website notifications and businesses spotted on the road feed the same CRM and call queue.</p><div class="toolbar"><button class="primary" data-lead-intake="website">Website visitor</button><button class="btn" data-lead-intake="field">Industrial estate walk</button></div></div><div class="field"><label for="hunter-area">Territory</label><select id="hunter-area">'+territories.map(a=>'<option '+(a===hunterArea?"selected":"")+'>'+esc(a)+'</option>').join("")+'</select></div><button class="primary" data-hunter-scan>Discover food-sector businesses</button><button class="primary" data-territory-open>Territory Commander</button><button class="btn" data-atlas-open>Industrial Atlas (pilot)</button><a class="btn" href="/atlas-map.html">Atlas territory map (pilot)</a><button class="btn" data-industrial-open>Factories &amp; warehouses (experimental)</button><button class="btn" data-market-open>Public tenders</button><p class="muted">Food manufacturers, packers and distribution companies. Business type and industrial address are evidence for qualification, not a confirmed need.</p>'+
 (f?'<p>'+esc(f.authority)+' · '+esc(f.scanned)+' source records checked · '+f.prospects.length+' potential accounts · '+(f.complete?"Scan completed":"Partial / unavailable scan")+'</p>'+(f.failures.length?'<p class="error">Source incomplete: '+esc(f.failures.join(", "))+'</p>':"")+'<div class="capture-source"><b>Research queue</b><p>'+counts.new+' new · '+counts.existing+' possible existing accounts · '+counts.recorded+' recorded</p><small>New prospects first, then explicit industrial address evidence. This is not a buying probability.</small></div>'+shortlist.map(({prospect:p,index:i,brief})=>{const m=hunterMatch(state,p);return '<article class="sell-row"><div class="sell-row-main"><small>'+esc(p.category)+'</small><b>'+esc(p.name)+'</b><span>'+esc(p.address)+' · '+esc(p.postcode)+'</span><small>'+esc(brief.location)+' · Need not established · '+(m.captured?"Recorded":m.matches.length?"Possible existing account":"Not yet recorded")+'</small></div><div class="sell-deal"><a class="btn" href="'+esc(p.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Public record ↗</a><button class="primary" data-hunter-pick="'+i+'" '+(m.captured?"disabled":"")+'>Review prospect</button></div></article>';}).join("")+(f.prospects.length?"":'<p>No qualifying records in this bounded scan. This does not mean there are no local prospects.</p>')+'<p class="muted">'+esc(f.scope)+' '+esc(f.attribution)+'</p>':"")+'<details class="sell-more"><summary>Other research tools</summary><button class="btn" data-research-manual>Manual search links</button></details>';
}
function openHunter(){modal("Hunter Engine","Discover evidence-backed businesses, qualify them, then save to the existing CRM.",'<div id="hunter-body">'+hunterBody()+'</div>','<button class="btn" data-close>Close</button>');}
async function runHunter(){
 if(hunterBusy)return;const area=$("#hunter-area")?.value;if(!territories.includes(area))return;hunterArea=area;hunterBusy=true;hunterFeed=null;const host=$("#hunter-body");if(host)host.innerHTML='<p role="status">Searching the public business register…</p>';
 try{const r=await fetch("/api/hunter?authority="+encodeURIComponent(area),{signal:AbortSignal.timeout(13500)}),d=await r.json();if(!Array.isArray(d.prospects)||!Array.isArray(d.failures)||d.authority!==area)throw Error("Unavailable");hunterFeed=d;}catch{hunterFeed={authority:area,scanned:0,prospects:[],failures:["Public register unavailable"],complete:false,scope:"No results inferred.",attribution:""};}finally{hunterBusy=false;if($("#hunter-body"))$("#hunter-body").innerHTML=hunterBody();}
}
function pickHunter(i){
 const p=hunterFeed?.prospects?.[i],b=prospectBrief(p);if(!b||hunterMatch(state,p).captured)return;hunterSelected=p;const m=hunterMatch(state,p),options=[["","Choose account"],...(!m.matches.length?[["new","Create prospect"]]:[]),...state.companies.filter(c=>m.matches.includes(c.id)).map(c=>[c.id,name(c)])];
 modal("Qualify prospect",p.name,'<p>'+esc(p.category)+' · '+esc(p.address)+' · '+esc(p.postcode)+'</p><a class="btn" href="'+esc(p.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Check original public record ↗</a><div class="capture-source"><b>First conversation</b><ul>'+b.questions.map(q=>'<li>'+esc(q)+'</li>').join("")+'</ul><small>Buying intent: unknown.</small></div><details class="sell-more"><summary>Prepared introductory email</summary><p>Subject: '+esc(b.subject)+'</p><textarea readonly rows="9" id="hunter-draft">'+esc(b.draft)+'</textarea><small>Draft only. Confirm business identity and recipient before use.</small></details>'+selectField("hunter-","account","CRM account",options,m.matches.length===1?m.matches[0]:m.matches.length?"":"new")+'<label class="checkrow"><input id="hunter-confirm" type="checkbox"> I checked the public business record and want to qualify this prospect</label>'+perfField("hunter-","due","Research follow-up date",day(1),"date")+'<p class="muted">No opportunity, price, equipment, contact or personal sales credit is inferred.</p>','<button class="btn" data-hunter-back>Back</button><button class="primary" data-hunter-save>Save prospect &amp; research task</button>');
}
async function saveHunter(){
 const p=hunterSelected,b=prospectBrief(p),choice=$("#hunter-account")?.value,due=$("#hunter-due")?.value;if(!b||!choice||!$("#hunter-confirm")?.checked||!validDate(due))return toast("Check the source, choose an account and confirm a date.");
 let plan;try{plan=planHunterCapture(state,p,{choice,due,confirmed:true,today:today(),now:new Date().toISOString(),makeId:id});}catch(e){return toast(e.message);}
 for(const [collection,record] of plan.records)state[collection].unshift(record);
 if(await save()){hunterSelected=null;close();render();toast("Prospect research saved. No opportunity inferred.");openHunter();}
}

function researchModal(){modal("Prospect research","Free public research · search before creating a record.",
 '<div class="field"><label>Business type, industrial estate or company name</label><input id="research-term" value="'+esc(researchTerm)+'"></div><div class="field"><label>Area / town</label><input id="research-area" value="'+esc(researchArea)+'"></div><div class="research-links" id="research-links">'+researchLinksHtml(searchLinks(researchTerm,researchArea))+'</div><p class="muted">These links launch searches; FSI has not verified the results. Record the relevant public evidence against the company. Do not treat hiring or expansion as a confirmed equipment requirement.</p>',
 '<button class="btn" data-close>Close</button><button class="primary" data-research-prospect>Create verified prospect</button>');for(const input of [$("#research-term"),$("#research-area")])input.addEventListener("input",()=>{researchTerm=$("#research-term").value.slice(0,150);researchArea=$("#research-area").value.slice(0,120);$("#research-links").innerHTML=researchLinksHtml(searchLinks(researchTerm,researchArea));});}
function signalModal(cid){const co=company(cid);if(!co)return;signalCompanyId=cid;modal("Record market evidence",name(co)+" · A reason to investigate, not an automatic opportunity.",
 '<div class="field"><label>Signal</label><select id="market-kind">'+signalTypes.map(s=>'<option>'+esc(s)+'</option>').join("")+'</select></div><div class="field"><label>What was actually reported?</label><textarea id="market-note" maxlength="1200" rows="4"></textarea></div><div class="field"><label>Public source URL *</label><input id="market-url" type="url" placeholder="https://…"></div><div class="field"><label>Date you checked the source *</label><input type="date" id="market-date" value="'+today()+'"></div><div class="field"><label>Optional next step</label><input id="market-next" maxlength="180"></div><div class="field"><label>Follow-up date</label><input id="market-due" type="date" value="'+day(1)+'"></div>',
 '<button class="btn" data-close>Cancel</button><button class="primary" data-market-save>Save evidence</button>');}
async function saveMarketSignal(){const co=company(signalCompanyId),v=k=>$("#market-"+k)?.value.trim()||"",url=publicUrl(v("url")),kind=v("kind"),note=v("note"),observed=v("date"),next=v("next"),due=v("due");if(!co||!url||!note||!signalTypes.includes(kind)||!validDate(observed)||observed>today())return toast("Enter a valid checked date, public HTTP(S) source and evidence.");
 if(next&&!validDate(due))return toast("Choose a follow-up date.");
 if(evidenceSignals(state,co.id).some(a=>a.sourceUrl===url&&a.signalType===kind&&a.description===note))return toast("This evidence is already recorded.");
 const now=new Date().toISOString(),aid=id();state.activities.unshift({id:aid,companyId:co.id,companyName:name(co),type:"market-signal",title:kind,signalType:kind,description:note,notes:note,sourceUrl:url,observedDate:observed,createdAt:now,source:"Public research"});
 if(next&&!state.tasks.some(t=>t.companyId===co.id&&!doneTask(t)&&String(t.title||"").trim().toLowerCase()===next.toLowerCase()))state.tasks.unshift({id:id(),companyId:co.id,companyName:name(co),sourceActivityId:aid,title:next,dueDate:due,type:"follow-up",status:"open",createdAt:now});
 if(await save()){close();render();toast("Market evidence saved. No opportunity or buying commitment inferred.");}}
function callBrief(cid){const b=brief(state,cid,today());if(!b)return;const p=b.primary,phone=String(p?.phone||"").replace(/[^+0-9]/g,"");modal("Call preparation",name(b.company)+" · Saved facts, not generated assumptions.",
 '<div class="capture-source"><b>Primary contact</b><p>'+esc(p?.name||"Not recorded")+' · '+esc(p?.jobTitle||"Role unknown")+'</p>'+(phone?'<a class="btn" href="tel:'+esc(phone)+'">Call '+esc(p.phone)+'</a>':"")+'</div><h3>Open opportunities</h3>'+(b.deals.map(o=>'<div class="signal-row"><div><b>'+esc(o.title||o.name)+'</b><small>'+esc(o.stage||"")+' · '+esc(o.blocker||o.nextAction||"Next step unconfirmed")+'</small></div><button class="btn" data-opp-edit="'+esc(o.id)+'">Inspect</button></div>').join("")||'<p class="muted">None recorded.</p>')+'<h3>Outstanding actions</h3>'+(b.tasks.slice(0,6).map(t=>'<div class="signal-row"><span>'+esc(t.title||"Follow-up")+' · '+esc(t.dueDate||"Undated")+'</span><button class="btn" data-task-outcome="'+esc(t.id)+'">Record outcome</button></div>').join("")||'<p class="muted">None recorded.</p>')+'<h3>Recent interactions</h3>'+b.history.map(a=>'<p>'+esc(String(a.createdAt||"").slice(0,10))+' · '+esc(noteSource(a).slice(0,300))+'</p>').join("")+'<h3>Market evidence</h3>'+b.signals.map(a=>'<p>'+esc(a.description)+' <a href="'+esc(a.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Source ↗</a></p>').join("")+'<h3>Questions to establish</h3><ul>'+b.prompts.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>',
 '<button class="btn" data-close>Close</button><button class="primary" data-brief-outcome="'+esc(cid)+'">Record conversation</button>');}
function revenuePanel(){const rows=priorities(state,today()).filter(r=>!r.taskId),visible=rows.slice(0,5);
 return '<section class="panel revenue-panel" style="margin-top:18px"><div class="panelhead"><div><h2>Revenue opportunities</h2><p>After dated commitments: review commercial work not already scheduled. Suggestions are not new tasks.</p></div><button class="btn" data-research>Find new prospects</button></div><div class="panelbody">'+(visible.map(r=>'<div class="signal-row"><div><b>'+esc(r.title)+' · '+esc(r.companyName)+'</b><small>'+esc(r.reason)+(r.value!==null?' · '+money(r.value)+' estimated total':'')+'</small></div><div class="priority-actions">'+(r.opportunityId?'<button class="btn" data-opp-edit="'+esc(r.opportunityId)+'">Review deal</button>':"")+'<button class="btn" data-call-brief="'+esc(r.companyId)+'">Prepare call</button></div></div>').join("")||'<p class="muted">No additional evidence-based suggestions yet. Start with the priority queue or research new businesses.</p>')+'<p class="muted">'+rows.length+' suggestions · top '+visible.length+' shown. Existing commitments remain in Priority actions; further signals are in Commercial intelligence.</p></div></section>';}
function accountRevenue(c){const nearby=nearbyAccounts(state,c.id),signals=evidenceSignals(state,c.id);return '<section class="detailsection"><div class="detail-section-heading"><h3>Account intelligence</h3><button class="btn" data-market-signal="'+esc(c.id)+'">Record market evidence</button></div><div class="research-links">'+researchLinksHtml(companyResearchLinks(c))+'</div><p class="muted">Public searches are not verified findings.</p>'+signals.slice(0,5).map(a=>'<div class="detailrow"><b>'+esc(a.signalType)+'</b> · '+esc(a.observedDate)+'<p>'+esc(a.description)+'</p><a href="'+esc(a.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Review source ↗</a></div>').join("")+'<h3>Nearby recorded accounts</h3><p class="muted">Straight-line distance between stored coordinates, not driving time or live location.</p>'+(nearby.length?nearby.map(x=>'<div class="signal-row"><span>'+esc(name(x.company))+' · '+x.miles.toFixed(1)+' mi</span><button class="btn" data-signal-company="'+esc(x.company.id)+'">Open account</button></div>').join(""):'<p class="muted">Record verified map pins to find nearby accounts.</p>')+'</section>';}
function calcFields(){return '<details class="revenue-calculator"><summary>Commercial calculator</summary><p class="muted">Uses the quoted rate and quantity above. Enter the exact number of chargeable periods; one-off = 1. No VAT or automatic term conversion. Expected margin, not realised profit.</p><div class="field"><label>Chargeable periods</label><input id="calc-periods" type="number" min="1" step="1" value="1"></div><div class="field"><label>Scenario discount (%)</label><input id="calc-discount" type="number" min="0" max="100" value="0"></div><div class="field"><label>Total estimated cost (£, optional)</label><input id="calc-cost" type="number" min="0" step="0.01"></div><div id="calc-result" class="capture-source" aria-live="polite">Enter figures and calculate.</div><button class="btn" data-calc>Calculate scenario</button> <button class="btn" data-calc-apply>Use scenario total as estimate</button></details>';}
function runCalc(apply=false){const r=calculator({rate:$("#oe-quotedValue")?.value,quantity:$("#oe-quantity")?.value,periods:$("#calc-periods")?.value,discount:$("#calc-discount")?.value,cost:$("#calc-cost")?.value}),el=$("#calc-result");if(!el)return;if(!r){el.textContent="Enter nonnegative rate, positive whole quantity and periods, and valid discount/cost.";return;}if(!$("#oe-priceBasis")?.value){el.textContent="Confirm the quoted amount basis first.";return;}if($("#oe-priceBasis")?.value==="One-off"&&Number($("#calc-periods").value)!==1){el.textContent="One-off proposals must have exactly one chargeable period.";return;}el.innerHTML=scenarioGraphic(r);if(apply){$("#oe-value").value=r.total;toast("Estimated total updated in form. Quoted rate and booked value unchanged. Save when reviewed.");}}


let sellingReturn="",quickProspect=false,modePage=0;
const modeSize=8;
const modeIcons={call:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 3h4l2 5-3 2a14 14 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z"/></svg>',visit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>',close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m3 17 6-6 4 4 8-9M15 6h6v6"/></svg>'};

const radarTone=k=>k==="Competitor countdown"?"teal":k==="Lost-business recovery"?"violet":"blue";
const radarGroups=[["Competitor countdown","Renewals","teal","#70e1c3"],["Revenue multiplier","Growth","blue","#9ec5ff"],["Lost-business recovery","Recovery","violet","#d3b8ff"]];
function radarPoints(rows){
 const points=[];
 radarGroups.forEach(([kind,label,tone,color],g)=>{
  const subset=rows.filter(r=>r.kind===kind).slice(0,2);
  subset.forEach((r,i)=>{
   const angle=(-90+g*120+(subset.length===1?0:i===0?-28:28))*Math.PI/180;
   const radius=r.rank<=1?73:r.rank===2?98:122;
   points.push({r,tone,color,x:150+radius*Math.cos(angle),y:150+radius*Math.sin(angle)});
  });
 });
 return points;
}
function radarPlot(rows,interactive=false){
 const points=radarPoints(rows);
 return '<div class="radar-plot'+(interactive?' interactive-radar':' mini-radar')+'"><svg viewBox="0 0 300 300" aria-hidden="true"><defs><radialGradient id="radar-glow-'+(interactive?'full':'mini')+'"><stop stop-color="#246b67" stop-opacity=".35"/><stop offset="1" stop-color="#081c2c" stop-opacity="0"/></radialGradient></defs><circle cx="150" cy="150" r="146" fill="url(#radar-glow-'+(interactive?'full':'mini')+')"/><g fill="none" stroke="#8ecac1" stroke-opacity=".32" stroke-width="1"><circle cx="150" cy="150" r="136"/><circle cx="150" cy="150" r="122"/><circle cx="150" cy="150" r="98"/><circle cx="150" cy="150" r="73"/><circle cx="150" cy="150" r="43"/></g><g stroke="#719cae" stroke-opacity=".45" stroke-dasharray="3 5"><path d="M150 14V286M14 150H286M54 54L246 246M54 246L246 54"/></g><g stroke="#a1d4c9" stroke-opacity=".65"><path d="M150 9v10M291 150h-10M150 291v-10M9 150h10"/></g>'+
 points.map(p=>'<circle cx="'+p.x.toFixed(2)+'" cy="'+p.y.toFixed(2)+'" r="15" fill="'+p.color+'" opacity=".14"/><circle cx="'+p.x.toFixed(2)+'" cy="'+p.y.toFixed(2)+'" r="5.5" fill="'+p.color+'"/>').join("")+
 '<circle cx="150" cy="150" r="31" fill="#102f3d" stroke="#458e83"/><text x="150" y="156" font-size="26" font-weight="800" text-anchor="middle" fill="#f4fffc">'+rows.length+'</text></svg>'+
 (interactive?points.map(p=>'<button class="radar-point tone-'+p.tone+'" style="--px:'+(p.x/3).toFixed(3)+'%;--py:'+(p.y/3).toFixed(3)+'%" data-radar-company="'+esc(p.r.companyId)+'" title="'+esc(p.r.companyName+" · "+p.r.title)+'" aria-label="'+esc(p.r.companyName+" · "+p.r.title)+'"><span></span></button>').join(""):"")+'</div>';
}
function radarLegend(rows){
 return '<span class="radar-snapshot-legend">'+radarGroups.map(([kind,label,tone])=>'<span><i class="tone-'+tone+'"></i><b>'+rows.filter(r=>r.kind===kind).length+'</b> '+label+'</span>').join("")+'</span>';
}
function radarSnapshot(rows){
 return '<button class="radar-snapshot" data-radar-open aria-label="Explore Revenue Radar: '+rows.length+' accounts with recommendations">'+radarPlot(rows)+'<span class="radar-snapshot-text"><span class="radar-kicker">COMMERCIAL INTELLIGENCE</span><b>Revenue Radar</b><small>'+rows.length+' accounts to investigate</small>'+radarLegend(rows)+'</span><span class="radar-chevron" aria-hidden="true">›</span></button>';
}
function openRadarVisual(){
 const rows=radar(state,today()),shown=radarPoints(rows).length;
 modal("Revenue Radar","Recorded evidence · commercial priorities, not geographic positions.",
 '<div class="radar-explorer"><div class="radar-explorer-top">'+radarPlot(rows,true)+'<div class="radar-explorer-info"><div class="radar-kicker">SIGNAL INTELLIGENCE</div><h3>'+rows.length+' accounts to investigate</h3>'+radarLegend(rows)+'<p>Inner rings show higher rule-based priority. Each dot opens the evidence and call recorder. '+shown+' of '+rows.length+' shown on the graphic; more signals are listed below.</p></div></div></div>'+
 '<div class="radar-explorer-list">'+(rows.length?rows.slice(0,30).map(r=>'<article class="sell-row radar-row radar-'+radarTone(r.kind)+'"><div class="sell-row-main"><small class="radar-label">'+esc(r.kind)+'</small><b>'+esc(r.companyName)+'</b><span>'+esc(r.title)+'</span><small>'+esc(r.reason)+'</small></div><button class="primary" data-radar-company="'+esc(r.companyId)+'">Review signal</button></article>').join(""):'<div class="empty"><b>No active Radar recommendations</b><p>Record confirmed fleet dates, commercial clues or lost-deal review dates to build your intelligence.</p></div>')+(rows.length>30?'<p class="muted">Showing the first 30. All recommendations are available in Call.</p>':"")+'</div>',
 '<button class="btn" data-close>Close</button><button class="primary" data-radar-queue>Open Call queue</button>');
}
function decisionGraphic(rows){
 const advanced=rows.filter(o=>["Quoted","Negotiation"].includes(stageLabel(o))),early=rows.length-advanced.length;
 const priced=advanced.filter(o=>recordedEstimate(o)!==null);
 const total=priced.reduce((sum,o)=>sum+recordedEstimate(o),0),p=rows.length?advanced.length/rows.length*100:0;
 return '<section class="decision-graphic"><div class="decision-graphic-main"><span>Quoted / negotiating · known estimates</span><strong>'+esc(priced.length?money(total):"Not recorded")+'</strong><small>'+priced.length+' valued · '+(advanced.length-priced.length)+' unpriced · not booked business</small></div><div class="decision-graphic-track"><div class="decision-track" role="img" aria-label="'+advanced.length+' quoted or negotiating; '+early+' other open requirements">'+(advanced.length?'<i class="decision-advanced" style="width:'+p+'%"></i>':"")+(early?'<i class="decision-early" style="width:'+(100-p)+'%"></i>':"")+'</div><div class="decision-legend"><span><i class="tone-violet"></i>'+advanced.length+' decision-stage</span><span><i class="tone-slate"></i>'+early+' earlier-stage</span></div></div></section>';
}
function scenarioGraphic(r){
 const ratio=r.base>0?r.total/r.base*100:0;
 return '<div class="scenario-metrics"><div><small>Scenario total</small><strong>'+esc(exactMoney(r.total))+'</strong></div><div><small>Discount cost</small><strong>'+esc(exactMoney(r.discountAmount))+'</strong></div><div><small>Expected gross profit</small><strong class="'+(r.grossProfit!==null&&r.grossProfit<0?"negative":"")+'">'+esc(r.grossProfit===null?"Cost not supplied":exactMoney(r.grossProfit))+'</strong></div><div><small>Expected margin</small><strong>'+esc(r.margin===null?"Not available":r.margin.toFixed(1)+"%")+'</strong></div></div><div class="scenario-track" role="img" aria-label="'+esc(exactMoney(r.total)+" scenario value and "+exactMoney(r.discountAmount)+" discount")+'"><i style="width:'+ratio+'%"></i><i style="width:'+(r.base>0?100-ratio:0)+'%"></i></div><div class="decision-legend"><span><i class="tone-teal"></i>Retained quote value</span><span><i class="tone-slate"></i>Discount</span></div><small class="muted">Scenario only · excluding VAT · not realised profit</small>';
}

function sellingHome(){
 const open=state.tasks.filter(t=>!doneTask(t)),due=open.filter(t=>t.dueDate&&t.dueDate<=today()),visits=due.filter(t=>["site-survey","customer-visit","part-ex-valuation","prospecting-day"].includes(calType(t))),calls=due.filter(t=>company(t.companyId)&&!t.calendarEvent&&!visits.includes(t)),deals=state.opportunities.filter(o=>!closedOpportunity(o)&&["Quoted","Negotiation"].includes(stageLabel(o))),radarRows=radar(state,today());
 return '<section class="selling-hero"><div class="sell-kicker">FSI / SALES ENGINE</div><div class="sell-hero-row"><div><h1>Your selling day.</h1><p>Generate business. Develop relationships. Win revenue.</p></div><div class="sell-date">'+esc(new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"}))+'</div></div><div class="sell-modes">'+[['call','Call','Start conversations',calls.length+' due contact actions','data-view="call"'],['visit','Visit','Make the road count',visits.length+' due field commitments','href="/road.html"'],['close','Close','Advance live deals',deals.length+' quoted / negotiating','data-view="close"']].map(([k,title,desc,stat,attr])=>{const tag=k==="visit"?"a":"button";return '<'+tag+' class="sell-mode mode-'+k+'" '+attr+'><span class="sell-icon">'+modeIcons[k]+'</span><span class="sell-mode-text"><b>'+title+'</b><small>'+desc+'</small><span>'+stat+'</span></span><span class="sell-arrow" aria-hidden="true">↗</span></'+tag+'>';}).join("")+'</div>'+radarSnapshot(radarRows)+'</section><div class="sell-tools"><button class="primary" data-quick-prospect>＋ Quick prospect</button><button class="btn market-entry" data-market-open>◉ Market Radar</button><button class="btn" data-memory-open>✦ Commercial memory</button><button class="btn" data-research>Find businesses</button></div>';
}
function modeHeading(mode,title,desc){return '<div class="mode-heading mode-'+mode+'"><div class="sell-icon">'+modeIcons[mode]+'</div><div><div class="eyebrow">SELLING MODE</div><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div><button class="btn" data-view="work">Today</button></div>';}
function modePager(total){const pages=Math.max(1,Math.ceil(total/modeSize));return '<div class="toolbar"><button class="btn" data-mode-page="-1" '+(!modePage?"disabled":"")+'>Previous</button><span class="muted">'+(total?modePage*modeSize+1:0)+'–'+Math.min(total,(modePage+1)*modeSize)+' of '+total+'</span><button class="btn" data-mode-page="1" '+(modePage>=pages-1?"disabled":"")+'>Next</button></div>';}
function callMode(){
 const tasks=state.tasks.filter(t=>!doneTask(t)&&company(t.companyId)&&!t.calendarEvent&&!["site-survey","part-ex-valuation","customer-visit","prospecting-day"].includes(calType(t))).sort((a,b)=>String(a.dueDate||"9999").localeCompare(String(b.dueDate||"9999")));
 const dueTasks=tasks.filter(t=>t.dueDate&&t.dueDate<=today()),futureTasks=tasks.filter(t=>!dueTasks.includes(t));const taskCompanies=new Set(tasks.map(t=>t.companyId)),radarRows=radar(state,today()),radarCompanies=new Set(radarRows.map(r=>r.companyId)),ideas=[...radarRows,...priorities(state,today()).filter(r=>!r.taskId&&company(r.companyId)&&!taskCompanies.has(r.companyId)&&!radarCompanies.has(r.companyId))];
 const taskRow=t=>({companyId:t.companyId,taskId:t.id,title:t.title,reason:(t.dueDate||"Undated")+(radarRows.find(r=>r.companyId===t.companyId)?" · Radar: "+radarRows.find(r=>r.companyId===t.companyId).title:"")});const seen=new Set(),rows=[...dueTasks.map(taskRow),...ideas,...futureTasks.map(taskRow)].filter(r=>{if(seen.has(r.companyId))return false;seen.add(r.companyId);return true;});
 modePage=Math.min(modePage,Math.max(0,Math.ceil(rows.length/modeSize)-1));
 return modeHeading("call","Call","One company at a time. Prepare, speak, capture and move on.")+'<div class="sell-tools"><button class="primary" data-quick-prospect>＋ Quick prospect</button><button class="btn market-entry" data-market-open>◉ Market Radar</button><button class="btn" data-research>Find businesses</button><button class="btn" data-view="crm">All prospects</button></div><section class="panel sell-panel"><div class="panelhead"><div><h2>Conversation queue</h2><p>Recorded commitments first; evidence-based suggestions afterwards. Only selected actions close.</p></div><span class="sell-count">'+rows.length+'</span></div><div class="panelbody">'+(rows.slice(modePage*modeSize,(modePage+1)*modeSize).map(r=>{const co=company(r.companyId),ct=primaryContact(co.id),signal=radarRows.find(x=>x.companyId===r.companyId);return '<article class="sell-row'+(signal?' radar-row radar-'+radarTone(signal.kind):'')+'"><div class="sell-row-main">'+(signal?'<small class="radar-label">◉ '+esc(signal.kind)+'</small>':"")+'<b>'+esc(name(co))+'</b><span>'+esc(r.title||"Qualify prospect")+'</span><small>'+esc(r.reason||"Review account")+(ct?.name?' · '+esc(ct.name):"")+'</small>'+(signal&&r.taskId?'<small class="radar-reason">'+esc(signal.reason)+'</small>':"")+'</div><button class="primary" data-selling-call="'+esc(co.id)+'" data-selling-task="'+esc(r.taskId||"")+'">Prepare & record</button></article>';}).join("")||'<div class="empty"><b>No calls in this queue</b><p>Find a new business or open a customer to start a conversation.</p></div>')+modePager(rows.length)+'</div></section>';
}
function closeMode(){
 const rows=state.opportunities.filter(o=>!closedOpportunity(o)).sort((a,b)=>{const rank=o=>["Negotiation","Quoted"].includes(stageLabel(o))?0:1;return rank(a)-rank(b)||String(a.expectedCloseDate||"9999").localeCompare(String(b.expectedCloseDate||"9999"))||String(a.quotedAt||"9999").localeCompare(String(b.quotedAt||"9999"));});
 modePage=Math.min(modePage,Math.max(0,Math.ceil(rows.length/modeSize)-1));
 return modeHeading("close","Close","Move live commercial requirements towards a confirmed decision.")+'<div class="sell-tools"><button class="primary" data-create="opportunity">＋ Opportunity</button><button class="btn" data-view="pipeline">Full pipeline</button><button class="btn" data-view="performance">Results</button></div>'+decisionGraphic(rows)+'<section class="panel sell-panel"><div class="panelhead"><div><h2>Decision queue</h2><p>Quoted and negotiating deals first. Estimates are not booked revenue.</p></div><span class="sell-count">'+rows.length+'</span></div><div class="panelbody">'+(rows.slice(modePage*modeSize,(modePage+1)*modeSize).map(o=>{const co=company(o.companyId),known=knownEstimate(o)!==null,health=dealHealth(o,today());return '<article class="sell-row"><div class="sell-row-main"><b>'+esc(o.title||o.name||"Opportunity")+'</b><span>'+esc(name(co))+' · '+esc(stageLabel(o))+'</span><small>'+esc(health[0]||o.nextAction||"Review next commercial step")+'</small></div><div class="sell-deal"><strong>'+esc(known?money(o.value):"Unpriced")+'</strong><button class="primary" data-opp-edit="'+esc(o.id)+'">Review deal</button></div></article>';}).join("")||'<div class="empty"><b>No open requirements</b><p>Start with calls and visits to generate opportunities.</p></div>')+modePager(rows.length)+'</div></section>';
}
function openSellingCall(cid,tid){const co=company(cid);if(!co)return;selected=cid;interactionModal(tid,"call",true);sellingReturn=view==="call"?"call":"";}
function compactInteraction(c,task){
 const b=brief(state,c.id,today()),body=$("#modal .modalbody"),ct=b?.primary,details=document.createElement("details");details.className="sell-more";details.innerHTML='<summary>More details & attribution</summary>';
 for(const id of ["interaction-type","interaction-title","interaction-complete","interaction-performed-role"]){const el=$("#"+id)?.closest(".field");if(el)details.appendChild(el);}
 const decision=$("#interaction-decision-maker")?.closest("label");if(decision)details.appendChild(decision);
 const clue=$("#interaction-clue")?.closest("details");if(clue)details.appendChild(clue);
 // Attribution remains explicitly editable in More details; never infer personal contribution.
 const context=document.createElement("div");context.className="sell-call-context";context.innerHTML='<b>'+esc(ct?.name||"Contact not recorded")+'</b><small>'+esc(ct?.jobTitle||"")+'</small>'+(b?.history?.length?'<p>'+esc(noteSource(b.history[0]).slice(0,220))+'</p>':'<p>No prior conversation recorded.</p>')+(task?'<small>Selected action: '+esc(task.title||"Follow-up")+'</small>':'')+(b?.deals?.length?'<p>'+esc(b.deals[0].title||"Open requirement")+' · '+esc(b.deals[0].stage||"")+'</p>':'');
 body.prepend(context);body.appendChild(details);
 $("#modal .modalhead h2").textContent="Record outcome";
 $("#modal .modal").classList.add("quick-outcome");
 $("#modal .modalfoot [data-save-interaction]").textContent=view==="call"?"Save & return to queue":"Save call";
}

function brainActionButtons(r){
 const attrs=' data-brain-company="'+esc(r.companyId)+'" data-brain-signal="'+esc(r.id)+'"';
 return '<div class="priority-actions">'+(r.linkedTaskId?'<button class="btn" data-task-reschedule="'+esc(r.linkedTaskId)+'">Review follow-up date</button>':'')+(r.opportunityId?'<button class="btn" data-opp-edit="'+esc(r.opportunityId)+'">Review deal</button>':r.equipmentId?'<button class="btn" data-edit-equipment="'+esc(r.equipmentId)+'">Review machine / dates</button>':'')+'<button class="btn"'+attrs+'>Review evidence</button></div>';
}
function brainSignalRow(r,showCompany=false){
 return '<div class="signal-row"><div><b>'+esc((showCompany?r.companyName+' · ':'')+r.title)+'</b><small>'+esc(r.reason)+'</small><small>'+esc(r.source||"Commercial evidence")+(r.value!=null?' · '+money(r.value)+' estimated total':'')+'</small></div>'+brainActionButtons(r)+'</div>';
}
function openBrainEvidence(cid,key){
 const r=commercialCortex(state,today()).getSignal(cid,key);
 if(!r)return toast("Recommendation changed. Refresh the view.");
 const co=company(cid),source=r.sourceActivityId&&!r.scopeIssue?state.activities.find(a=>a.id===r.sourceActivityId&&a.companyId===cid):null;
 const evidence=r.evidence.map(e=>'<div class="detailrow"><b>'+esc(e.collection+' · '+e.recordId)+'</b>'+e.facts.map(f=>'<p>'+esc(f.field)+': '+esc(f.value)+'</p>').join("")+'</div>').join("");
 const preparation='<h3>Prepare this action</h3><ul>'+r.preparation.map(t=>'<li>'+esc(t)+'</li>').join("")+'</ul><details><summary>Recorded source fields</summary>'+evidence+'</details>';
 const url=source&&publicUrl(source.sourceUrl);
 modal("Review commercial evidence",name(co)+" · "+r.title,'<p>'+esc(r.reason)+'</p>'+preparation+(source?'<div class="detailrow"><b>'+esc(source.title||source.signalType||"Recorded conversation")+'</b><p>'+esc(source.notes||source.description||"")+'</p>'+(url?'<a class="btn" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Open recorded source</a>':'')+'</div>':'')+'<p class="muted">A recommendation is not a confirmed customer commitment. Update the original deal, machine or follow-up if appropriate.</p>'+(r.scopeIssue?"":brainActionButtons({...r,id:r.signalId}).replace(/<button class="btn" data-brain-company="[^"]*" data-brain-signal="[^"]*">Review evidence<\/button>/,"")),'<button class="btn" data-close>Close</button>');
}
function commercialLoopPanel(loop){
 const rows=loop.actions,stock=loop.stock;
 const group=r=>brainSignalRow(r,true)+(r.supporting.length?'<details class="sell-more"><summary>'+r.supporting.length+' more independent signals for '+esc(r.companyName)+'</summary>'+r.supporting.map(x=>brainSignalRow(x)).join("")+'</details>':'');
 return '<section class="panel sell-panel" aria-label="Intelligence recommendations"><div class="panelhead"><div><h2>Next best commercial actions</h2><p>FSI Brain · independent opportunities and fleet dates. No automatic tasks or emails.</p></div><span class="sell-count">'+rows.length+'</span></div><div class="panelbody"><div class="toolbar"><button class="btn" data-market-open>Discover public tenders</button><button class="btn" data-memory-open>Search memory</button><button class="btn" data-stock-open>Stock focus</button><button class="btn" data-capture-account>Capture intelligence</button></div>'+(stock?'<p class="capture-source"><b>Stock focus: '+esc(stock.label)+'</b> · '+loop.stockMatches+' potential requirement matches · '+loop.stockConflicts+' conflicts excluded. Not technical approval.</p>':'')+(rows.length?rows.slice(0,5).map(group).join(""):'<p class="muted">No unscheduled recommendations.</p>')+(rows.length>5?'<details class="sell-more"><summary>Show remaining '+(rows.length-5)+' accounts</summary>'+rows.slice(5).map(group).join("")+'</details>':'')+'</div></section>';
}
let dailyFilter="focus",dailyPage=0;
function dailyRow(r){
 const controls=r.kind==="task"?'<button class="primary" '+(r.appointment?'data-cal-open':'data-task-outcome')+'="'+esc(r.taskId)+'">'+(r.appointment?"Open booking":"Record outcome")+'</button><details class="daily-more"><summary>More</summary><div class="daily-more-actions"><button class="btn" data-task-reschedule="'+esc(r.taskId)+'">Reschedule</button>'+(!r.appointment&&!r.scopeIssue&&r.companyId&&company(r.companyId)?' <button class="btn" data-book-survey="'+esc(r.taskId)+'">Book survey</button>':"")+(!r.appointment?' <button class="btn" data-task-complete="'+esc(r.taskId)+'">Complete</button>':"")+'</div></details>':r.kind==="capture"?'<button class="primary" data-ai-capture="'+esc(r.activityId)+'">Prepare updates</button>':brainActionButtons({...r,id:r.signalId});
 return '<article class="daily-row"><div class="daily-row-main"><span class="daily-status '+(r.status==="Overdue"?"daily-overdue":r.status==="Due today"?"daily-due":"")+'">'+esc(r.status)+'</span><b>'+esc(r.title)+'</b><small>'+esc(r.companyName)+(r.siteName?' · '+esc(r.siteName):"")+(r.time&&r.appointment?' · '+esc(r.time):"")+'</small><p>'+esc(r.reason)+'</p>'+(r.value!==null&&r.value!==undefined?'<small>Linked open deal estimate: '+money(r.value)+'</small>':"")+(r.hints?.length?'<details><summary>'+r.hints.length+' linked commercial signal(s)</summary>'+r.hints.map(h=>'<p>'+esc(h.title)+' · '+esc(h.reason)+'</p>').join("")+'</details>':"")+'</div><div class="daily-actions">'+controls+(r.companyId&&company(r.companyId)?'<button class="btn" data-signal-company="'+esc(r.companyId)+'">Company 360</button>':"")+'</div></article>';
}
function dailyQueue(plan){
 const groups={focus:plan.focus,today:plan.now,signals:plan.next,later:plan.later,all:[...plan.now,...plan.next,...plan.later]},rows=groups[dailyFilter]||plan.focus,size=12,pages=Math.max(1,Math.ceil(rows.length/size));dailyPage=Math.min(dailyPage,pages-1);
 const tabs=[["focus","Top five",plan.focus.length],["today","Today & overdue",plan.now.length],["signals","Suggested actions",plan.next.length],["later","Later & undated",plan.later.length],["all","All work",groups.all.length]];
 const metric=(label,value,sub)=>'<div class="daily-metric"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><span>'+esc(sub)+'</span></div>';
 return '<section class="panel daily-plan"><div class="daily-head"><div><div class="eyebrow">COMMERCIAL CORTEX · TODAY</div><h2>Your selling priorities</h2><p>Start with commitments. Review other opportunities when ready.</p></div><div class="daily-quick"><button class="primary" data-capture-account>Record conversation</button><button class="btn" data-business-open>Ask FSI</button><button class="btn" data-atlas-open>Find prospects</button></div></div><div class="daily-metrics">'+metric("Overdue",plan.counts.overdue,"Commitments")+metric("Due today",plan.counts.due,plan.counts.fieldToday+" field visits")+metric("Suggested",plan.next.length,plan.counts.capture+" notes to review")+metric("Linked open deal estimates",money(plan.pipeline.knownValue),plan.pipeline.knownDeals+" known · "+plan.pipeline.unknownDeals+" unknown")+'</div><details class="daily-explain"><summary>About these figures</summary><p>Estimates are counted once per open deal in the today and suggested queues. Not guaranteed revenue or a forecast. No automatic changes.</p></details><nav class="daily-tabs" aria-label="Daily work filters">'+tabs.map(([k,l,n])=>'<button class="btn" data-daily-filter="'+k+'" aria-pressed="'+(dailyFilter===k)+'">'+esc(l)+' <span>'+n+'</span></button>').join("")+'</nav><div class="panelbody">'+(rows.length?rows.slice(dailyPage*size,(dailyPage+1)*size).map(dailyRow).join(""):'<div class="empty"><b>'+ (dailyFilter==="today"?"No commitments due today or overdue":"Nothing in this queue")+'</b><p>'+ (dailyFilter==="today"?"Review suggested actions or upcoming commitments.":"Use another filter or add a prospect.")+'</p><button class="btn" data-daily-filter="'+(dailyFilter==="today"?"signals":"all")+'">Explore '+(dailyFilter==="today"?"suggestions":"all work")+'</button></div>')+(pages>1?'<div class="toolbar"><button class="btn" data-daily-page="-1" '+(!dailyPage?"disabled":"")+'>Previous</button><span>'+ (dailyPage*size+1)+'–'+Math.min((dailyPage+1)*size,rows.length)+' of '+rows.length+'</span><button class="btn" data-daily-page="1" '+(dailyPage>=pages-1?"disabled":"")+'>Next</button></div>':"")+'</div></section>';
}
function memoryPanel(cid="",sid=""){
 const scoped=cid?accountMemory(state,cid,sid):null;
 return '<section class="panel panelbody" style="margin:12px 0"><div class="detail-section-heading"><div><h3>Commercial memory</h3><p class="muted">'+(scoped?scoped.counts.activities+' conversations / evidence records · '+scoped.openDeals+' open opportunities · '+scoped.openTasks+' open commitments':"Search conversations, equipment, quotes, commitments and relationships in one place.")+'</p></div><button class="primary" data-memory-open data-memory-company="'+esc(cid)+'" data-memory-site="'+esc(sid)+'">Search '+(cid?"this account":"commercial memory")+'</button></div></section>';
}
let memoryScope={companyId:"",siteId:""},memoryOffset=0,memoryQuery="",memoryCollection="";
function memoryModal(cid="",sid=""){
 if(cid&&!company(cid)||sid&&!siteFor(state.sites,cid,sid))return toast("Choose a valid account or depot.");
 memoryScope={companyId:cid,siteId:sid};memoryOffset=0;memoryQuery="";memoryCollection="";
 modal("Commercial memory",cid?name(company(cid))+(sid?" · "+(siteFor(state.sites,cid,sid)?.name||"Depot"):""):"Search the loaded CRM records. No AI request, no new records.",
 '<form id="memory-search-form"><div class="field"><label for="memory-query">Find recorded evidence</label><input id="memory-query" maxlength="160" placeholder="e.g. Mitsubishi, contract hire, stacker"></div><div class="field"><label for="memory-collection">Record type</label><select id="memory-collection">'+[["","All records"],["companies","Accounts"],["contacts","Contacts"],["sites","Depots"],["equipment","Fleet"],["opportunities","Opportunities"],["tasks","Commitments"],["activities","Conversations & evidence"]].map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join("")+'</select></div><button class="primary" type="submit">Search records</button></form><div id="memory-results" aria-live="polite"><p class="muted">Enter recorded words or a combination such as a company name and equipment model.</p></div>',
 '<button class="btn" data-close>Close</button>');
 $("#memory-search-form").addEventListener("submit",e=>{e.preventDefault();memoryQuery=$("#memory-query").value;memoryCollection=$("#memory-collection").value;memoryOffset=0;renderMemoryResults();});
 $("#memory-query").focus();
}
function renderMemoryResults(){
 const host=$("#memory-results");if(!host)return;
 const r=searchMemory(state,memoryQuery,{...memoryScope,collection:memoryCollection,offset:memoryOffset,limit:15});
 host.innerHTML='<p class="muted">'+r.total+' matching records · '+r.scanned+' searched</p>'+(r.results.length?r.results.map(x=>'<div class="signal-row"><div><b>'+esc(x.title)+'</b><small>'+esc(x.label)+' · '+esc(x.companyName)+(x.siteName?' · '+esc(x.siteName):"")+(x.closed?' · Closed':"")+'</small><p>'+esc(x.extract)+'</p></div><button class="btn" data-memory-record="'+esc(x.key)+'">View evidence</button></div>').join(""):'<p>No matching records. Try fewer words. A missing match does not establish that an opportunity is absent.</p>')+(r.total>15?'<div class="toolbar"><button class="btn" data-memory-page="-15" '+(!memoryOffset?"disabled":"")+'>Previous</button><span>'+ (memoryOffset+1)+'–'+Math.min(memoryOffset+15,r.total)+' of '+r.total+'</span><button class="btn" data-memory-page="15" '+(memoryOffset+15>=r.total?"disabled":"")+'>Next</button></div>':"");
}
function openMemoryRecord(key){
 const r=memoryIndex(state).find(x=>x.key===key);if(!r)return toast("Record no longer available.");
 const specific=r.collection==="opportunities"?'<button class="primary" data-opp-edit="'+esc(r.recordId)+'">Open opportunity</button>':r.collection==="equipment"?'<button class="primary" data-edit-equipment="'+esc(r.recordId)+'">Open machine</button>':r.collection==="tasks"?'<button class="primary" data-cal-open="'+esc(r.recordId)+'">Open task</button>':"";
 modal(r.title,r.label+" · "+r.companyName+(r.siteName?" · "+r.siteName:""),r.fields.map(f=>'<div class="detailrow"><b>'+esc(f.key)+'</b><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(f.value)+'</p></div>').join(""),'<button class="btn" data-memory-back>Back to results</button><button class="btn" data-signal-company="'+esc(r.companyId)+'">Company 360</button>'+specific);
}
function stockModal(){
 const focus=state.settings.stockFocus||{},fields=[["label","Stock machine name","text"],["capacityKg","Capacity (kg)","number"],["liftMm","Lift height (mm)","number"],["widthMm","Machine width (mm)","number"],["attachments","Attachments (comma separated)","text"]];
 const select=(k,l,options)=>'<div class="field"><label for="stock-'+k+'">'+l+'</label><select id="stock-'+k+'">'+["",...options].map(v=>'<option value="'+esc(v)+'" '+(focus[k]===v?"selected":"")+'>'+esc(v||"Unknown")+'</option>').join("")+'</select></div>';
 modal("Stock matching","Screen available stock against recorded open requirements. No automatic offers or engineering approval.",fields.map(([k,l,t])=>'<div class="field"><label for="stock-'+k+'">'+l+'</label><input id="stock-'+k+'" type="'+t+'" '+(t==="number"?'min="1" max="1000000"':"")+' value="'+esc(focus[k]??"")+'"></div>').join("")+select("power","Power",["electric","diesel","lpg","lithium"])+select("application","Application",["indoor","outdoor","mixed"])+'<div id="stock-results" aria-live="polite"><p class="muted">Unknown specifications are not matches. Confirm residual capacity, load centre, attachment and site suitability separately.</p></div>','<button class="btn" data-close>Close</button><button class="btn" data-stock-clear>Clear saved focus</button><button class="btn" data-stock-screen>Screen requirements</button><button class="primary" data-stock-save>Save to My Work</button>');
}
function stockInput(){return Object.fromEntries(["label","capacityKg","liftMm","widthMm","attachments","power","application"].map(k=>[k,$("#stock-"+k)?.value||""]));}
function showStockResults(){
 try{const r=stockScreen(state,stockInput());$("#stock-results").innerHTML='<h3>'+r.results.length+' recorded open requirements screened</h3>'+r.results.slice(0,30).map(x=>'<div class="signal-row"><div><b>'+esc(x.title)+'</b><small>'+esc(name(company(x.companyId)))+' · '+x.matched+'/6 matched · '+x.conflicts+' conflicts · '+x.unknown+' unknown</small><p>'+x.checks.map(c=>esc(c.label+": "+c.status)).join(" · ")+'</p></div><button class="btn" data-opp-edit="'+esc(x.id)+'">Open requirement</button></div>').join("")+(r.results.length>30?'<p>First 30 ranked results. Save focus to see relevant matches in My Work.</p>':"");}catch(e){$("#stock-results").textContent=e.message;}
}
const saveStockFocus=guardedMutation(async(clear=false)=>{
 let next;try{next=stockFocusPlan(state,clear?null:stockInput());}catch(e){return toast(e.message);}
 state.settings=next.settings;
 if(await save()){close();render();toast(clear?"Stock focus cleared.":"Stock focus saved. My Work reflects recorded potential matches.");}
});
function captureAccountPicker(){
 modal("Record a conversation","Choose a company, then use the same Intelligent Capture workflow.",'<div class="field"><label for="capture-account-choice">Company</label><select id="capture-account-choice"><option value="">Choose company</option>'+state.companies.map(c=>'<option value="'+esc(c.id)+'">'+esc(name(c))+'</option>').join("")+'</select></div>','<button class="btn" data-close>Cancel</button><button class="primary" data-capture-account-start>Record conversation</button>');
}
let businessQuestion="",businessAnswer=null,businessPage=0,businessBusy=false;
const businessExamples=["What should I do today?","Which quotations are outstanding?","Which renewals are overdue?","Which renewals within 10 days?","What is my open pipeline worth?","Which renewals are approaching?","Which customers need service review?","Which customers are dormant?","Which stock matches are available?","Which opportunities could generate £50,000 in sales?"];
function businessModal(restore=false){
 if(!restore){businessQuestion="";businessAnswer=null;businessPage=0;}
 modal("Ask Your Business","Find decisions and supporting evidence across your saved portfolio. Read-only; no automatic sales actions.",
 '<form id="business-form"><div class="field"><label for="business-question">What do you want to know?</label><textarea id="business-question" rows="2" maxlength="300" placeholder="e.g. Which quotations are outstanding?">'+esc(businessQuestion)+'</textarea></div><button type="submit" class="primary" id="business-submit">Ask FSI</button></form><details class="sell-more"><summary>Example questions</summary><div class="toolbar">'+businessExamples.map(q=>'<button class="btn" data-business-example="'+esc(q)+'">'+esc(q)+'</button>').join("")+'</div></details><p class="muted">Common questions use local commercial rules on the saved cloud records. A vague question may use one free-tier AI request to suggest a report for you to confirm. Financial figures and restrictions are calculated from records. Do not include personal or confidential details in the question.</p><div id="business-results" aria-live="polite"></div>',
 '<button class="btn" data-close>Close</button>');
 $("#business-form").addEventListener("submit",e=>{e.preventDefault();askBusiness();});
 if(businessAnswer)renderBusinessAnswer();
}
async function askBusiness(){
 if(businessBusy||!storageLoaded||storageBlocked||mutationBusy)return toast("Load the current saved workspace before asking.");
 const form=$("#business-question"),q=form?.value.trim();if(!q)return toast("Enter a commercial question.");
 businessQuestion=q;businessAnswer=null;businessPage=0;businessBusy=true;
 const startVersion=version,host=$("#business-results"),submit=$("#business-submit");submit.disabled=true;host.textContent="Checking saved commercial records…";
 try{
 const response=await fetch("/api/business",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:q,version:startVersion}),signal:AbortSignal.timeout(18000)}),d=await response.json();
 if(!response.ok)throw Error(d.error||"Question unavailable.");
 if(d.version!==startVersion||version!==startVersion)throw Error("Workspace changed. Reload and ask again.");
 if($("#business-results")!==host)return;
 businessAnswer=d;renderBusinessAnswer();
 }catch(e){if($("#business-results")===host)host.textContent=e.message+" No records changed.";}
 finally{businessBusy=false;if($("#business-submit")===submit)submit.disabled=false;}
}
function renderBusinessAnswer(){
 const host=$("#business-results"),a=businessAnswer;if(!host||!a)return;
 if(a.version!==version){host.textContent="Workspace changed. Ask again to refresh the evidence.";return;}
 if(!a.supported){host.innerHTML="<p>"+esc(a.message)+"</p>"+(a.suggestion?'<button class="btn" data-business-example="'+esc(a.suggestion)+'">Run this report: '+esc(a.suggestion)+'</button>':"")+(a.ai?.status==="ok"?'<p class="muted">Live AI suggestion · confirm before running.</p>':"")+(a.manualOptions?.length?'<div class="toolbar">'+a.manualOptions.map(q=>'<button class="btn" data-business-example="'+esc(q)+'">'+esc(q)+'</button>').join("")+'</div>':"");return;}
 const r=a.report,m=r.metrics,size=10,pages=Math.max(1,Math.ceil(r.rows.length/size));businessPage=Math.min(businessPage,pages-1);
 const groups=m?.quoteGroups||[];
 host.innerHTML='<section class="panel panelbody" style="margin-top:14px"><small class="muted">'+(a.mode==="ai"?"AI interpreted question · calculated from CRM":"CRM rules · no AI call")+' · '+esc(r.today)+'</small><h2>'+esc(r.heading)+'</h2><p>'+esc(r.summary)+'</p>'+(r.interpretation?.length?'<div class="capture-source"><b>Interpreted restrictions</b>'+r.interpretation.map(x=>'<p>'+esc(x)+'</p>').join("")+'</div>':"")+(m?.target?'<div class="daily-metrics"><div class="daily-metric"><small>Target</small><strong>'+money(m.target)+'</strong></div><div class="daily-metric"><small>Shortlisted truck sale estimates</small><strong>'+money(m.selectedValue)+'</strong></div><div class="daily-metric"><small>Shortfall</small><strong>'+money(m.shortfall)+'</strong></div></div>':"")+(m?.estimatedTotal?'<h3>Estimated total across relevant open opportunities</h3><p>'+(m.estimatedTotal.value===null?"Unknown":money(m.estimatedTotal.value))+' · '+m.estimatedTotal.known+' known / '+m.estimatedTotal.unknown+' unknown</p>':"")+(groups.length?'<h3>Recorded quotation amounts / rates (not added to estimates)</h3>'+groups.map(g=>'<p>'+esc(g.basis)+' · '+(g.value===null?"Unknown":money(g.value))+' · '+g.known+' known / '+g.unknown+' unknown</p>').join(""):"")+(m?.unclassifiedQuotes?.length?'<p>'+m.unclassifiedQuotes.length+' quoted amount(s) with unconfirmed basis, excluded from rate totals.</p>':"")+'<div class="capture-source">'+r.notes.map(n=>'<p>'+esc(n)+'</p>').join("")+'</div><p class="muted">'+r.rows.length+' source records'+(r.type==="target"?" in shortlist":"")+'</p>'+r.rows.slice(businessPage*size,(businessPage+1)*size).map(x=>'<div class="signal-row"><div><b>'+esc(x.title)+'</b><small>'+esc(x.companyName)+(x.siteName?' · '+esc(x.siteName):"")+'</small><p>'+esc(x.reason)+'</p></div><div class="priority-actions"><button class="btn" data-business-evidence="'+esc(x.key)+'">Evidence</button><button class="btn" data-call-brief="'+esc(x.companyId)+'">Prepare call</button><button class="btn" data-signal-company="'+esc(x.companyId)+'">Company 360</button></div></div>').join("")+(pages>1?'<div class="toolbar"><button class="btn" data-business-page="-1" '+(!businessPage?"disabled":"")+'>Previous</button><span>'+ (businessPage+1)+' / '+pages+'</span><button class="btn" data-business-page="1" '+(businessPage===pages-1?"disabled":"")+'>Next</button></div>':"")+'</section>';
}
function businessEvidence(key){
 if(!businessAnswer?.supported||businessAnswer.version!==version||!businessAnswer.report.rows.some(r=>r.key===key))return toast("Ask again to refresh the evidence.");
 const r=memoryIndex(state).find(x=>x.key===key&&!x.scopeIssue);if(!r)return toast("Source unavailable.");
 const action=r.collection==="opportunities"?'<button class="primary" data-opp-edit="'+esc(r.recordId)+'">Open opportunity</button>':r.collection==="equipment"?'<button class="primary" data-edit-equipment="'+esc(r.recordId)+'">Open equipment</button>':r.collection==="tasks"?'<button class="primary" data-task-outcome="'+esc(r.recordId)+'">Record outcome</button>':"";
 modal(r.title,r.label+" · "+r.companyName,r.fields.map(f=>'<div class="detailrow"><b>'+esc(f.key)+'</b><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(f.value)+'</p></div>').join(""),'<button class="btn" data-business-back>Back to answer</button><button class="btn" data-signal-company="'+esc(r.companyId)+'">Company 360</button>'+action);
}
function dataQualityPanel(){
 const issues=commercialIssues(state);
 if(!issues.length)return "";
 return '<section class="panel panelbody" style="margin:12px 0"><div class="detail-section-heading"><div><h3>Commercial data review</h3><p class="muted">'+issues.length+' issue(s). Original records retained; uncertain evidence is not treated as confirmed.</p></div><button class="btn" data-quality-open>Review records</button></div></section>';
}
let qualityPage=0;
function qualityModal(){
 const issues=commercialIssues(state),size=15,pages=Math.max(1,Math.ceil(issues.length/size));qualityPage=Math.max(0,Math.min(qualityPage,pages-1));
 modal("Commercial data review","Check the original records. Nothing is corrected or deleted automatically.",issues.slice(qualityPage*size,(qualityPage+1)*size).map(x=>'<div class="signal-row"><div><b>'+esc(x.field)+' · '+esc(x.collection)+'</b><small>'+esc(x.message)+'</small></div>'+(x.companyId&&company(x.companyId)?'<button class="btn" data-signal-company="'+esc(x.companyId)+'">Company 360</button>':"")+(x.collection==="opportunities"?'<button class="btn" data-opp-edit="'+esc(x.recordId)+'">Review opportunity</button>':x.collection==="equipment"?'<button class="btn" data-edit-equipment="'+esc(x.recordId)+'">Review machine</button>':"")+'</div>').join("")+(issues.length?'':'<p>No issues identified by the current rules.</p>')+(pages>1?'<div class="toolbar"><button class="btn" data-quality-page="-1" '+(!qualityPage?"disabled":"")+'>Previous</button><span>'+ (qualityPage+1)+' / '+pages+'</span><button class="btn" data-quality-page="1" '+(qualityPage===pages-1?"disabled":"")+'>Next</button></div>':""),'<button class="btn" data-close>Close</button>');
}
function work(){
 const {loop,plan}=commercialCortex(state,today());
 return dailyQueue(plan)+dataQualityPanel()+memoryPanel()+'<div class="sell-tools"><button class="btn" data-stock-open>Stock matching &amp; focus</button><button class="btn" data-market-open>Market Radar</button></div>'+ '<details class="sell-more daily-tools"><summary>More selling tools: Call, Visit, Close and Market Radar</summary>'+sellingHome()+'</details><details class="sell-more secondary-intelligence"><summary>Supporting intelligence, research and note review</summary>'+commercialLoopPanel(loop)+revenuePanel()+intelligencePanel()+'</details>';
}
function crm(){if(selected)return detail();const items=state.companies.filter(c=>type(c)==="prospect"),tabs=[["prospects","Prospects",items.length],["contacts","Contacts",state.contacts.length],["sites","Sites",state.sites.length]],content=tab==="prospects"?table(items):tab==="contacts"?contacts(state.contacts):sites(state.sites);return heading("Prospecting","New businesses, speculative leads, contacts and early-stage follow-up.")+'<div class="toolbar"><button class="primary" data-research>Find prospects</button></div><div class="toolbar"><div class="tabs">'+tabs.map(x=>'<button class="tab '+(tab===x[0]?"active":"")+'" data-tab="'+x[0]+'">'+x[1]+' ('+x[2]+')</button>').join("")+'</div><input id="filter" class="filter" placeholder="Filter this list…"></div><section class="panel"><div id="records" class="tablewrap">'+content+'</div></section>';}
function farming(){
 if(selected)return detail();
 const customers=state.companies.filter(c=>type(c)==="customer");
 const customerIds=new Set(customers.map(c=>c.id));
 const activeOpps=state.opportunities.filter(o=>customerIds.has(o.companyId)&&!closedOpportunity(o)&&validRecordScope(state,o));
 const openTasks=state.tasks.filter(t=>customerIds.has(t.companyId)&&!closedTask(t));
 const totalValue=sumMoney(activeOpps,knownEstimate).value;
 const moneyFmt=n=>n===null?"Unknown":money(n);
 const rows=customers.map(c=>{
  const con=state.contacts.filter(x=>x.companyId===c.id);
  const main=con.find(x=>x.isPrimary)||con[0]||{};
  const eq=state.equipment.filter(x=>x.companyId===c.id);
  const opportunities=state.opportunities.filter(x=>x.companyId===c.id);
  const live=opportunities.filter(x=>!closedOpportunity(x)&&validRecordScope(state,x));
  const tasks=state.tasks.filter(x=>x.companyId===c.id&&!closedTask(x)).sort((a,b)=>String(a.dueDate||"9999-99-99").localeCompare(String(b.dueDate||"9999-99-99")));
  const loc=[c.town||c.location,c.postcode].filter(Boolean).join(" · ")||"Location not recorded";
  const fleet=eq.length?eq.slice(0,2).map(x=>[x.make,x.model].filter(Boolean).join(" ")).filter(Boolean).join(", ")+(eq.length>2?" +"+(eq.length-2):""):"Not recorded";
  const requirement=live.length?live.slice(0,2).map(x=>x.title||x.name||"Equipment requirement").join(" · ")+(live.length>2?" +"+(live.length-2):""):"No live requirement";
  const next=tasks[0];
  const stage=live.length?[...new Set(live.map(o=>o.stage||"Prospecting"))].join(" · "):(opportunities.length?"Won / closed":"Account care");
  const value=sumMoney(live,knownEstimate).value;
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
const laneLabels={calls:"Calls & follow-ups",deals:"Deals to move",promises:"Promises due"};
function radarRows(key){
 const scoped=state.tasks.filter(t=>!doneTask(t)&&company(t.companyId)),due=t=>t.dueDate&&t.dueDate<=today();
 const byDate=(a,b)=>String(a.dueDate||"9999").localeCompare(String(b.dueDate||"9999"));
 if(key==="calls")return scoped.filter(t=>!t.calendarEvent&&["call","follow-up","intro email"].includes(String(t.type||"").toLowerCase())).sort(byDate);
 if(key==="promises")return scoped.filter(due).sort(byDate);
 return state.opportunities.filter(o=>company(o.companyId)&&!closedOpportunity(o)).sort((a,b)=>Number(["Quoted","Negotiation"].includes(stageLabel(b)))-Number(["Quoted","Negotiation"].includes(stageLabel(a)))||String(a.expectedCloseDate||"9999").localeCompare(String(b.expectedCloseDate||"9999")));
}
function integratedRadar(){
 if(!activeLane)return '<section class="integrated-radar"><div class="eyebrow">FSI · SALES RADAR · FICTIONAL PREVIEW</div><h1>What needs moving?</h1><p>Choose a queue to open the right company and pick up the work.</p><div class="integrated-lanes">'+Object.entries(laneLabels).map(([key,label],i)=>'<button data-integrated-lane="'+key+'"><span>0'+(i+1)+'</span><strong>'+radarRows(key).length+'</strong><b>'+label+'</b></button>').join("")+'</div><div class="integrated-links"><button class="primary" data-quick-prospect>＋ New prospect</button><button class="btn" data-view="work">Classic My Work</button></div></section>';
 const rows=radarRows(activeLane);
 return '<section class="panel panelbody integrated-list"><button class="btn" data-integrated-lane="">← Sales Radar</button><h1>'+laneLabels[activeLane]+'</h1><p class="muted">These are the same records used by My Work, Calendar and Pipeline.</p>'+rows.map(r=>{
  const site=siteFor(state.sites,r.companyId,r.siteId),isDeal=activeLane==="deals";
  return '<article class="detailrow"><div><b>'+esc(r.title||r.name)+'</b><p>'+esc(name(company(r.companyId)))+(site?' · '+esc(site.name):'')+' · '+esc(isDeal?stageLabel(r):r.dueDate||"No date")+'</p></div><button class="btn" data-integrated-record="'+esc(r.id)+'">Open Company 360</button></article>';
 }).join("")+(rows.length?"":'<p>No open records in this queue.</p>')+'</section>';
}
function openIntegratedRecord(recordId){
 const r=radarRows(activeLane).find(x=>x.id===recordId),c=r&&company(r.companyId);if(!c)return;
 focusFromRadar=true;radarRecord=r.id;selected=c.id;view=type(c)==="customer"?"farming":"crm";
 coverageSelections.set(c.id,{site:siteFor(state.sites,c.id,r.siteId)?.id||"",arm:""});
 accountViews.set(c.id,activeLane==="deals"?"deals":"overview");
 render();
}
async function prepareIntegratedAI(button){
 const c=company(selected),slot=$("#integrated-ai");if(!c||!slot)return;
 button.disabled=true;slot.textContent="Reviewing the saved account evidence…";
 try{
  const a=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"next",companyId:c.id,siteId:coverageSelection(c.id).site})});
  const payload=await a.json();if(!a.ok)throw Error(payload.error||"AI is unavailable.");
  if(!slot.isConnected)return;const r=payload.result;
  slot.innerHTML='<div class="integrated-ai-note"><b>AI suggestion · review before using</b><p>'+esc(r.nextAction||r.recommendation||r.summary)+'</p>'+((r.facts||[]).length?'<small>Based on: '+esc(r.facts.slice(0,2).join(" · "))+'</small>':'')+' <a class="btn" href="/copilot.html?companyId='+encodeURIComponent(c.id)+'">Open full Copilot</a></div>';
 }catch(e){if(slot.isConnected)slot.textContent=e.message;}
 finally{button.disabled=false;}
}
function brainAccountPanel(c,scope){
 const rows=commercialCortex(state,today()).account(c.id,scope).filter(r=>r.kind==="signal");
 if(!rows.length)return "";
 return '<section class="detailsection" aria-label="FSI Brain recommendations"><div class="detail-section-heading"><h3>✦ FSI Brain · commercial opportunities</h3></div><p class="muted">Suggestions from recorded evidence, not agreed customer actions. Review before committing.</p>'+rows.map(r=>brainSignalRow(r)).join("")+'</section>';
}
function detail(){
 const c=company(selected);if(!c){selected="";return crm();}
 const pane=accountViews.get(c.id)||"overview",selection=coverageSelection(c.id),scope=selection.site;
 const bySite=x=>x.companyId===selected&&(!scope||x.siteId===scope);
 const con=state.contacts.filter(x=>x.companyId===selected&&(!scope||!x.siteId||x.siteId===scope)),main=con.find(x=>x.siteId===scope)||con.find(x=>x.isPrimary)||con[0];
 const ts=state.tasks.filter(x=>bySite(x)&&!doneTask(x)).sort((a,b)=>String(a.dueDate||"9999-99-99").localeCompare(String(b.dueDate||"9999-99-99")));
 const acts=state.activities.filter(bySite).sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))).slice(0,20);
 const eqs=state.equipment.filter(bySite),ops=state.opportunities.filter(bySite),siteRows=state.sites.filter(x=>x.companyId===selected);
 const dateLabel=v=>{if(!v)return "Date not recorded";const d=new Date(v);return Number.isNaN(d.getTime())?String(v):d.toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"});};
 const contactBlock=con.map(x=>'<div class="detailrow contact-line"><b>'+esc(x.name||"Unnamed")+'</b> · '+esc(x.jobTitle||"")+' · '+esc(x.phone||"No telephone")+' · '+esc(x.email||"No email")+(x.isPrimary?' <span class="pill customer">Primary</span>':'')+'</div>').join("")||'<div class="detailrow">No contacts attached.</div>';
 const actionButton=t=>t.calendarEvent?'<button class="btn" data-cal-open="'+esc(t.id)+'">Open booking</button>'+(calType(t)==="site-survey"&&!t.surveyActivityId?' <button class="primary" data-cal-survey="'+esc(t.id)+'">Record survey</button>':""):'<button class="primary" data-task-outcome="'+esc(t.id)+'">Record outcome</button>';
 const actionBlock=ts.map(x=>'<div class="detailrow detail-task-row"><div class="detail-task-info"><b>'+esc(x.title||"Follow-up")+'</b><small>'+esc(x.dueDate||"No date set")+'</small></div>'+actionButton(x)+'</div>').join("")||'<div class="detailrow">No outstanding actions here.</div>';
 const newestReview=acts.find(reviewable);const activityBlock=acts.map(x=>'<div class="detailrow"><b>'+esc(x.title||x.type||"Activity")+'</b> · '+esc(dateLabel(x.createdAt))+'<div class="muted">'+esc(x.description||x.notes||"")+'</div><a class="btn" href="/copilot.html?companyId='+encodeURIComponent(c.id)+'&activityId='+encodeURIComponent(x.id)+'">Prepare next steps with AI</a> <button class="btn" data-perf-key="activities" data-perf-evidence="'+esc(x.id)+'">Confirm contribution</button>'+(reviewable(x)?' <button class="btn" data-ai-capture="'+esc(x.id)+'">Prepare CRM updates</button>':x.aiReviewedAt?' <span class="muted">Reviewed</span>':"")+'</div>').join("")||'<div class="detailrow">No activity yet.</div>';
 const focussedDeals=focusFromRadar&&activeLane==="deals"?[...ops].sort((a,b)=>Number(b.id===radarRecord)-Number(a.id===radarRecord)):ops;
 const opportunityBlock=focussedDeals.map(x=>'<div class="detailrow opportunity-line">'+(focusFromRadar&&x.id===radarRecord?'<span class="pill">Opened from Radar</span> ':"")+'<b>'+esc(x.title||x.name||"Opportunity")+'</b> · '+esc(x.stage||x.status||"Prospecting")+' · '+(recordedEstimate(x)===null?"Unknown":money(recordedEstimate(x)))+' estimated total · '+esc(priceLabel(x))+' quoted · '+esc(x.kind||"Equipment")+' <button class="btn" data-opp-edit="'+esc(x.id)+'">Edit</button><button class="btn" data-opp-quote="'+esc(x.id)+'">Draft quote</button>'+(!closedOpportunity(x)?' <button class="btn" data-survey-opportunity="'+esc(x.id)+'">Book survey</button>':"")+'</div>').join("")||'<div class="detailrow">No opportunities recorded.</div>';
 const loc=siteFor(state.sites,c.id,scope),next=(focusFromRadar&&activeLane!=="deals"&&ts.find(t=>t.id===radarRecord))||ts[0];
 const siteButton=(id,label)=>'<button type="button" class="coverage-chip" data-coverage-site="'+esc(id)+'" aria-pressed="'+(scope===id)+'">'+esc(label)+'</button>';
 const panes=[["overview","Overview"],["deals","Enquiries & quotes"],["actions","Actions & bookings"],["history","People & history"],["fleet","Sites & fleet"]];
 const details={
  overview:memoryPanel(c.id,scope)+brainAccountPanel(c,scope)+renderServiceCoverage(c,state,selection,today(),esc,{compactOverview:true}),
  deals:'<section class="detailsection"><div class="detail-section-heading"><h3>Enquiries & quotes · '+ops.length+'</h3><button class="btn" data-create="opportunity" data-context-company="'+esc(c.id)+'">＋ Add opportunity</button></div>'+opportunityBlock+(!scope?accountRevenue(c):'')+'</section>',
  actions:'<section class="detailsection"><h3>Actions & bookings · '+ts.length+'</h3>'+actionBlock+'</section>',
  history:'<section class="detailsection"><div class="detail-section-heading"><h3>People & history</h3><button class="btn" data-create="contact" data-context-company="'+esc(c.id)+'">Add contact</button></div>'+'<p>'+esc([c.address,c.town,c.postcode,c.industry,c.source].filter(Boolean).join(" · "))+'</p>'+contactBlock+activityBlock+'</section>',
  fleet:'<section class="detailsection"><div class="detail-section-heading"><h3>Sites & fleet</h3><a class="btn" href="/road.html?company='+encodeURIComponent(c.id)+(scope?'&site='+encodeURIComponent(scope):'')+'">Open Road Mode</a></div>'+eqs.map(x=>'<div class="detailrow">'+esc([x.make,x.model,x.serial].filter(Boolean).join(" "))+' <button class="btn" data-edit-equipment="'+esc(x.id)+'">Edit equipment</button></div>').join("")+(eqs.length?"":'<p>No equipment recorded in this view.</p>')+'<button class="btn" data-create="equipment" data-context-company="'+esc(c.id)+'">Add equipment</button> <button class="btn" data-create="site" data-context-company="'+esc(c.id)+'">Add site</button></section>'
 };
 return '<section class="panel detail integrated-account"><div class="detail-actions"><button class="btn" id="back">← '+(focusFromRadar?esc(laneLabels[activeLane]||"Sales Radar"):type(c)==="customer"?"Accounts":"Prospecting")+'</button><button class="btn" data-edit-company="'+esc(c.id)+'">Edit company</button></div><div class="integrated-title"><small>COMPANY 360 · '+esc(type(c).toUpperCase())+'</small><h1>'+esc(name(c))+'</h1><p>'+esc(loc?.name||"All sites")+' · '+esc(main?.name||"No contact recorded")+'</p></div>'
 +(pane==="history"&&type(c)==="prospect"?'<button class="btn" data-convert-company="'+esc(c.id)+'">Convert to customer</button>':'')+'<nav class="integrated-links" aria-label="Choose depot">'+siteButton("","All sites")+siteRows.map(x=>siteButton(x.id,x.name||"Site")).join("")+'</nav>'
 +'<nav class="integrated-panes" aria-label="Company 360 sections">'+panes.map(([key,label])=>'<button data-account-pane="'+key+'" aria-pressed="'+(pane===key)+'">'+label+'</button>').join("")+'</nav>'
 +(pane==="overview"?'<article class="integrated-next"><div><small>NEXT AGREED MOVE</small><h2>'+esc(next?.title||"No action recorded here")+'</h2><p>'+esc(next?.dueDate||"Use a real customer conversation to set the next step.")+'</p><div id="integrated-ai" aria-live="polite"></div></div><div class="integrated-links">'+(next?actionButton(next):'<button class="primary" data-360-log>Log conversation</button>')+'<button class="btn" data-360-ai>Prepare with AI</button></div></article>':'')+(details[pane]||details.overview)+'</section>';
}function pipeline(){
 const stages=SALES_STAGES,open=state.opportunities.filter(o=>!closedOpportunity(o)&&validRecordScope(state,o)),financial=portfolioFinance(open),total=financial.estimatedTotal.value,unknown=financial.estimatedTotal.unknown,review=state.opportunities.filter(o=>dealLifecycle(o).conflict||!validRecordScope(state,o)||closedOpportunity(o)&&!["won","lost","deferred"].includes(dealLifecycle(o).decision)),reviewIds=new Set(review.map(o=>o.id));
 return heading("Sales Pipeline","Every equipment requirement from first qualification to the final decision.")
 +'<div class="toolbar"><span class="muted">'+open.length+' open opportunities · '+(total===null?"Unknown":money(total))+' known estimated total · '+unknown+' unknown · '+state.opportunities.length+' total records</span><button class="primary" data-create="opportunity">＋ New opportunity</button></div>'
 +(review.length?'<section class="panel panelbody" style="margin-bottom:12px"><h3>Historical / conflicting records for review</h3>'+review.map(o=>'<div class="signal-row"><div><b>'+esc(o.title||o.name||"Opportunity")+'</b><small>'+esc(o.stage||"Stage unknown")+' · '+esc(o.status||"Status unknown")+' · excluded from active totals</small></div><button class="btn" data-opp-edit="'+esc(o.id)+'">Review</button></div>').join("")+'</section>':"")+'<div class="columns pipeline-columns">'+stages.map(stage=>{
  const rows=state.opportunities.filter(o=>!reviewIds.has(o.id)&&stageLabel(o)===stage);
  return '<section class="column"><h3>'+stage+' <span>'+rows.length+'</span></h3>'+(rows.map(o=>{
   const c=company(o.companyId),value=recordedEstimate(o);
   return '<article class="opp"><b>'+esc(o.title||o.name||"Opportunity")+'</b><small>'+esc(c?name(c):o.companyName||"Unlinked company")+'</small><strong>'+(value===null?"Unknown":money(value))+'</strong><small>Estimated total · '+esc(priceLabel(o))+' quoted</small><small>'+esc(o.kind||"Equipment")+(o.model?" · "+esc(o.model):"")+(o.quantity?" · Qty "+esc(o.quantity):"")+'</small>'+dealHealth(o,today()).slice(0,3).map(s=>'<small class="deal-health">'+esc(s)+'</small>').join("")+'<div class="opp-controls"><select data-opp-stage="'+esc(o.id)+'">'+stages.map(s=>'<option value="'+esc(s)+'"'+(s===stageLabel(o)?" selected":"")+'>'+s+'</option>').join("")+'</select><button class="btn" data-opp-edit="'+esc(o.id)+'">Edit</button><button class="btn" data-opp-quote="'+esc(o.id)+'">Quote</button></div></article>';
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
 const counts=["site-survey","part-ex-valuation","prospecting-day","customer-visit"].map(k=>monthTasks.filter(t=>calType(t)===k&&!cancelledTask(t)).length);
 const stats=[["Site surveys",counts[0]],["Part-ex valuations",counts[1]],["Prospecting days",counts[2]],["Customer visits",counts[3]]];
 let cellsHtml="";
 for(let n=0;n<cells;n++){
  const dayNumber=n-offset+1,d=new Date(y,m,dayNumber),key=calKey(d),inMonth=d.getMonth()===m,events=calEventsFor(key),todayFlag=key===today();
  const visible=events.slice(0,3).map(t=>{
   const type=calType(t),done=closedTask(t);
   const time=t.allDay?"All day":t.startTime||"";
   return '<button class="cal-event '+esc(type.replace(/[^a-z-]/g,""))+(done?" is-done":"")+'" data-cal-open="'+esc(t.id)+'" title="'+esc((time?time+" · ":"")+t.title)+'"><span>'+esc(time?time+" ":"")+'</span>'+esc(t.title||calTypeLabel(type))+(cancelledTask(t)?" · Cancelled":"")+'</button>';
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
 +'<div class="field"><label>Location / site address</label><input id="cal-location" value="'+esc(editing?.location||siteFor(state.sites,calendarContextCompany,state.opportunities.find(o=>o.id===contextOpportunity)?.siteId||coverageSelection(calendarContextCompany).site)?.name||"")+'" placeholder="Customer depot, industrial estate or town"></div>'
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
 Object.assign(item,{title,companyId:cid,companyName:c?name(c):"",dueDate:due,type:"appointment",category:"appointment",eventType:type,calendarEvent:true,allDay:isAllDay,startTime:start,endTime:end,location:value("cal-location"),siteId:siteFor(state.sites,cid,opp?.siteId||source?.siteId||(item.companyId===cid?item.siteId:"")||(calendarContextCompany===cid?coverageSelection(cid).site:""))?.id||"",notes:value("cal-notes"),opportunityId:oppId||source?.opportunityId||"",updatedAt:new Date().toISOString()});if(source){const now=new Date().toISOString();source.status="completed";source.completedAt=now;source.updatedAt=now;source.replacedByTaskId=item.id;item.replacesTaskId=source.id;}
 const ok=await save();if(ok){calendarEditId="";close();calendarMonth=new Date(calParse(due).getFullYear(),calParse(due).getMonth(),1);render();toast(before?"Calendar booking updated.":source?"Booking saved; selected reminder completed.":"Booking saved to the shared CRM calendar.");}
 else{if(before)Object.assign(item,before);else state.tasks=state.tasks.filter(x=>x!==item);toast("Booking was not saved. Previous state restored.");}
}
function openCalendarEvent(idValue){
 const item=state.tasks.find(t=>t.id===idValue);if(!item)return;
 const type=calType(item),c=company(item.companyId),done=closedTask(item);
 const detail='<div class="cal-detail"><span class="cal-category '+esc(type.replace(/[^a-z-]/g,""))+'">'+esc(calTypeLabel(type))+'</span><h3>'+esc(item.title||"Calendar item")+'</h3><p><b>Date:</b> '+esc(calLabel(item.dueDate))+(item.allDay?" · All day":(item.startTime?" · "+esc(item.startTime):"")+(item.endTime?" to "+esc(item.endTime):""))+'</p>'
 +(c?'<p><b>Company:</b> '+esc(name(c))+'</p>':"")+(item.location?'<p><b>Location:</b> '+esc(item.location)+'</p>':"")+(item.notes?'<p><b>Notes:</b> '+esc(item.notes)+'</p>':"")
 +(item.surveyActivityId?'<p class="cal-saved">Survey findings are saved against this customer.</p>':"")
 +'</div>';
 let foot='<button class="btn" data-close>Close</button>';if(item.calendarEvent&&!cancelledTask(item))foot+='<button class="btn" data-cal-edit="'+esc(item.id)+'">Edit booking</button>';
 if(!cancelledTask(item)&&type==="site-survey"&&!item.surveyActivityId)foot+='<button class="primary" data-cal-survey="'+esc(item.id)+'">Record survey findings</button>';
 if(!cancelledTask(item)&&type==="part-ex-valuation"&&!item.valuationActivityId)foot+='<button class="primary" data-cal-valuation="'+esc(item.id)+'">Record valuation</button>';
 if(!done)foot+='<button class="btn" data-cal-complete="'+esc(item.id)+'">Mark complete</button>';
 foot+='<button class="btn danger" data-cal-delete="'+esc(item.id)+'">Delete</button>';
 modal("Calendar booking",cancelledTask(item)?"This booking was cancelled. History retained.":done?"This booking is marked complete.":"Review this booking and record the outcome.",detail,foot);
}
async function openCalendarDay(key){
 const events=calEventsFor(key),body=events.map(t=>'<button class="cal-day-list-item" data-cal-open="'+esc(t.id)+'"><b>'+esc(t.title||calTypeLabel(calType(t)))+'</b><small>'+esc(calTypeLabel(calType(t)))+' · '+esc(t.allDay?"All day":t.startTime||"Time not set")+'</small></button>').join("")||'<p class="muted">No bookings on this date.</p>';
 modal("All bookings · "+calLabel(key),events.length+" calendar items",'<div class="cal-day-list">'+body+'</div>','<button class="btn" data-close>Close</button>');
}
async function completeCalendarEvent(idValue){
 const item=state.tasks.find(t=>t.id===idValue);if(!item||closedTask(item))return;
 const before=JSON.parse(JSON.stringify(item));item.status="completed";item.completedAt=new Date().toISOString();
 if(await save()){close();render();toast("Calendar item marked complete.");}else{Object.assign(item,before);toast("Could not save the completion. Please retry.");}
}
async function deleteCalendarEvent(idValue){
 if(!confirm("Delete this calendar item?"))return;
 const before=state.tasks.slice();state.tasks=state.tasks.filter(t=>t.id!==idValue);
 if(await save()){close();render();toast("Calendar item deleted.");}else{state.tasks=before;toast("Could not delete this item.");}
}
function surveyMatchesSite(appointment,opportunity){
 return !appointment.siteId||!opportunity.siteId||appointment.siteId===opportunity.siteId;
}
function surveyModal(eventId){
 const item=state.tasks.find(t=>t.id===eventId),c=item&&company(item.companyId);if(!item||!c||item.surveyActivityId)return toast("Survey already recorded or booking unavailable.");const deals=state.opportunities.filter(o=>o.companyId===c.id&&!closedOpportunity(o)&&surveyMatchesSite(item,o)),initial=deals.some(o=>o.id===item.opportunityId)?item.opportunityId:deals.length===1?deals[0].id:deals.length===0?"new":"";
 const body='<div class="survey-context"><b>'+esc(name(c))+'</b><span>'+esc(item.title)+' · '+esc(calLabel(item.dueDate))+'</span></div>'
 +'<div class="field"><label>Which commercial requirement is this survey for?</label><select id="sv-opportunity"><option value="">Choose the requirement</option>'+deals.map(o=>'<option value="'+esc(o.id)+'"'+(initial===o.id?' selected':'')+'>'+esc(o.title||o.name)+' · '+esc(o.stage)+'</option>').join('')+'<option value="new" '+(initial==='new'?'selected':'')+'>Create a genuinely new opportunity</option></select><small class="muted">Choose an existing requirement whenever possible. Requirements at other named depots are excluded. Existing quotes and commercial terms will be preserved.</small></div>'+roleInput('sv-','performed-role','Who performed the survey?')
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
 if(existing&&!surveyMatchesSite(item,existing))return toast("This survey and opportunity refer to different depots. Correct the booking before saving.");
 if((item.siteId&&!siteFor(state.sites,c.id,item.siteId))||(existing?.siteId&&!siteFor(state.sites,c.id,existing.siteId)))return toast("The selected depot is no longer linked to this company. Correct the records before saving.");
 if(choice==="new"&&state.opportunities.some(o=>o.companyId===c.id&&!closedOpportunity(o))&&!confirm("Create a separate requirement rather than update an existing open opportunity?"))return;
 const requirements={application:val("sv-application"),load:val("sv-load"),liftHeight:val("sv-height"),shifts:val("sv-shifts"),aisleWidth:val("sv-aisle"),existingFleet:val("sv-fleet"),attachments:val("sv-attachments"),power:val("sv-power"),charging:val("sv-charging"),floor:val("sv-floor"),notes:val("sv-notes")};
 const lines=Object.entries(requirements).filter(([,v])=>v).map(([k,v])=>k.replace(/[A-Z]/g,m=>" "+m.toLowerCase())+": "+v);
 if(!lines.length)return toast("Add at least one survey finding before saving.");
 const entered=val("sv-value"),amount=entered===""?null:Number(entered);if(amount!==null&&(!Number.isFinite(amount)||amount<0))return toast("Enter a valid indicative total or leave it blank.");
 const summary=lines.join("\n"),now=new Date().toISOString(),activityId=id(),oppId=existing?.id||id(),taskId=id(),performedRole=val("sv-performed-role")||"unknown";
 const surveySite=siteFor(state.sites,c.id,item.siteId||existing?.siteId)?.id||"";
 const activity={id:activityId,companyId:c.id,companyName:name(c),siteId:surveySite,opportunityId:oppId,type:"site-survey",title:"Site survey findings",description:summary,notes:summary,requirements,appointmentId:item.id,performedRole,createdAt:now,source:"FSI Calendar"};
 state.activities.unshift(activity);
 item.status="completed";item.completedAt=now;item.updatedAt=now;item.surveyActivityId=activityId;item.opportunityId=oppId;
 const opp=existing||{id:oppId,title:"Equipment requirement · "+name(c),name:"Equipment requirement · "+name(c),companyId:c.id,companyName:name(c),stage:"Qualified",status:"open",source:"Site survey",siteId:surveySite,createdAt:now,stageChangedAt:now};
 if(!existing)state.opportunities.unshift(opp);
 if(surveySite&&!opp.siteId)opp.siteId=surveySite;
 if(surveySite&&!item.siteId)item.siteId=surveySite;
 if(stageLabel(opp)==="Prospecting"){opp.stage="Qualified";opp.stageChangedAt=now;}
 if(!opp.qualifiedAt)opp.qualifiedAt=today();
 if(amount!==null){opp.value=amount;opp.estimateKnown=true;}
 Object.assign(opp,{surveyActivityId:activityId,surveyNotes:summary,requirements:{...(opp.requirements||{}),...Object.fromEntries(Object.entries(requirements).filter(([,v])=>v))},updatedAt:now});
 const prior=state.tasks.find(t=>t.companyId===c.id&&t.opportunityId===oppId&&!doneTask(t)&&t.type==="quotation");
 const needsQuote=!["Quoted","Negotiation"].includes(stageLabel(opp));
 if(needsQuote&&!prior)state.tasks.unshift({id:taskId,title:"Prepare quotation · "+name(c),companyId:c.id,companyName:name(c),siteId:surveySite,opportunityId:oppId,type:"quotation",category:"follow-up",dueDate:calBusinessDay(item.dueDate||today(),1),status:"open",notes:"Prepare a quotation using the site survey findings. Review equipment fit, specification, availability and commercial terms.",source:"Site survey",surveyActivityId:activityId,createdAt:now});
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
 const box=$("#global-search-results");if(!box)return;if(q.trim().length<2){box.hidden=true;box.innerHTML="";return;}
 const result=searchMemory(state,q,{limit:12});
 box.innerHTML=result.results.length?result.results.map(x=>'<button type="button" class="global-search-result" data-memory-record="'+esc(x.key)+'" data-memory-origin="global"><b>'+esc(x.title)+'</b><small>'+esc(x.label)+' · '+esc(x.companyName)+' · '+esc(x.extract)+'</small></button>').join("")+'<button class="global-search-result" data-memory-global="'+esc(q)+'">Search all '+result.total+' matching records</button>':'<div class="global-search-empty">No matching records found.</div>';box.hidden=false;
}
function render(){removeAccountMap();const p=$("#page");if(!storageLoaded){p.innerHTML='<section class="panel panelbody"><h1>Workspace unavailable</h1><p>Records could not be loaded. No empty or incomplete CRM data is shown. Reload to try again.</p><button class="btn" id="retry-load">Reload records</button></section>';$("#retry-load").addEventListener("click",()=>location.reload());return;}p.innerHTML=view==="atlas"?atlasWorkspace():view==="radar360"?integratedRadar():view==="work"?work():view==="call"?callMode():view==="close"?closeMode():view==="crm"?crm():view==="farming"?farming():view==="pipeline"?pipeline():view==="performance"?renderPerformance(state,today(),perfPeriod,perfRole):view==="calendar"?calendar():view==="equipment"?equipment():settings();if(view==="atlas")bindAtlasWorkspace();const mapHost=$("#coverage-map"),mapCompany=mapHost&&company(selected);if(mapCompany)mountAccountMap(mapHost,coverageLocations(state,mapCompany),coverageSelection(selected).site,sid=>selectCoverage(mapCompany.id,sid));$$(".nav").forEach(n=>n.classList.toggle("active",n.dataset.view===view));$("#prospect-count").textContent=state.companies.filter(c=>type(c)==="prospect").length;$("#page-new")?.addEventListener("click",menu);$("#work-filter")?.addEventListener("change",e=>{workFilter=e.target.value;workPage=0;render();});$("#perf-period")?.addEventListener("change",e=>{perfPeriod=e.target.value;render();});$("#perf-role")?.addEventListener("change",e=>{perfRole=e.target.value;render();});
$("#cal-prev")?.addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);render();});
$("#cal-next")?.addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);render();});
$("#cal-today")?.addEventListener("click",()=>{calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);render();});
$("#farming-filter")?.addEventListener("input",e=>{const q=e.target.value.toLowerCase();$$("#farming-table tbody tr[data-search]").forEach(row=>row.hidden=!row.dataset.search.includes(q));});$$("#page [data-opp-stage]").forEach(el=>el.addEventListener("change",async()=>changeOpportunityStage(el.dataset.oppStage,el.value)));
$$("[data-task-complete]").forEach(x=>x.addEventListener("click",()=>completeTask(x.dataset.taskComplete)));
$$("[data-task-open]").forEach(x=>x.addEventListener("click",()=>{const c=company(x.dataset.taskOpen);if(!c)return;view=type(c)==="customer"?"farming":"crm";tab="prospects";selected=c.id;render();}));
$$("[data-tab]").forEach(x=>x.addEventListener("click",()=>{tab=x.dataset.tab;selected="";render();}));$$("[data-company]").forEach(x=>x.addEventListener("click",e=>{if(e.target.closest("button,a,input,select"))return;selected=x.dataset.company;render();}));$("#back")?.addEventListener("click",()=>{selected="";if(focusFromRadar){view="radar360";focusFromRadar=false;}render();});$("#filter")?.addEventListener("input",e=>{const q=e.target.value.toLowerCase(),a=tab==="prospects"||tab==="customers"?state.companies.filter(c=>type(c)===(tab==="prospects"?"prospect":"customer")).filter(c=>[name(c),c.town,c.website].join(" ").toLowerCase().includes(q)):tab==="contacts"?state.contacts.filter(c=>[c.name,c.email,c.companyName].join(" ").toLowerCase().includes(q)):state.sites.filter(c=>[c.name,c.address,c.companyName].join(" ").toLowerCase().includes(q));$("#records").innerHTML=tab==="prospects"||tab==="customers"?table(a):tab==="contacts"?contacts(a):sites(a);$$("[data-company]").forEach(x=>x.addEventListener("click",()=>{selected=x.dataset.company;render();}));});$("#save-settings")?.addEventListener("click",guardedMutation(async()=>{const previous=state.settings.territory;state.settings.territory=$("#territory").value;if(await save())toast("Settings saved.");else{state.settings.territory=previous;$("#territory").value=previous;toast("Settings were not saved. Previous value restored.");}}));$("#export")?.addEventListener("click",()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="fsi-backup-"+today()+".json";a.click();URL.revokeObjectURL(u);});$("#import")?.addEventListener("change",guardedMutation(async e=>{const f=e.target.files?.[0];if(!f)return;try{const raw=JSON.parse(await f.text());if(!raw||!["companies","contacts","sites","equipment","opportunities","tasks","activities"].every(k=>Array.isArray(raw[k])&&raw[k].every(v=>v&&typeof v==="object"&&!Array.isArray(v))))throw Error("Invalid backup");const x=norm(raw);if(confirm("Replace the current records with this backup?")){const previous=state;state=x;if(await save()){render();toast("Backup imported and saved.");}else{state=previous;render();toast("Backup was not imported because cloud saving failed. Existing records restored.");}}}catch{toast("Backup file could not be read or is not a valid complete CRM backup.");}}));}
function modal(title,sub,body,foot){$("#overlay").hidden=false;$("#modal").classList.add("open");$("#modal").innerHTML='<div class="modal"><div class="modalhead"><div><h2>'+esc(title)+'</h2><p>'+esc(sub)+'</p></div><button class="close" data-close>×</button></div><div class="modalbody">'+body+'</div><div class="modalfoot">'+foot+'</div></div>';document.body.style.overflow="hidden";}
function close(){sellingReturn="";captureReview=null;interactionCompany="";interactionActivityId="";$("#overlay").hidden=true;$("#modal").classList.remove("open");$("#modal").innerHTML="";document.body.style.overflow="";}
function menu(){modal("What would you like to create?","Quick actions are available throughout FSI.",'<div class="quickgrid">'+[["prospect","＋","New prospect","Add a potential customer"],["customer","▦","New customer","Register an existing account"],["opportunity","◈","New opportunity","Record a sales requirement"],["task","✓","Task / reminder","Create a follow-up action"],["site","⌖","Customer site","Record a customer location"],["equipment","▤","Equipment","Add a machine or fleet item"]].map(x=>'<button class="quick" data-create="'+x[0]+'"><span class="quickicon">'+x[1]+'</span><span><b>'+x[2]+'</b><small>'+x[3]+'</small></span></button>').join("")+'</div><p class="muted" style="margin-top:13px">Start with the essentials. Add more detail as the relationship develops.</p>','<span class="muted">Universal quick-create</span><button class="btn" data-close>Cancel</button>');}
function stepper(n){return '<div class="steps">'+["Business","Contact","Next action"].map((x,i)=>'<div><div class="step '+(i===n?"active":i<n?"done":"")+'"><span>'+(i<n?"✓":i+1)+'</span>'+x+'</div><div class="stepbar '+(i<n?"done":"")+'"></div></div>').join("")+'</div>';}
function field(l,k,v,p,t="text",area=false){return '<div class="field"><label>'+l+'</label>'+(area?'<textarea data-draft="'+k+'" placeholder="'+esc(p)+'">'+esc(v)+'</textarea>':'<input data-draft="'+k+'" type="'+t+'" value="'+esc(v)+'" placeholder="'+esc(p)+'">')+'</div>';}
function duplicates(){const n=s=>String(s||"").toLowerCase().replace(/\b(limited|ltd|plc|llp)\b/g,"").replace(/[^a-z0-9]/g,""),q=n(draft.company);return state.companies.filter(c=>n(c.name||c.companyName)===q&&q);}
function prospect(n,error=""){let b='<h3 class="modaltitle">Add a potential customer</h3><p class="modalsub">One quick form. Only the business name is required. You can add or change everything else later.</p>';const d=duplicates();if(d.length)b+='<div class="alert"><b>Possible existing record</b>'+d.map(c=>esc(name(c))).join(" · ")+'. Check before creating another company.</div>';const grid='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">';b+='<h4 class="eyebrow">Business details</h4>'+grid+field("Business name *","company",draft.company,"e.g. ABC Distribution Ltd")+field("Street address","address",draft.address,"Building, street, industrial estate")+field("Town","town",draft.town,"e.g. Swansea")+field("Postcode","postcode",draft.postcode,"e.g. SA11 1AA")+field("Website (optional)","website",draft.website,"https://www.company.co.uk","url")+'</div><h4 class="eyebrow" style="margin-top:16px">Main contact · optional</h4>'+grid+field("Contact name","contact",draft.contact,"Full name")+field("Job title","jobTitle",draft.jobTitle,"e.g. Warehouse Manager")+field("Email address","email",draft.email,"name@company.co.uk","email")+field("Telephone","phone",draft.phone,"Contact telephone","tel")+'</div><h4 class="eyebrow" style="margin-top:16px">Next step</h4><div class="field"><label>How did you find this prospect?</label><select id="source">'+["Outbound","Referral","Website","Event","Existing relationship","Other"].map(x=>'<option '+(draft.source===x?"selected":"")+'>'+x+'</option>').join("")+'</select></div><label class="checkrow"><input id="origin-confirm" type="checkbox" '+(draft.originConfirmed?'checked':'')+'> I personally sourced this new prospect (counts towards my performance)</label><div class="field"><label>Next action</label><div class="radiolist">'+[["Call","Phone call first (recommended)"],["Intro email","Send introductory email, then phone"],["Site visit","Arrange a site visit"],["Research","Research before contacting"]].map(x=>'<label class="radio"><input name="action" type="radio" value="'+x[0]+'" '+(draft.action===x[0]?"checked":"")+'>'+x[1]+'</label>').join("")+'</div></div><div class="field"><label>Follow-up date</label><input type="date" id="due" value="'+esc(draft.due)+'"></div>'+field("Initial note (optional)","note",draft.note,"e.g. Large warehouse, existing Toyota fleet…","text",true)+'<div class="preview"><b>Ready to save</b><p>FSI will create the company, any contact details entered, a note and a linked follow-up task.</p></div>';if(error)b+='<div class="error">'+esc(error)+'</div>';modal("Create prospect","A simple CRM entry · one screen",b,'<button class="btn" data-step-back>Cancel</button><button class="primary" data-step-next>Save prospect</button>');if(quickProspect)compactProspect();
 if(error==="Please enter the business name first."){
  const input=$('#modal [data-draft="company"]');
  input.addEventListener("input",()=>{if(input.value.trim())$("#modal .error")?.remove();});
 }
}
function compactProspect(){const body=$("#modal .modalbody"),more=document.createElement("details");more.className="sell-more";more.innerHTML="<summary>Optional contact details & follow-up settings</summary>";const keep=["company","town","note"];for(const el of $$("#modal [data-draft]")){if(!keep.includes(el.dataset.draft))more.appendChild(el.closest(".field")||el.parentElement);}for(const el of [$("#source"),$("#due"),$('input[name="action"]')]){const f=el?.closest(".field");if(f)more.appendChild(f);}for(const e of $$("#modal .modalbody > h4,#modal .modalbody > .preview"))e.hidden=true;body.appendChild(more);$("#modal .modalhead h2").textContent="Quick prospect";$("#modal .modaltitle").hidden=true;$("#modal .modalsub").textContent="Name, location, a note. Optional details can wait. Default: call tomorrow.";} 
function capture(){$$("#modal [data-draft]").forEach(e=>draft[e.dataset.draft]=e.value);if($("#no-contact"))draft.noContact=$("#no-contact").checked;if($("#source"))draft.source=$("#source").value;if($("#origin-confirm"))draft.originConfirmed=$("#origin-confirm").checked;if($("#due"))draft.due=$("#due").value;const a=$('input[name="action"]:checked');if(a)draft.action=a.value;}
function openProspect(compact=false){quickProspect=compact===true;draft={company:"",address:"",town:"",postcode:"",website:"",contact:"",jobTitle:"",email:"",phone:"",noContact:false,source:"Outbound",originConfirmed:false,note:"",action:"Call",due:day(1)};prospect(0);}
function prospectSaved(cid){const c=company(cid);if(!c)return;modal("Prospect saved","The company has been saved to your CRM workspace.",'<div class="empty"><div class="emptyicon">✓</div><b>'+esc(c.name)+'</b><p>Company details and the linked follow-up are saved to cloud storage.</p></div>','<button class="btn" data-close>Close</button><button class="primary" data-view-created="'+cid+'">View prospect</button>');}
async function createProspect(){if(!draft.company.trim())return prospect(0,"Please enter the business name first.");if(draft.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email))return prospect(0,"Please check the contact email address.");const d=duplicates();if(d.length&&!confirm("A similar company exists: "+d.map(name).join(", ")+". Create a separate record anyway?"))return;const cid=id(),now=new Date().toISOString(),c={id:cid,name:draft.company.trim(),companyName:draft.company.trim(),recordType:"prospect",type:"prospect",status:"prospect",address:draft.address.trim(),town:draft.town.trim(),location:draft.town.trim(),postcode:draft.postcode.trim(),website:draft.website.trim(),source:draft.source,originRole:draft.originConfirmed?"personal":"unknown",originConfirmed:!!draft.originConfirmed,createdAt:now,updatedAt:now};state.companies.unshift(c);if(draft.contact.trim()||draft.email.trim()||draft.phone.trim())state.contacts.unshift({id:id(),companyId:cid,companyName:c.name,name:draft.contact.trim(),jobTitle:draft.jobTitle.trim(),email:draft.email.trim(),phone:draft.phone.trim(),isPrimary:true,createdAt:now});if(draft.note.trim())state.activities.unshift({id:id(),companyId:cid,companyName:c.name,type:"note",description:draft.note.trim(),source:draft.source,createdAt:now});state.activities.unshift({id:id(),companyId:cid,companyName:c.name,type:"prospect-created",description:"Prospect created via quick-create",source:draft.source,createdAt:now});state.tasks.unshift({id:id(),companyId:cid,companyName:c.name,title:draft.action+" · "+c.name,type:draft.action.toLowerCase(),dueDate:draft.due||"",status:"open",createdAt:now});const saved=await save();if(saved){render();prospectSaved(cid);}else{toast("Prospect save not confirmed. Your form is retained. Check the cloud status before retrying.");}}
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
  const opts=state.companies.slice().sort((a,b)=>name(a).localeCompare(name(b))).map(c=>'<option value="'+esc(c.id)+'"'+(context===c.id?" selected":"")+'>'+esc(name(c))+'</option>').join("");
  modal("Add contact","Add another person to an existing company record.",'<div class="field"><label>Company *</label><select id="simple-company"><option value="">Choose a company</option>'+opts+'</select></div><div class="field"><label>Contact name *</label><input id="simple-name" required></div><div class="field"><label>Job title</label><input id="simple-jobTitle"></div><div class="field"><label>Email</label><input id="simple-email" type="email"></div><div class="field"><label>Telephone</label><input id="simple-phone" type="tel"></div><label class="checkrow"><input id="simple-primary" type="checkbox"> Make this the primary contact</label>','<button class="btn" data-close>Cancel</button><button class="primary" data-simple-save="contact">Add contact</button>');
  return;
 }
 const cfg={customer:[["name","Company name *"],["address","Street address"],["town","Town / city"],["postcode","Postcode"],["contact","Main contact"],["email","Email address"],["phone","Telephone number"]],opportunity:[["title","Opportunity name *"],["value","Estimated total opportunity value (£)"],["quotedValue","Quoted amount / rate (£)"],["grossProfit","Expected gross profit (£)"],["quantity","Quantity"],["model","Machine / product"],["probability","Probability (%)"],["expectedCloseDate","Expected close date"],["competitor","Competitor"],["blocker","Blocker / risk"],["nextAction","Next action"],["term","Hire / service term"],["quotedAt","Actual quotation date (if issued)"],["quoteValidity","Quote validity (days)"],["deliveryTime","Delivery / availability"],["notes","Internal notes"],["customerTerms","Customer-facing terms"]],task:[["title","Task description *"],["dueDate","Due date"]],site:[["name","Site / location name *"],["address","Address"],["postcode","Postcode"]],equipment:[["make","Manufacturer"],["model","Model / description *"],["serial","Serial number"],["contractEndDate","Hire contract end"],["serviceDueDate","Service due"],["trainingReviewDate","Training review"]]}[kind];
 const linked=["opportunity","task","site","equipment"].includes(kind)?'<div class="field"><label>Related company'+(kind==="task"?"":" *")+'</label><select id="simple-company"><option value="">'+(kind==="task"?"No company linked":"Choose a company")+'</option>'+state.companies.map(c=>'<option value="'+esc(c.id)+'"'+(context===c.id?" selected":"")+'>'+esc(name(c))+'</option>').join("")+'</select></div>':"";
 const f=(cfg||[]).map(x=>'<div class="field"><label>'+x[1]+'</label><input id="simple-'+x[0]+'" type="'+(["dueDate","expectedCloseDate","contractEndDate","serviceDueDate","trainingReviewDate","quotedAt"].includes(x[0])?"date":["email"].includes(x[0])?"email":["value","quotedValue","grossProfit","quantity","probability","quoteValidity"].includes(x[0])?"number":"text")+'" '+(x[0]==="dueDate"?'value="'+day(1)+'"':x[0]==="probability"?'min="0" max="100"':"")+'></div>').join("");
 const oppExtra=kind==="opportunity"?'<div class="field"><label>Opportunity type</label><select id="simple-kind"><option>New truck sale</option><option>Used truck sale</option><option>Contract hire</option><option>Casual hire</option><option>Training</option><option>Service / maintenance</option><option>Other</option></select></div><div class="field"><label>Price basis</label><select id="simple-priceBasis"><option value="">Not confirmed</option><option>One-off</option><option>Per day</option><option>Per week</option><option>Per month</option></select></div><div class="field"><label>Stage</label><select id="simple-stage">'+SALES_STAGES.map(s=>'<option>'+s+'</option>').join("")+'</select></div>':"";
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
 // Track this form's inserted rows so failed saves cannot be retried as duplicates.
 const collections={customer:["companies","contacts"],opportunity:["opportunities"],task:["tasks"],site:["sites"],equipment:["equipment"]}[k]||[];
 const previousHeads=new Map(collections.map(key=>[key,state[key][0]]));
 if(k==="customer"){
  if(!v("name"))return toast("Please enter a company name.");if(v("email")&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email")))return toast("Please check the contact email address.");
  const companyKey=s=>String(s||"").toLowerCase().replace(/\b(limited|ltd|plc|llp)\b/g,"").replace(/[^a-z0-9]/g,"");if(state.companies.some(x=>companyKey(name(x))===companyKey(v("name"))))return toast("A company with that name already exists. Open its existing CRM record instead of creating a duplicate.");
  const o={id:id(),name:v("name"),companyName:v("name"),recordType:"customer",type:"customer",status:"customer",address:v("address"),town:v("town"),postcode:v("postcode"),createdAt:now};
  state.companies.unshift(o);if(v("contact")||v("email")||v("phone"))state.contacts.unshift({id:id(),companyId:o.id,companyName:o.name,name:v("contact"),email:v("email"),phone:v("phone"),isPrimary:true,createdAt:now});
 }
 if(k==="opportunity"){
  if(!c)return toast("Choose the company this opportunity belongs to.");
  if(!v("title"))return toast("Please enter an opportunity name.");
  const financial=Object.fromEntries(["value","quotedValue","grossProfit","quantity","probability","quoteValidity"].map(k=>[k,v(k)]));const error=opportunityError(financial);if(error)return toast(error);const evidence=commercialData("simple-");const ce=commercialError(evidence,v("stage")||"Prospecting");if(ce)return toast(ce);
  state.opportunities.unshift({...evidence,stageChangedAt:now,id:id(),title:v("title"),name:v("title"),companyId:cid,companyName:name(c),siteId:siteFor(state.sites,cid,coverageSelection(cid).site)?.id||"",value:Number(v("value"))||0,quotedValue:Number(v("quotedValue"))||0,grossProfit:Number(v("grossProfit"))||0,quantity:Number(v("quantity"))||0,model:v("model"),probability:Number(v("probability"))||0,expectedCloseDate:v("expectedCloseDate"),competitor:v("competitor"),blocker:v("blocker"),nextAction:v("nextAction"),term:v("term"),quotedAt:v("quotedAt"),quoteValidity:Number(v("quoteValidity"))||0,deliveryTime:v("deliveryTime"),customerTerms:v("customerTerms"),priceBasis:v("priceBasis"),notes:v("notes"),kind:v("kind")||"New truck sale",stage:v("stage")||"Prospecting",status:["Won","Lost","Deferred"].includes(v("stage"))?v("stage").toLowerCase():"open",createdAt:now,updatedAt:now});
 }
 if(k==="task"){if(!v("title"))return toast("Please enter a task description.");state.tasks.unshift({id:id(),title:v("title"),companyId:cid,companyName:c?name(c):"",dueDate:v("dueDate"),status:"open",createdAt:now});}
 if(k==="site"){if(!c)return toast("Choose the company for this site.");if(!v("name"))return toast("Please enter a site name.");state.sites.unshift({id:id(),name:v("name"),companyId:cid,companyName:c?name(c):"",address:v("address"),postcode:v("postcode"),createdAt:now});}
 if(k==="equipment"){if(!v("model"))return toast("Please enter a model or description.");if(!c)return toast("Choose the company for this machine.");state.equipment.unshift({id:id(),make:v("make"),model:v("model"),serial:v("serial"),contractEndDate:v("contractEndDate"),serviceDueDate:v("serviceDueDate"),trainingReviewDate:v("trainingReviewDate"),companyId:cid,companyName:name(c),siteId:siteFor(state.sites,cid,coverageSelection(cid).site)?.id||"",createdAt:now});}
 const inserted=collections.filter(key=>state[key][0]!==previousHeads.get(key)).map(key=>[key,state[key][0]]);
 const saved=await save();
 if(saved){close();render();toast("Record saved to cloud.");}
 else{for(const [key,row] of inserted)state[key]=state[key].filter(item=>item!==row);}

}
function printDraftQuotation(oppId){
 const o=state.opportunities.find(x=>x.id===oppId),c=o&&company(o.companyId);if(!o||!c)return toast("Link this opportunity to a company before drafting a quotation.");
 const contact=primaryContact(c.id),ref=o.quoteReference||("FSI-DRAFT-"+String(o.id).slice(-6).toUpperCase()),date=new Date().toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
 const address=[c.address,c.town||c.location,c.postcode].filter(Boolean).join(", "),basis=quotationBasis(o),basisLabel=basis==="Per week"?"Weekly rate":basis==="Per day"?"Daily rate":basis==="Per month"?"Monthly rate":basis==="One-off"?"Quoted value":"Quoted amount (basis unconfirmed)";
 const amount=Number(o.quotedValue)||0,price=amount>0?exactMoney(amount)+(basis==="One-off"?"":" / "+basis.replace("Per ","")):"Pricing to be confirmed";
 const escape=esc;
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(ref)+' · Draft quotation</title><style>*{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#23384d;margin:0;background:#f1f4f7}.sheet{max-width:850px;margin:28px auto;background:#fff;padding:48px 54px;box-shadow:0 8px 30px #10243b1a}.top{display:flex;justify-content:space-between;gap:25px;border-bottom:3px solid #142d4e;padding-bottom:22px}.brand{font-size:24px;font-weight:800;letter-spacing:.14em;color:#142d4e}.brand small{display:block;font-size:9px;letter-spacing:.12em;color:#718398;margin-top:5px}.draft{color:#a36e1e;font-weight:800;letter-spacing:.14em;font-size:10px;text-align:right}.meta{font-size:11px;color:#74859a;line-height:1.7;text-align:right}.title{margin:32px 0 20px;font-size:26px;color:#142d4e}.two{display:grid;grid-template-columns:1fr 1fr;gap:30px}.label{font-size:9px;letter-spacing:.12em;color:#74859a;font-weight:800;margin-bottom:8px}.customer{font-size:13px;line-height:1.7}.table{margin-top:28px;border:1px solid #e0e7ee;border-radius:8px;overflow:hidden}.row{display:grid;grid-template-columns:1fr 140px 150px;gap:15px;padding:14px 16px;border-bottom:1px solid #e7edf2}.row.head{background:#f3f6f9;color:#687d91;font-size:10px;font-weight:800;text-transform:uppercase}.row:last-child{border:0}.value{text-align:right;font-weight:700}.terms{margin-top:28px;padding:17px;background:#f6f8fa;border-left:3px solid #d4a346;line-height:1.6;font-size:12px}.foot{margin-top:35px;border-top:1px solid #e2e8ee;padding-top:14px;color:#7e8fa0;font-size:10px;line-height:1.6}.actions{max-width:850px;margin:12px auto;display:flex;justify-content:flex-end;gap:8px}.actions button{border:0;border-radius:8px;padding:11px 18px;background:#142d4e;color:#fff;font-weight:700;cursor:pointer}@media print{body{background:white}.sheet{margin:0 auto;box-shadow:none;padding:10mm}.actions{display:none}}</style></head><body><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div><main class="sheet"><header class="top"><div><div class="brand">FSI<small>COMMERCIAL WORKSPACE</small></div></div><div><div class="draft">DRAFT QUOTATION</div><div class="meta">'+escape(ref)+'<br>'+escape(date)+'<br>Prepared for review</div></div></header><h1 class="title">'+escape(o.title||o.name||"Equipment proposal")+'</h1><div class="two"><div><div class="label">PREPARED FOR</div><div class="customer"><b>'+escape(name(c))+'</b><br>'+escape(address||"Address not recorded")+(contact?.name?"<br>For the attention of "+escape(contact.name):"")+'</div></div><div><div class="label">PROPOSAL DETAILS</div><div class="customer">'+escape(o.kind||"Equipment proposal")+'<br>'+(o.term?"Term: "+escape(o.term)+"<br>":"")+(o.deliveryTime?"Availability: "+escape(o.deliveryTime):"Availability to be confirmed")+'</div></div></div><section class="table"><div class="row head"><span>Description</span><span>Quantity</span><span class="value">'+escape(basisLabel)+'</span></div><div class="row"><span><b>'+escape(o.model||o.title||"Equipment / service")+'</b>'+(o.model&&o.title&&o.model.trim()!==o.title.trim()?"<br>"+escape(o.title):"")+'</span><span>'+escape(Number(o.quantity)>0?o.quantity:"To confirm")+'</span><span class="value">'+escape(price)+'</span></div></section><div class="terms"><b>Commercial terms</b><br>'+escape(o.customerTerms||"Commercial terms, VAT treatment, delivery, warranty, payment terms and availability must be confirmed in the final quotation.")+(o.quoteValidity>0?"<br>Draft validity: "+escape(o.quoteValidity)+" days from the date above.":"")+'</div><div class="foot">This document is a draft generated from the FSI opportunity record. It is not an order confirmation or final contractual offer. Confirm specification, pricing, VAT treatment, availability, delivery, warranty and payment terms before issuing to the customer.</div></main></body></html>';
 const win=window.open("","_blank");if(!win)return toast("The quotation window was blocked. Allow pop-ups for FSI and try again.");win.document.open();win.document.write(html);win.document.close();win.focus();win.opener=null;
}
function opportunityEditorFields(o){
 const field=(id,label,type="text")=>'<div class="field"><label>'+label+'</label><input id="oe-'+id+'" type="'+type+'" value="'+esc(o?.[id]??"")+'"></div>';
 const select=(id,label,options)=>'<div class="field"><label>'+label+'</label><select id="oe-'+id+'">'+options.map(v=>'<option value="'+esc(v)+'"'+((id==="stage"?stageLabel(o):id==="priceBasis"?quotationBasis(o):String(o?.[id]||""))===v?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select></div>';
 return '<div class="field"><label>Opportunity name *</label><input id="oe-title" value="'+esc(o?.title||o?.name||"")+'"></div>'
 +select("kind","Opportunity type",["New truck sale","Used truck sale","Contract hire","Casual hire","Training","Service / maintenance","Other"])
 +select("stage","Sales stage",SALES_STAGES)+selectField("oe-","siteId","Location / depot",siteOptions(o.companyId),o.siteId)
 +field("model","Machine / product")+field("quantity","Quantity","number")+field("value","Estimated total opportunity value (£)","number")+field("quotedValue","Quoted amount / rate (£)","number")+select("priceBasis","Quoted amount basis",["","One-off","Per day","Per week","Per month"])+field("grossProfit","Expected gross profit (£)","number")+field("probability","Probability (%)","number")+field("expectedCloseDate","Expected close date","date")+field("competitor","Competitor")+field("revisitDate","Review again if lost (optional)","date")+field("blocker","Blocker / risk")+field("nextAction","Next action")+field("term","Hire / service term")+field("quotedAt","Actual quotation date (if issued)","date")+field("quoteValidity","Quote validity (days)","number")+field("deliveryTime","Delivery / availability")
 +'<div class="field"><label>Customer-facing terms</label><textarea id="oe-customerTerms">'+esc(o?.customerTerms||"")+'</textarea></div><div class="field"><label>Notes</label><textarea id="oe-notes">'+esc(o?.notes||"")+'</textarea></div>'+commercialFields("oe-",o)+calcFields()+selectField("oe-","decisionReason","Win / loss reason (confirmed)",[["","Not recorded"],...decisionReasons.map(s=>[s,s])],o.decisionReason);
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
 return {error:"",apply:()=>{const activityId=id();state.activities.unshift({id:activityId,companyId:o.companyId,companyName:name(co),opportunityId:o.id,siteId:next.siteId||"",type:"sale-decision",title:"Opportunity "+next.stage.toLowerCase(),description:next.title+" · "+next.stage,createdAt:now,source:"FSI opportunity",completedTaskIds:ids});
 for(const task of tasks){task.status="completed";task.completedAt=now;task.updatedAt=now;task.outcomeActivityId=activityId;task.opportunityId=o.id;}
 if(convert)Object.assign(co,{recordType:"customer",type:"customer",status:"customer",updatedAt:now});
 if(nextTitle&&!state.tasks.some(t=>t.companyId===o.companyId&&t.opportunityId===o.id&&!doneTask(t)&&String(t.title).trim().toLowerCase()===nextTitle.toLowerCase()&&t.dueDate===due))state.tasks.unshift({id:id(),companyId:o.companyId,companyName:name(co),opportunityId:o.id,siteId:next.siteId||"",sourceActivityId:activityId,title:nextTitle,dueDate:due,status:"open",type:"follow-up",createdAt:now,updatedAt:now});
 }};
}
function requirementSpecFields(o){const s=o.requirementSpec||{};return '<details class="sell-more"><summary>Confirmed machine requirements · stock screening</summary><p class="muted">Leave unknown values blank. Screening is not a safety or technical approval.</p>'+[["capacityKg","Minimum capacity (kg)","number"],["liftMm","Minimum lift (mm)","number"],["power","Required power (electric / diesel / LPG / lithium)","text"],["application","Application (indoor / outdoor / mixed)","text"],["attachments","Required attachments (comma separated)","text"],["maxWidthMm","Maximum machine width (mm)","number"]].map(([k,l,t])=>'<div class="field"><label for="spec-'+k+'">'+esc(l)+'</label><input id="spec-'+k+'" type="'+t+'" '+(t==="number"?'min="1" step="any"':"")+' value="'+esc(s[k]??"")+'"></div>').join("")+'</details>';}
function editOpportunity(oppId,requestedStage=""){const o=state.opportunities.find(x=>x.id===oppId);if(!o)return;modal("Edit opportunity",name(company(o.companyId))+" · Update its sales position.",(o.surveyNotes?'<details open class="sell-more"><summary>Saved survey findings for this deal</summary><p class="integrated-survey-notes">'+esc(o.surveyNotes)+'</p></details>':"")+opportunityEditorFields(o)+requirementSpecFields(o)+decisionFields(o),'<button class="btn" data-close>Cancel</button><button class="btn" data-opp-quote="'+esc(o.id)+'">Draft saved quotation</button><button class="primary" data-opp-save="'+esc(o.id)+'">Save changes</button>');const stage=$("#oe-stage"),sync=()=>{const transition=["Won","Lost"].includes(stage.value)&&o.stage!==stage.value;$("#decision-handover").hidden=!transition;if(transition){$(".perf-evidence-fields details")?.setAttribute("open","");$("#oe-closedAt").closest("details").open=true;}};if(SALES_STAGES.includes(requestedStage))stage.value=requestedStage;stage.addEventListener("change",sync);sync();}
async function saveOpportunity(oppId){
 const o=state.opportunities.find(x=>x.id===oppId);if(!o)return;
 const v=id=>$("#oe-"+id)?.value?.trim()||"",next={title:v("title"),name:v("title"),kind:v("kind"),stage:v("stage"),model:v("model"),quantity:Number(v("quantity"))||0,value:Number(v("value"))||0,quotedValue:Number(v("quotedValue"))||0,grossProfit:Number(v("grossProfit"))||0,probability:Number(v("probability"))||0,expectedCloseDate:v("expectedCloseDate"),competitor:v("competitor"),revisitDate:v("revisitDate"),blocker:v("blocker"),nextAction:v("nextAction"),term:v("term"),quotedAt:v("quotedAt"),quoteValidity:Number(v("quoteValidity"))||0,deliveryTime:v("deliveryTime"),customerTerms:v("customerTerms"),priceBasis:v("priceBasis"),notes:v("notes"),decisionReason:v("decisionReason"),updatedAt:new Date().toISOString()};
 next.requirementSpec={...(o.requirementSpec||{})};for(const k of ["capacityKg","liftMm","power","application","attachments","maxWidthMm"]){const el=$("#spec-"+k);if(!el)continue;const val=el.value.trim();if(["capacityKg","liftMm","maxWidthMm"].includes(k)&&val&&(!Number.isFinite(Number(val))||Number(val)<=0))return toast("Machine specifications must be positive.");next.requirementSpec[k]=val?(el.type==="number"?Number(val):val):null;}
 if(!next.title)return toast("An opportunity needs a name.");if(next.revisitDate&&!validDate(next.revisitDate))return toast("Choose a valid lost-business review date.");const error=opportunityError(Object.fromEntries(["value","quotedValue","grossProfit","quantity","probability","quoteValidity"].map(k=>[k,v(k)])));if(error)return toast(error);
 next.siteId=v("siteId");if(next.siteId&&!siteFor(state.sites,o.companyId,next.siteId))return toast("Choose a site for this company.");const evidence=commercialData("oe-",o),ce=commercialError(evidence,next.stage);if(ce)return toast(ce);const handover=decisionHandover(o,next,next.updatedAt);if(handover.error)return toast(handover.error);const before=JSON.parse(JSON.stringify(o));if(o.stage!==next.stage)next.stageChangedAt=next.updatedAt;Object.assign(o,next,evidence);handover.apply();o.status=["Won","Lost","Deferred"].includes(o.stage)?o.stage.toLowerCase():"open";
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
document.addEventListener("click",async e=>{const t=e.target.closest("button");if(!t)return;if(t.id==="new-button"){newMenu();return;}if(t.hasAttribute("data-close")){close();return;}if(t.hasAttribute("data-integrated-lane")){activeLane=t.dataset.integratedLane;selected="";focusFromRadar=false;view="radar360";render();return;}
if(t.dataset.integratedRecord){openIntegratedRecord(t.dataset.integratedRecord);return;}
if(t.dataset.accountPane&&selected){accountViews.set(selected,t.dataset.accountPane);render();$$( "[data-account-pane]").find(b=>b.dataset.accountPane===t.dataset.accountPane)?.focus();return;}
if(t.hasAttribute("data-360-log")){interactionModal("","call",true);return;}
if(t.hasAttribute("data-360-ai")){prepareIntegratedAI(t);return;}
if(t.hasAttribute("data-coverage-site")){selectCoverage(selected,t.dataset.coverageSite);return;}if(t.dataset.coverageFocus){selectCoverage(selected,t.dataset.coverageFocusSite,t.dataset.coverageFocus);return;}if(t.dataset.coverageArm){selectCoverage(t.dataset.coverageCompany,coverageSelection(selected).site,t.dataset.coverageArm);return;}if(t.dataset.coverageEdit){openCoverageArm(t.dataset.coverageCompany,t.dataset.coverageEdit);return;}if(t.dataset.coverageNote){openCoverageNote(t.dataset.coverageNote);return;}if(t.hasAttribute("data-coverage-call")){await interactionModal("","call",true,t.dataset.coverageCall);return;}if(t.dataset.coverageSave){await saveCoverageArm(t.dataset.coverageCompany,t.dataset.coverageSave,t.dataset.coverageEditSite);return;}if(t.hasAttribute("data-radar-open")){openRadarVisual();return;}if(t.hasAttribute("data-radar-queue")){close();go("call");return;}if(t.dataset.radarCompany){const cid=t.dataset.radarCompany;if(company(cid)){close();openSellingCall(cid,"");}return;}if(t.dataset.view){focusFromRadar=false;if(t.dataset.view==="radar360")activeLane="";go(t.dataset.view);return;}if(t.dataset.sellingDeal){editOpportunity(t.dataset.sellingDeal);return;}if(t.hasAttribute("data-quality-open")){qualityPage=0;qualityModal();return;}if(t.dataset.qualityPage){qualityPage+=Number(t.dataset.qualityPage);qualityModal();return;}if(t.hasAttribute("data-business-open")){businessModal();return;}if(t.dataset.businessExample){$("#business-question").value=t.dataset.businessExample;await askBusiness();return;}if(t.dataset.businessPage){businessPage=Math.max(0,businessPage+Number(t.dataset.businessPage));renderBusinessAnswer();return;}if(t.dataset.businessEvidence){businessEvidence(t.dataset.businessEvidence);return;}if(t.hasAttribute("data-business-back")){businessModal(true);return;}if(t.hasAttribute("data-stock-open")){stockModal();return;}if(t.hasAttribute("data-stock-screen")){showStockResults();return;}if(t.hasAttribute("data-stock-save")){await saveStockFocus(false);return;}if(t.hasAttribute("data-stock-clear")){await saveStockFocus(true);return;}if(t.hasAttribute("data-capture-account")){captureAccountPicker();return;}if(t.hasAttribute("data-capture-account-start")){const cid=$("#capture-account-choice")?.value;if(!company(cid))return toast("Choose a company.");selected=cid;interactionModal("","call");sellingReturn="work";return;}if(t.dataset.memoryGlobal){$("#global-search-results").hidden=true;memoryModal();memoryQuery=t.dataset.memoryGlobal;$("#memory-query").value=memoryQuery;renderMemoryResults();return;}if(t.hasAttribute("data-memory-open")){memoryModal(t.dataset.memoryCompany||"",t.dataset.memorySite||"");return;}if(t.dataset.memoryPage){memoryOffset=Math.max(0,memoryOffset+Number(t.dataset.memoryPage));renderMemoryResults();return;}if(t.dataset.memoryRecord){$("#global-search-results").hidden=true;if(t.dataset.memoryOrigin==="global"){memoryScope={companyId:"",siteId:""};memoryQuery=$("#search").value;memoryCollection="";memoryOffset=0;}openMemoryRecord(t.dataset.memoryRecord);return;}if(t.hasAttribute("data-memory-back")){const prev={...memoryScope},q=memoryQuery,col=memoryCollection,offset=memoryOffset;memoryModal(prev.companyId,prev.siteId);memoryQuery=q;memoryCollection=col;memoryOffset=offset;$("#memory-query").value=q;$("#memory-collection").value=col;renderMemoryResults();return;}if(t.dataset.dailyFilter){dailyFilter=t.dataset.dailyFilter;dailyPage=0;render();return;}if(t.dataset.dailyPage){dailyPage=Math.max(0,dailyPage+Number(t.dataset.dailyPage));render();return;}if(t.dataset.brainSignal){openBrainEvidence(t.dataset.brainCompany,t.dataset.brainSignal);return;}if(t.dataset.sellingCall){openSellingCall(t.dataset.sellingCall,t.dataset.sellingTask||"");return;}if(t.dataset.modePage){modePage=Math.max(0,modePage+Number(t.dataset.modePage));render();return;}if(t.hasAttribute("data-quick-prospect")){openProspect(true);return;}if(t.dataset.create){const k=t.dataset.create;close();if(k==="prospect")openProspect();else simple(k,t.dataset.contextCompany||selected);return;}if(t.hasAttribute("data-log-interaction")){interactionModal();return;}if(t.dataset.aiCapture){await prepareCapture(t.dataset.aiCapture);return;}if(t.hasAttribute("data-capture-bundle")){await approveCapture(false,true);return;}if(t.hasAttribute("data-capture-approve")){await approveCapture(false);return;}if(t.hasAttribute("data-capture-reviewed")){await approveCapture(true);return;}if(t.dataset.alertPage){alertPage=Math.max(0,alertPage+Number(t.dataset.alertPage));render();return;}if(t.dataset.signalCompany){const co=company(t.dataset.signalCompany);if(co){close();selected=co.id;view=type(co)==="customer"?"farming":"crm";render();}return;}if(t.dataset.editEquipment){editEquipmentRecord(t.dataset.editEquipment);return;}if(t.dataset.saveEquipment){await saveEquipmentRecord(t.dataset.saveEquipment);return;}if(t.dataset.perfDrill){openPerformanceDrill(t.dataset.perfDrill);return;}if(t.dataset.perfEvidence){evidenceRoleModal(t.dataset.perfKey,t.dataset.perfEvidence);return;}if(t.dataset.perfSave){await saveEvidence(t.dataset.perfKey,t.dataset.perfSave);return;}if(t.dataset.matrixPage){matrixPage=Math.max(0,matrixPage+Number(t.dataset.matrixPage));render();return;}if(t.dataset.matrixCompany){openMatrixCell(t.dataset.matrixCompany,t.dataset.matrixCat);return;}if(t.hasAttribute("data-market-open")||t.hasAttribute("data-market-back")){await openMarket();return;}if(t.hasAttribute("data-market-refresh")){await refreshMarket();return;}if(t.dataset.marketPick!==undefined){chooseMarket(t.dataset.marketPick);return;}if(t.hasAttribute("data-market-capture")){await captureMarket();return;}if(t.hasAttribute("data-research")){openHunter();return;}if(t.hasAttribute("data-research-manual")){researchModal();return;}if(t.hasAttribute("data-industrial-open")){openIndustrial();return;}if(t.hasAttribute("data-industrial-scan")){await runIndustrial();return;}if(t.hasAttribute("data-hunter-scan")){await runHunter();return;}if(t.hasAttribute("data-hunter-pick")){pickHunter(Number(t.dataset.hunterPick));return;}if(t.hasAttribute("data-hunter-back")){openHunter();return;}if(t.dataset.leadIntake){openLeadIntake(t.dataset.leadIntake);return;}if(t.hasAttribute("data-lead-save")){await saveLeadIntake();return;}if(t.hasAttribute("data-territory-open")){await openTerritory();return;}if(t.hasAttribute("data-territory-prepare")){runTerritory();return;}if(t.hasAttribute("data-atlas-open")){openAtlas();return;}if(t.hasAttribute("data-fusion-more")){fusionLimit=Math.min(50,fusionLimit+5);const el=$("#atlas-fusion");if(el)el.innerHTML=fusionHTML();return;}if(t.dataset.fusionReopen){const site=state.settings?.atlasSiteSaved?.[t.dataset.fusionReopen];if(!site)return;atlasSearchText=site.name;atlasFilter={...atlasOneQuery(site.name),fusionSiteId:site.id};fusionLimit=5;render();return;}if(t.dataset.fusionSave){await saveFusionSite(t.dataset.fusionSave);return;}if(t.hasAttribute("data-atlas-retry")){if(!atlasStorageBusy){atlasStorageLoaded=false;render();}return;}if(t.hasAttribute("data-atlas-clear")){fusionLimit=5;atlasSearchText="";atlasFilter=atlasOneQuery("");render();return;}if(t.hasAttribute("data-atlas-search")){atlasSearchText="";atlasFilter={districtPrefix:$("#atlas-district").value,sector:$("#atlas-sector").value,query:$("#atlas-query").value,page:0};openAtlas();return;}if(t.dataset.atlasPage){atlasFilter.page+=Number(t.dataset.atlasPage);openAtlas();return;}if(t.hasAttribute("data-atlas-reset")){await removeAtlas();return;}if(t.hasAttribute("data-atlas-pick")){pickAtlas(Number(t.dataset.atlasPick));return;}if(t.hasAttribute("data-atlas-check-save")){await saveQuickAtlasCheck();return;}if(t.hasAttribute("data-atlas-check")){showAtlasCheck(atlasResults?.rows?.[Number(t.dataset.atlasCheck)]);return;}if(t.dataset.atlasSavedCheck){const c=atlasCheck(state,t.dataset.atlasSavedCheck);if(c)showAtlasCheck(atlasCatalogue?.records.find(r=>r.companyNumber===c.companyNumber)||c);return;}if(t.hasAttribute("data-atlas-save")){await saveAtlas();return;}if(t.hasAttribute("data-hunter-save")){await saveHunter();return;}if(t.hasAttribute("data-research-prospect")){close();openProspect(true);return;}if(t.dataset.marketSignal){signalModal(t.dataset.marketSignal);return;}if(t.hasAttribute("data-market-save")){await saveMarketSignal();return;}if(t.dataset.callBrief){callBrief(t.dataset.callBrief);return;}if(t.dataset.briefOutcome){const co=company(t.dataset.briefOutcome);if(co){close();selected=co.id;view=type(co)==="customer"?"farming":"crm";render();interactionModal("","call");}return;}if(t.hasAttribute("data-calc")||t.hasAttribute("data-calc-apply")){runCalc(t.hasAttribute("data-calc-apply"));return;}if(t.dataset.workPage){workPage=Math.max(0,workPage+Number(t.dataset.workPage));render();return;}if(t.dataset.taskOutcome){openTaskOutcome(t.dataset.taskOutcome);return;}if(t.dataset.taskReschedule){rescheduleModal(t.dataset.taskReschedule);return;}if(t.dataset.rescheduleSave){await rescheduleTask(t.dataset.rescheduleSave);return;}if(t.hasAttribute("data-discard-outcome")){if(confirm("Discard this unsaved outcome?")){writeActionDraft(interactionCompany,null);close();}return;}if(t.hasAttribute("data-save-and-capture")){const activityId=await saveInteraction();if(activityId)await prepareCapture(activityId);return;}if(t.hasAttribute("data-save-interaction")){await saveInteraction();return;}if(t.hasAttribute("data-step-back")){capture();close();newMenu();return;}if(t.hasAttribute("data-step-next")){capture();await createProspect();return;}if(t.dataset.simpleSave){await saveSimple(t.dataset.simpleSave);return;}if(t.dataset.viewCreated){const x=t.dataset.viewCreated;close();go("crm");tab="prospects";selected=x;render();return;}if(t.id==="quick-prospect"){openProspect();return;}if(t.dataset.editCompany){editCompany(t.dataset.editCompany);return;}if(t.dataset.convertCompany){await convertCompany(t.dataset.convertCompany);return;}if(t.dataset.oppEdit){editOpportunity(t.dataset.oppEdit);return;}if(t.dataset.oppQuote){printDraftQuotation(t.dataset.oppQuote);return;}if(t.dataset.oppSave){await saveOpportunity(t.dataset.oppSave);return;}if(t.dataset.primaryContact){await makePrimaryContact(t.dataset.primaryContact);return;}if(t.dataset.searchCompany){const cid=t.dataset.searchCompany,co=company(cid);view=t.dataset.searchView||"crm";tab=co&&type(co)==="customer"?"customers":"prospects";selected=cid;$("#global-search-results").hidden=true;render();return;}if(t.dataset.saveCompany){await saveCompanyEdit(t.dataset.saveCompany);return;}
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
captureMarket=guardedMutation(captureMarket);
saveHunter=guardedMutation(saveHunter);
saveLeadIntake=guardedMutation(saveLeadIntake);
saveAtlas=guardedMutation(saveAtlas);
saveQuickAtlasCheck=guardedMutation(saveQuickAtlasCheck);
saveMarketSignal=guardedMutation(saveMarketSignal);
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
if(roadCompanyId && state.companies.some(c=>c.id===roadCompanyId)){view=type(company(roadCompanyId))==="customer"?"farming":"crm";selected=roadCompanyId;const site=siteFor(state.sites,selected,new URLSearchParams(location.search).get("site"));if(site)coverageSelections.set(selected,{site:site.id,arm:""});render();}
const deepLink=new URLSearchParams(location.search);
if(storageLoaded&&deepLink.get("tool")==="stock")stockModal();
else if(storageLoaded&&deepLink.get("tool")==="memory")memoryModal();
else if(storageLoaded&&deepLink.get("tool")==="capture")captureAccountPicker();
else if(storageLoaded&&deepLink.get("tool")==="market")openMarket();
else if(storageLoaded&&deepLink.get("quick")==="field-lead")openLeadIntake("field");
else if(storageLoaded&&deepLink.get("quick")==="website-lead")openLeadIntake("website");
else if(storageLoaded&&deepLink.get("quick")==="prospect"){openProspect(true);}
else if(storageLoaded&&deepLink.get("activityId")&&deepLink.get("capture")==="review"){const activity=state.activities.find(a=>a.id===deepLink.get("activityId")&&a.companyId===roadCompanyId);if(activity)prepareCapture(activity.id);}
else if(storageLoaded&&deepLink.get("task"))openTaskOutcome(deepLink.get("task"));
else if(storageLoaded&&roadCompanyId&&company(roadCompanyId)&&deepLink.get("capture")==="call")interactionModal("","call");