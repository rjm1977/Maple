// Deterministic commercial intelligence: no external service or generated facts.
export const closedTask=t=>["done","completed","closed"].includes(String(t?.status||"").toLowerCase());
export const closedDeal=o=>["won","lost","deferred","closed","won / closed"].includes(String(o?.stage||o?.status||"").toLowerCase());
const name=c=>c?.name||c?.companyName||"Company";
const text=v=>String(v??"").trim();
export function validDate(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===v;}
const dateOnly=v=>typeof v==="string"&&validDate(v.slice(0,10))?v.slice(0,10):"";
const distance=(a,b)=>validDate(a)&&validDate(b)?Math.round((Date.parse(b)-Date.parse(a))/86400000):null;
export function commercialAlerts(state,today){
 if(!validDate(today))return [];
 const alerts=[],companies=new Map(state.companies.map(c=>[c.id,c])),open=new Map(),latest=new Map();
 for(const t of state.tasks)if(t.companyId&&!closedTask(t)){const arr=open.get(t.companyId)||[];arr.push(t);open.set(t.companyId,arr);}
 for(const a of state.activities){if(["prospect-created","system","ai-review","market-signal","sale-decision"].includes(String(a.type)))continue;const day=dateOnly(a.createdAt);if(day&&day<=today&&day>(latest.get(a.companyId)||""))latest.set(a.companyId,day);}
 const push=(companyId,key,title,reason,priority,date="")=>{if(!companies.has(companyId))return;const tasks=open.get(companyId)||[];alerts.push({id:key,companyId,companyName:name(companies.get(companyId)),title,reason,priority,date,existingActions:tasks.length});};
 for(const o of state.opportunities){if(closedDeal(o))continue;const stage=String(o.stage||"").toLowerCase();
  if(stage==="quoted"||stage==="negotiation"){const q=dateOnly(o.quotedAt),age=distance(q,today);if(age!==null&&age>=14)push(o.companyId,"quote:"+o.id,"Review outstanding quotation",text(o.title||o.name)+" · "+age+" days since recorded quote date.",age>=30?1:2,q);else if(!q)push(o.companyId,"quote-date:"+o.id,"Confirm quotation date",text(o.title||o.name)+" · No quotation date recorded; age unknown.",4);}
  if(!((open.get(o.companyId)||[]).length)&&!text(o.nextAction))push(o.companyId,"deal:"+o.id,"Opportunity without next action",text(o.title||o.name)+" · No open company task or opportunity next action recorded.",2);
 }
 for(const e of state.equipment){const model=[e.make||e.brand,e.model||e.name].filter(Boolean).join(" ")||"Equipment";
  for(const [key,label,threshold] of [["contractEndDate","Hire contract renewal",90],["serviceDueDate","Service due",30],["trainingReviewDate","Operator training review",30]]){
   const due=dateOnly(e[key]),days=distance(today,due);if(days!==null&&days<=threshold)push(e.companyId,key+":"+e.id,label,model+" · recorded date "+due+(days<0?" (overdue)":days===0?" (today)":" ("+days+" days away)"),days<=0?0:days<=30?1:2,due);
  }
 }
 for(const c of state.companies){const customer=String(c.recordType||c.type||c.status||"").toLowerCase().includes("customer");if(!customer)continue;const last=latest.get(c.id),age=distance(last,today);if(!last)push(c.id,"history:"+c.id,"Review customer history","No dated customer interaction recorded.",4);else if(age>=90)push(c.id,"dormant:"+c.id,"Reconnect with customer",age+" days since last recorded interaction.",3,last);}
 return alerts.sort((a,b)=>a.priority-b.priority||a.date.localeCompare(b.date)||a.companyName.localeCompare(b.companyName)||a.id.localeCompare(b.id));
}
export function noteSource(activity){return [activity?.title,activity?.description||activity?.notes||activity?.body].filter(Boolean).join("\n").slice(0,2400);}
const normalize=v=>text(v).toLowerCase().replace(/\s+/g," ");
export function safeProposals(raw,activity){
 const source=noteSource(activity),out=[],seen=new Set();
 if(!Array.isArray(raw))return out;
 for(const p of raw){if(!p||!["opportunity","equipment","task"].includes(p.kind)||seen.has(p.kind))continue;
  const title=text(p.title).slice(0,180),evidence=text(p.evidence).slice(0,400);
  if(!title||!evidence||!normalize(source).includes(normalize(evidence)))continue;
  const due=validDate(p.dueDate)&&source.includes(p.dueDate)?p.dueDate:"";
  out.push({kind:p.kind,title,evidence,dueDate:due});seen.add(p.kind);
 }
 return out;
}
export function proposalId(activityId,kind){return String(activityId)+"-ai-"+kind;}
export function proposalExists(state,activityId,kind){const key={opportunity:"opportunities",equipment:"equipment",task:"tasks"}[kind];return Boolean(key&&state[key].some(x=>x.id===proposalId(activityId,kind)||x.sourceActivityId===activityId&&(kind==="task"||x.aiCaptureKind===kind)));}
export function duplicateProposal(state,companyId,kind,title){
 const key={opportunity:"opportunities",equipment:"equipment",task:"tasks"}[kind];if(!key)return false;
 return state[key].some(r=>r.companyId===companyId&&(kind==="equipment"||kind==="task"&&!closedTask(r)||kind==="opportunity"&&!closedDeal(r))&&normalize(kind==="equipment"?[r.make||r.brand,r.model||r.name].filter(Boolean).join(" "):r.title||r.name)===normalize(title));
}

 // Shared integrity rules for task and deal scope.
 export const validSite=(state,cid,sid)=>!sid||state.sites.some(s=>s.id===sid&&s.companyId===cid);
 export const compatibleScope=(state,cid,a,b)=>validSite(state,cid,a)&&validSite(state,cid,b)&&(!a||!b||a===b);
 export function knownEstimate(o){
  if(!o||closedDeal(o)||o.estimateKnown===false||!["number","string"].includes(typeof o.value)||String(o.value).trim()===""||!Number.isFinite(Number(o.value)))return null;
  const n=Number(o.value);return n>0||n===0&&o.estimateKnown===true?n:null;
 }
