// Deterministic commercial intelligence: no external service or generated facts.
const canonical=v=>typeof v==="string"?v.trim().toLowerCase().replace(/\s+/g," "):"";
const terminalTask=new Set(["done","completed","closed","cancelled","canceled"]);
export const closedTask=t=>terminalTask.has(canonical(t?.status));
export const cancelledTask=t=>["cancelled","canceled"].includes(canonical(t?.status));
export const completedTask=t=>["done","completed","closed"].includes(canonical(t?.status));
const terminalDeal=new Set(["won","lost","deferred","closed","cancelled"]);
const dealToken=v=>({ "won / closed":"won",canceled:"cancelled"}[canonical(v)]||canonical(v));
export function dealLifecycle(o){
 const stage=dealToken(o?.stage),status=dealToken(o?.status),a=terminalDeal.has(stage),b=terminalDeal.has(status);
 const conflict=Boolean(stage&&status&&((a!==b)||(a&&b&&stage!==status)));
 return {closed:a||b,conflict,decision:conflict?"":a?stage:b?status:"",stage:stage||status};
}
export const closedDeal=o=>dealLifecycle(o).closed;
export const wonDeal=o=>dealLifecycle(o).decision==="won";
export const lostDeal=o=>dealLifecycle(o).decision==="lost";
export const activeEquipment=e=>!["disposed","sold","retired","scrapped","decommissioned","out of service","out-of-service","inactive","withdrawn"].includes(canonical(e?.status));
export function decimalNumber(v){
 if(typeof v==="string"){v=v.trim();if(!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(v))return null;v=Number(v);}
 return typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER?v:null;
}
// GBP amounts are bounded to keep integer-penny sums exact at the intended 1,000-record scale.
export function moneyAmount(v,{allowNegative=false}={}){
 const n=decimalNumber(v);
 if(n===null||(!allowNegative&&n<0)||Math.abs(n)>1e10)return null;
 const p=Math.round(n*100);
 return Math.abs(n-p/100)<=Math.max(1e-10,Math.abs(n)*Number.EPSILON*2)?p/100:null;
}
export function recordedEstimate(o){
 if(!o||o.estimateKnown===false)return null;
 const n=moneyAmount(o.value);return n!==null&&(n>0||o.estimateKnown===true)?n:null;
}
export function financialMeaning(o){
 return {estimatedTotal:recordedEstimate(o),quotedAmount:moneyAmount(o?.quotedValue),quotationBasis:canonical(o?.priceBasis),bookedTotal:wonDeal(o)?moneyAmount(o?.bookedValue):null,expectedGp:moneyAmount(o?.grossProfit,{allowNegative:true}),realisedGp:wonDeal(o)?moneyAmount(o?.realisedGp,{allowNegative:true}):null};
}
// Sum only like-for-like monetary fields; values are pounds, summed in integer pennies.
export function sumMoney(rows,read){
 let pennies=0,known=0,unknown=0;
 for(const r of rows){const n=read(r);if(n===null||n===undefined||!Number.isFinite(n)){unknown++;continue;}pennies+=Math.round(n*100);known++;}
 return {value:known?pennies/100:null,known,unknown};
}
export const quotationBasis=o=>({"one-off":"One-off","per day":"Per day","daily":"Per day","per week":"Per week","weekly":"Per week","per month":"Per month","monthly":"Per month"})[canonical(o?.priceBasis)]||"";
export const quotedAmount=o=>{const n=moneyAmount(o?.quotedValue);return n!==null&&(n>0||o?.quoteKnown===true)?n:null;};
export const salesEstimate=o=>["new truck sale","used truck sale"].includes(canonical(o?.kind))&&quotationBasis(o)==="One-off"?knownEstimate(o):null;
export function portfolioFinance(rows){
 const groups=new Map(),unclassified=[];
 for(const o of rows){const rate=quotedAmount(o),basis=quotationBasis(o);if(!basis){if(rate!==null)unclassified.push({id:o.id,amount:rate});continue;}if(!groups.has(basis))groups.set(basis,[]);groups.get(basis).push(o);}
 return {estimatedTotal:sumMoney(rows,knownEstimate),truckSales:sumMoney(rows.filter(o=>["new truck sale","used truck sale"].includes(canonical(o.kind))),salesEstimate),quoteGroups:[...groups].map(([basis,items])=>({basis,...sumMoney(items,quotedAmount)})),unclassifiedQuotes:unclassified};
}
const name=c=>c?.name||c?.companyName||"Company";
const text=v=>String(v??"").trim();
export function validDate(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===v;}
export const historyDate=v=>validDate(v)?v:typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(v)&&validDate(v.slice(0,10))&&Number.isFinite(Date.parse(v))?v.slice(0,10):"";
const dateOnly=historyDate;
const distance=(a,b)=>validDate(a)&&validDate(b)?Math.round((Date.parse(b)-Date.parse(a))/86400000):null;
export function commercialAlerts(state,today){
 if(!validDate(today))return [];
 const alerts=[],companies=new Map(state.companies.map(c=>[c.id,c])),open=new Map(),latest=new Map();
 for(const t of state.tasks)if(t.companyId&&!closedTask(t)){const arr=open.get(t.companyId)||[];arr.push(t);open.set(t.companyId,arr);}
 for(const a of state.activities){if(!validRecordScope(state,a)||!isCustomerInteraction(a))continue;const day=historyDate(a.createdAt);if(day&&day<=today&&day>(latest.get(a.companyId)||""))latest.set(a.companyId,day);}
 const push=(companyId,key,title,reason,priority,date="")=>{if(!companies.has(companyId))return;const tasks=open.get(companyId)||[];alerts.push({id:key,companyId,companyName:name(companies.get(companyId)),title,reason,priority,date,existingActions:tasks.length});};
 for(const o of state.opportunities){if(closedDeal(o)||!validRecordScope(state,o))continue;const stage=String(o.stage||"").toLowerCase();
  if(stage==="quoted"||stage==="negotiation"){const q=validDate(o.quotedAt)?o.quotedAt:"",age=distance(q,today);if(age!==null&&age>=14)push(o.companyId,"quote:"+o.id,"Review outstanding quotation",text(o.title||o.name)+" · "+age+" days since recorded quote date.",age>=30?1:2,q);else if(!q||age<0)push(o.companyId,"quote-date:"+o.id,"Confirm quotation date",text(o.title||o.name)+" · No quotation date recorded; age unknown.",4);}
  if(!((open.get(o.companyId)||[]).length)&&!text(o.nextAction))push(o.companyId,"deal:"+o.id,"Opportunity without next action",text(o.title||o.name)+" · No open company task or opportunity next action recorded.",2);
 }
 for(const e of state.equipment){if(!activeEquipment(e)||!validRecordScope(state,e))continue;const model=[e.make||e.brand,e.model||e.name].filter(Boolean).join(" ")||"Equipment";
  for(const [key,label,threshold] of [["contractEndDate","Hire contract renewal",90],["serviceDueDate","Service due",30],["trainingReviewDate","Operator training review",30]]){
   const due=validDate(e[key])?e[key]:"",days=distance(today,due);if(days!==null&&days<=threshold)push(e.companyId,key+":"+e.id,label,model+" · recorded date "+due+(days<0?" (overdue)":days===0?" (today)":" ("+days+" days away)"),days<=0?0:days<=30?1:2,due);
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
 export function knownEstimate(o){return closedDeal(o)?null:recordedEstimate(o);}
 export function validRecordScope(state,r,{allowPersonal=false}={}){
  if(!r)return false;
  if(!r.companyId)return allowPersonal&&!r.siteId&&!r.opportunityId;
  if(!state.companies.some(c=>c.id===r.companyId)||!validSite(state,r.companyId,r.siteId))return false;
  if(r.opportunityId){const d=state.opportunities.find(o=>o.id===r.opportunityId);if(!d||d.companyId!==r.companyId||!compatibleScope(state,r.companyId,r.siteId,d.siteId))return false;}
  return true;
 }
 export function isCustomerInteraction(a){return ["call","email","meeting","site-visit","visit","note","survey","site-survey","correspondence","customer-visit"].includes(canonical(a?.type));}
 export function commercialIssues(state){
  const out=[];
  const add=(collection,r,field,message)=>out.push({key:collection+":"+r.id,collection,recordId:r.id,companyId:collection==="companies"?r.id:r.companyId||"",field,message});
  for(const collection of ["contacts","sites","equipment","opportunities","tasks","activities"]){
   for(const r of state[collection]||[]){
    if(!validRecordScope(state,r,{allowPersonal:collection==="tasks"||collection==="activities"}))add(collection,r,"relationship","Check the company, depot or linked opportunity.");
    if(collection==="opportunities"){
     if(dealLifecycle(r).conflict)add(collection,r,"stage/status","Conflicting opportunity stage and status; excluded from active and confirmed-decision totals.");
     for(const field of ["value","quotedValue","grossProfit","bookedValue","realisedGp"])if(r[field]!=null&&r[field]!==""&&moneyAmount(r[field],{allowNegative:["grossProfit","realisedGp"].includes(field)})===null)add(collection,r,field,"Invalid GBP amount; review the original record.");
     for(const field of ["quotedAt","expectedCloseDate","revisitDate","closedAt"])if(r[field]&&!validDate(r[field]))add(collection,r,field,"Invalid commercial date.");
    }
    if(collection==="tasks"&&r.dueDate&&!validDate(r.dueDate))add(collection,r,"dueDate","Invalid commitment date; choose a valid date.");
    if(collection==="equipment")for(const field of ["contractEndDate","serviceDueDate","trainingReviewDate"])if(r[field]&&!validDate(r[field]))add(collection,r,field,"Invalid equipment review date.");
    if(collection==="activities"&&r.createdAt&&!historyDate(r.createdAt))add(collection,r,"createdAt","Invalid history date; excluded from dated evidence.");
   }
  }
  return out;
 }

