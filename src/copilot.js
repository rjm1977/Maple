const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
let state=null,companyId="",last=null,version=null;
let aiBusy=false,crmBusy=false,rateLimitedUntil=0,cooldownReason="Free AI limit reached.";
const aiCache=new Map();
const aiWorkRuns=[];
let aiWorkSequence=0;
function mountAiWorkLog(){
 const status=$("#status");
 if(!status||$("#ai-work-log"))return;
 const panel=document.createElement("section");
 panel.id="ai-work-log";
 panel.className="ai-work-log";
 panel.innerHTML='<div class="ai-work-head"><div><strong>AI work log</strong><small>Requests you have started in this Copilot session</small></div><span id="ai-work-summary">No requests yet</span></div><ol id="ai-work-items" aria-live="polite"><li class="ai-work-empty">Choose an AI action to see its progress here.</li></ol><p class="ai-work-footnote">AI prepares analysis and drafts only. You remain in control of CRM changes and email sending. This log resets when you leave or refresh this page.</p>';
 status.insertAdjacentElement("afterend",panel);
}
function renderAiWorkLog(){
 const list=$("#ai-work-items"),summary=$("#ai-work-summary");
 if(!list||!summary)return;
 const running=aiWorkRuns.filter(x=>x.state==="running").length;
 const ready=aiWorkRuns.filter(x=>x.state==="ready").length;
 const failed=aiWorkRuns.filter(x=>x.state==="failed").length;
 summary.textContent=ready+" prepared · "+running+" running · "+failed+" failed";
 list.replaceChildren();
 if(!aiWorkRuns.length){const li=document.createElement("li");li.className="ai-work-empty";li.textContent="Choose an AI action to see its progress here.";list.append(li);return;}
 aiWorkRuns.slice(-6).reverse().forEach(run=>{
  const li=document.createElement("li");li.className="ai-work-item "+run.state;
  const main=document.createElement("div");main.className="ai-work-main";
  const title=document.createElement("strong");title.textContent=run.label;
  const detail=document.createElement("span");detail.textContent=(run.company||"Selected company")+" · "+run.detail;
  const meta=document.createElement("small");const elapsed=run.finishedAt||Date.now();meta.textContent=(run.state==="running"?"In progress · ":"")+((elapsed-run.startedAt)/1000).toFixed(1)+"s";
  const badge=document.createElement("span");badge.className="ai-work-state";badge.textContent=run.state==="running"?"Working":run.state==="ready"?"Ready for review":"Needs attention";
  main.append(title,detail,meta);li.append(main,badge);list.append(li);
 });
}
function startAiWork(label){
 const run={id:++aiWorkSequence,label,company:company()?.name||company()?.companyName||"Selected company",state:"running",startedAt:Date.now(),finishedAt:null,detail:"Preparing analysis"};
 aiWorkRuns.push(run);renderAiWorkLog();return run;
}
function updateAiWork(run,detail){run.detail=detail;renderAiWorkLog();}
function finishAiWork(run,state,detail){run.state=state;run.detail=detail;run.finishedAt=Date.now();renderAiWorkLog();}
mountAiWorkLog();

const linked=(o)=>o&&(o.companyId===companyId||o.customerId===companyId||o.company===companyId||o.accountId===companyId);
async function api(url,body){const r=await fetch(url,{method:body?"POST":"GET",cache:"no-store",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.error||"Request failed "+r.status);e.status=r.status;e.retryAfter=r.headers.get("Retry-After");throw e;}return j;}
function company(){return(state?.companies||[]).find(c=>(c.id||c.companyId)===companyId);}
async function load(){const r=await api("/api/state");if(!r.state||!Array.isArray(r.state.companies)||typeof r.exists!=="boolean"||(r.exists&&!r.version))throw Error("Invalid CRM response");state=r.state;version=r.version||null;const s=$("#company"),old=companyId;s.replaceChildren(new Option("Select a company",""));(state.companies||[]).forEach(c=>s.add(new Option((c.name||c.companyName)+(String(c.name||"").includes("[TEST ONLY]")?" · TEST":""),c.id||c.companyId)));if(old)s.value=old;companyId=s.value;update();}
function update(){const c=company();updateCallPanel(c);$("#companyinfo").textContent=c?(c.status||c.stage||"Prospect")+" · "+["contacts","sites","opportunities","equipment","tasks","activities"].reduce((n,k)=>n+(state[k]||[]).filter(linked).length,0)+" linked records":"Select a CRM company.";$$("[data-ai]").forEach(b=>b.disabled=!c||aiBusy||crmBusy);$("#company").disabled=aiBusy||crmBusy;$("#create").disabled=aiBusy||crmBusy;$("#save-call").disabled=aiBusy||crmBusy||!c;const isTest=!!c&&String(c.name||"").includes("[TEST ONLY]");$$("[data-demo]").forEach(b=>b.disabled=!isTest||aiBusy||crmBusy);const steps=[!!c,isTest&&["contacted","survey","proposal","customer"].includes(c.stage),(state?.sites||[]).some(linked),(state?.opportunities||[]).some(linked),c&&(c.status==="customer"||c.stage==="customer"),(state?.tasks||[]).some(t=>linked(t)&&String(t.title||"").includes("30-day"))];$$("[data-stage]").forEach((e,i)=>e.classList.toggle("done",!!steps[i]));}

function dateAfterBusinessDays(days){const d=new Date();let n=0;while(n<days){d.setDate(d.getDate()+1);if(d.getDay()!==0&&d.getDay()!==6)n++;}const local=new Date(d.getTime()-d.getTimezoneOffset()*60000);return local.toISOString().slice(0,10);}
function updateCallPanel(c){const contacts=(state?.contacts||[]).filter(x=>x.companyId===companyId),contact=contacts.find(x=>x.isPrimary)||contacts[0],link=$("#call-link"),detail=$("#call-contact"),button=$("#log-call-toggle");if(!c){detail.textContent="Choose a company to see its main contact and telephone number.";link.href="#";link.textContent="Telephone number needed";link.setAttribute("aria-disabled","true");button.disabled=true;return;}button.disabled=false;const phone=String(contact?.phone||"").trim(),contactName=contact?.name||"main contact";detail.textContent=contact?(contact.name||"Main contact")+(contact.jobTitle?" · "+contact.jobTitle:"")+(phone?" · "+phone:" · No telephone number recorded")+(contact.email?" · "+contact.email:""):"No contact is linked to this company yet. Add a name and telephone number in Edit company details.";if(phone){link.href="tel:"+phone.replace(/[^+0-9]/g,"");link.textContent="Call "+contactName+" · "+phone;link.setAttribute("aria-disabled","false");}else{link.href="#";link.textContent="Add a telephone number";link.setAttribute("aria-disabled","true");}}
$("#log-call-toggle").addEventListener("click",()=>{const f=$("#call-form");f.hidden=!f.hidden;if(!f.hidden&&!$("#call-follow-date").value)$("#call-follow-date").value=dateAfterBusinessDays(3);});
$("#save-call").addEventListener("click",async()=>{const c=company();if(!c||aiBusy||crmBusy)return;const button=$("#save-call"),status=$("#call-save-status"),notes=$("#call-notes").value.trim(),outcome=$("#call-outcome").value,follow=$("#call-follow-toggle").checked,due=$("#call-follow-date").value;if(follow&&!due){status.textContent="Choose a follow-up date or untick the reminder.";return;}crmBusy=true;update();button.disabled=true;status.textContent="Saving call to CRM…";const now=new Date().toISOString(),activity={id:globalThis.crypto?.randomUUID?.()||"fsi-call-"+Date.now(),companyId,companyName:c.name||c.companyName||"",type:"call",channel:"phone",outcome,description:"Phone call · "+({connected:"Spoke to the contact","no-answer":"No answer",voicemail:"Voicemail left",callback:"Asked to call back","not-interested":"Not interested"}[outcome]||outcome)+(notes?" · "+notes:""),notes,createdAt:now},nextState=JSON.parse(JSON.stringify(state));nextState.activities=Array.isArray(nextState.activities)?nextState.activities:[];nextState.tasks=Array.isArray(nextState.tasks)?nextState.tasks:[];nextState.activities.unshift(activity);if(follow)nextState.tasks.unshift({id:globalThis.crypto?.randomUUID?.()||"fsi-task-"+Date.now(),companyId,companyName:c.name||c.companyName||"",title:(outcome==="callback"?"Call back · ":"Phone follow-up · ")+(c.name||c.companyName||"Company"),type:"call",channel:"phone",dueDate:due,status:"open",notes:notes||activity.description,createdAt:now});try{const r=await fetch("/api/state",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({state:nextState,version}),cache:"no-store"}),p=await r.json().catch(()=>({}));if(r.status===409||r.status===412)throw Error("CRM changed in another session. Reload FSI and record the call again.");if(!r.ok)throw Error(p.error||"CRM save failed ("+r.status+").");state=nextState;version=p.version||version;status.textContent=follow?"Call logged and phone reminder created.":"Call logged.";$("#call-notes").value="";$("#call-form").hidden=true;update();}catch(e){status.textContent=e.message;}finally{crmBusy=false;update();}});

$("#company").addEventListener("change",e=>{if(aiBusy||crmBusy){e.target.value=companyId;return;}companyId=e.target.value;for(const id of ["#reply","#survey","#quote"])$(id).value="";$("#call-form").hidden=true;$("#call-notes").value="";$("#call-save-status").textContent="";update();$("#result").textContent="";last=null;$("#emaildraft").hidden=true;$("#copy").hidden=true;});
$("#create").addEventListener("click",async e=>{if(aiBusy||crmBusy)return;const b=e.currentTarget;crmBusy=true;update();try{const r=await api("/api/demo-company",{action:"initialise"});await load();companyId=r.company.id;$("#company").value=companyId;update();$("#stageresult").textContent="Created synthetic company in Preview. No real customer data used.";}catch(x){$("#stageresult").textContent=x.message;}finally{crmBusy=false;update();}});
$$("[data-demo]").forEach(b=>b.addEventListener("click",async()=>{if(aiBusy||crmBusy)return;crmBusy=true;update();try{const r=await api("/api/demo-company",{action:b.dataset.demo});await load();$("#stageresult").textContent="Saved "+r.action+" stage. Linked records now: "+JSON.stringify(r.counts);}catch(e){$("#stageresult").textContent=e.message;}finally{crmBusy=false;update();}}));
// The local checklist is deliberately not AI. Never present inferred specifications as facts.
function localChecklist(action,body){
 const c=company(),label=c?.name||c?.companyName||"Selected company",contacts=(state?.contacts||[]).filter(linked),equipment=(state?.equipment||[]).filter(linked),opps=(state?.opportunities||[]).filter(linked),tasks=(state?.tasks||[]).filter(linked);
 const facts=["Company: "+label,"Recorded contacts: "+contacts.length,"Recorded fleet entries: "+equipment.length,"Recorded opportunities: "+opps.length];
 const fields={assess:["Verify company activity and buyer/contact","Confirm equipment needs and current supplier","Record a realistic next action"],email:["Confirm recipient and context","Review the draft before copying"],reply:["Read the customer's wording","Separate requests from confirmed commitments","Agree a specific follow-up date"],survey:["Confirm load weight and load centre","Measure lift height, aisle width and clearance","Check floor, duty cycle, charging and attachments"],equipment:["Compare only verified machine specifications against confirmed requirements","Ask supplier to verify capacity at height and load centre"],quote:["Check price, VAT, margin, hire term and availability","Confirm specification, delivery, service and validity"],next:["Review open tasks and customer commitments","Choose the earliest useful follow-up"],account:["Review fleet, maintenance and training records","Confirm renewal dates and gaps before contacting the customer"]};
 const result={title:"Manual checklist · "+label,summary:"AI is temporarily unavailable. This is a rule-based checklist from the CRM, not an AI analysis.",facts,questions:fields[action]||fields.next,unknowns:["Review the original notes and confirm missing information with the customer."],nextAction:"Review the checklist and confirm the next action; no CRM changes have been made."};
 if(action==="email"){const contact=contacts.find(x=>x.isPrimary)||contacts[0];result.emailSubject="Forklift and materials handling support";result.emailBody="Hi "+(contact?.name?.split(/\s+/)[0]||"there")+",\n\nI wanted to introduce South Wales Fork Trucks and see whether we could help with your forklift or materials handling requirements. If useful, I would be happy to arrange a quick call to discuss what you have in place and any upcoming requirements.\n\nMany thanks";}
 if(action==="next"||action==="account")result.requirements=tasks.filter(t=>!["done","closed","completed"].includes(String(t.status).toLowerCase())).slice(0,5).map(t=>(t.title||"Follow-up")+(t.dueDate?" · "+t.dueDate:""));
 return result;
}
function cacheResult(key,result){aiCache.set(key,{result,expires:Date.now()+10*60*1000});if(aiCache.size>30)aiCache.delete(aiCache.keys().next().value);}
$$("[data-ai]").forEach(b=>b.addEventListener("click",async()=>{
 if(aiBusy||crmBusy||!company())return;aiBusy=true;update();last=null;$("#result").replaceChildren();$("#emaildraft").hidden=true;$("#copy").hidden=true;
 const work=startAiWork(b.textContent.trim());$("#status").textContent="Checking current CRM context…";
 try{
  await load();
  if(!company())throw Error("The selected company is no longer available.");
  const body={companyId,action:b.dataset.ai,replyText:$("#reply").value.slice(0,1200),surveyNotes:$("#survey").value.slice(0,1800),quoteText:$("#quote").value.slice(0,1400)};
  const key=JSON.stringify([version,body]),cached=aiCache.get(key);
  if(cached&&cached.expires>Date.now()){last=cached.result;render(last);finishAiWork(work,"ready","Reused recent AI analysis; no additional request.");$("#status").textContent="Cached AI analysis ready. Review the facts before acting.";return;}
  const fallback=()=>{last=localChecklist(body.action,body);render(last);finishAiWork(work,"ready","Manual checklist only; no AI result.");$("#status").textContent=cooldownReason+" Manual checklist available; try AI again after the cooldown.";};
  if(Date.now()<rateLimitedUntil){fallback();return;}
  $("#status").textContent="Asking Groq free-tier model…";
  let response;
  try{response=await api("/api/assistant",body);}
  catch(e){if(e.status===429){const seconds=Number(e.retryAfter),date=Date.parse(e.retryAfter||"");rateLimitedUntil=Date.now()+Math.max(60000,Number.isFinite(seconds)&&seconds>0?seconds*1000:Number.isFinite(date)?date-Date.now():60000);cooldownReason="Free AI limit reached.";}else{rateLimitedUntil=Date.now()+30000;cooldownReason="AI provider unavailable or response incomplete.";}fallback();return;}
  if(!response.result||typeof response.result!=="object"||Array.isArray(response.result)){rateLimitedUntil=Date.now()+30000;cooldownReason="AI returned an invalid response.";fallback();return;}
  last=response.result;cacheResult(key,last);render(last);finishAiWork(work,"ready","Prepared for your review. No email was sent and no CRM record was changed.");$("#status").textContent="Analysis ready. Review facts and confirm assumptions before acting.";
 }catch(e){finishAiWork(work,"failed",e.message);$("#status").textContent=e.message+" No record was changed.";}
 finally{aiBusy=false;update();}
}));
function render(r){const box=$("#result");box.replaceChildren();$("#emaildraft").hidden=true;$("#copy").hidden=true;const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;box.append(e);return e;};add("h3",r.title||"Copilot analysis");add("p",r.summary||"");for(const [label,key] of [["Facts","facts"],["Buying signals","signals"],["Unknowns","unknowns"],["Questions","questions"],["Requirements","requirements"],["Equipment findings","equipmentFindings"],["Quotation checks","quoteChecks"],["Risks","risks"]])if(Array.isArray(r[key])&&r[key].length){add("h4",label);const ul=document.createElement("ul");r[key].forEach(x=>{const li=document.createElement("li");li.textContent=x;ul.append(li);});box.append(ul);}if(r.recommendation)add("p","Recommendation: "+r.recommendation);if(r.nextAction)add("p","Next action: "+r.nextAction);if(r.emailSubject||r.emailBody){const d=add("div","");d.className="draft";d.textContent="Subject: "+r.emailSubject+"\n\n"+r.emailBody;$("#emaildraft").hidden=false;}$("#copy").hidden=false;}
$("#emaildraft").addEventListener("click",()=>{if(!last)return;const draft={subject:last.emailSubject||"",body:last.emailBody||""},fragment=encodeURIComponent(JSON.stringify(draft));const w=window.open("/email.html?companyId="+encodeURIComponent(companyId)+"#fsi-draft="+fragment,"_blank");if(w)w.opener=null;});
$("#copy").addEventListener("click",async()=>{if(last)try{await navigator.clipboard.writeText(JSON.stringify(last,null,2));$("#status").textContent="Analysis copied.";}catch{$("#status").textContent="Clipboard access unavailable.";}}); 
(async()=>{try{const s=await api("/api/assistant");$("#provider").textContent=s.configured?"Groq free tier ready · "+s.model+" · No paid fallback":"Groq key is not configured";if(!s.demoEnabled){const j=$(".journey");if(j)j.hidden=true;$("#create").hidden=true;$("#reply").value="";$("#survey").value="";$("#quote").value="";$("label[for=reply]").textContent="Customer reply (optional)";$("label[for=survey]").textContent="Site survey notes (optional)";$("label[for=quote]").textContent="Quotation notes (optional)";}const params=new URLSearchParams(location.search);const id=params.get("companyId");await load();if(id){$("#company").value=id;companyId=id;update();}let surveyNotes=params.get("surveyNotes");if(location.hash.startsWith("#fsi-survey=")){try{surveyNotes=JSON.parse(decodeURIComponent(location.hash.slice(12))).notes||surveyNotes;}catch{}history.replaceState(null,"",location.pathname+location.search);}if(surveyNotes)$("#survey").value=surveyNotes;}catch(e){$("#provider").textContent=e.message;$("#status").textContent=e.message;}})();