// Read-only, evidence-first orchestration. No API calls or automatic record creation.
import {priorities} from "./revenue.js";
import {radar} from "./radar.js";
import {closedTask,completedTask,validDate,compatibleScope,validRecordScope} from "./intelligence.js";
import {matchStock,requirementsFromState} from "./supercharge.js";

export function normaliseStockFocus(input){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const label=String(input.label||"").trim().slice(0,100);
 const out={label};
 for(const k of ["capacityKg","liftMm","widthMm"]){
  const v=input[k]; if(v==null||v===""){out[k]=null;continue;}
  if(!["string","number"].includes(typeof v)||!Number.isFinite(Number(v))||Number(v)<=0||Number(v)>1000000)return null;
  out[k]=Number(v);
 }
 for(const k of ["power","application","attachments"])out[k]=String(input[k]||"").trim().slice(0,250);
 if(!label||!out.capacityKg||!out.liftMm||!out.power)return null;
 if(!["electric","diesel","lpg","lithium"].includes(out.power)||out.application&&!["indoor","outdoor","mixed"].includes(out.application))return null;
 return out;
}
export function commercialLoop(state,today){
 const empty={actions:[],commitmentHints:{},stock:null,stockMatches:0,stockConflicts:0};
 if(!validDate(today))return empty;
 const companies=new Map(state.companies.map(c=>[c.id,c])),tasks=new Map(),signals=new Map();
 for(const t of state.tasks.filter(t=>!closedTask(t)&&companies.has(t.companyId))){
  const a=tasks.get(t.companyId)||[];a.push(t);tasks.set(t.companyId,a);
 }
 const add=(r)=>{if(!companies.has(r.companyId))return;const a=signals.get(r.companyId)||[];a.push(r);signals.set(r.companyId,a);};
 for(const r of priorities(state,today))if(!r.taskId)add({...r,source:"Commercial record",rank:r.rank*10+10});
 for(const r of radar(state,today,{allSignals:true}))add({...r,when:r.due,value:null,rank:r.rank*10+5});
 const stock=normaliseStockFocus(state.settings?.stockFocus);
 let stockMatches=0,stockConflicts=0;
 if(stock)for(const r of matchStock(stock,requirementsFromState(state))){
  if(r.conflicts){stockConflicts++;continue;}if(r.matched<4)continue;stockMatches++;
  add({id:"stock:"+r.id,companyId:r.companyId,opportunityId:r.id,title:"Review stock fit: "+stock.label,reason:r.matched+"/6 recorded checks match; "+r.unknown+" unknown. Confirm residual capacity, load centre and site suitability.",rank:r.matched===6?16:35,value:null,when:"",source:"Stock screening"});
 }
 const order=(a,b)=>a.rank-b.rank||(a.when||"9999").localeCompare(b.when||"9999")||a.id.localeCompare(b.id);
 const actions=[],commitmentHints=Object.create(null);
 for(const [cid,rows] of signals){
  const ranked=rows.sort(order),unique=[];const seen=new Set();
  for(const r of ranked){const key=r.opportunityId&&r.source!=="Stock screening"?"deal:"+r.opportunityId:r.id;if(seen.has(key))continue;seen.add(key);unique.push(r);}
  const pending=tasks.get(cid)||[];
  const unmatched=[];
  for(const r of unique){
   // Completion is evidence-specific and date-specific. Merely ticking off a task is not proof a contract renewed.
   const reviewed=r.equipmentId&&r.evidenceDate&&state.tasks.some(t=>t.companyId===cid&&completedTask(t)&&validRecordScope(state,t)&&t.equipmentId===r.equipmentId&&t.evidenceKey===r.id&&t.evidenceDate===r.evidenceDate&&compatibleScope(state,cid,t.siteId,state.equipment.find(e=>e.id===r.equipmentId&&e.companyId===cid)?.siteId)&&state.activities.some(a=>a.id===t.outcomeActivityId&&a.companyId===cid&&validRecordScope(state,a)&&compatibleScope(state,cid,a.siteId,t.siteId)&&a.completedTaskId===t.id&&typeof a.notes==="string"&&a.notes.trim()&&a.outcome==="connected"));
   if(reviewed)continue;
   if(r.reviewTiming){unmatched.push(r);continue;}
   // Only attach evidence to the commitment it actually belongs to.
   const scopedSite=r.siteId||state.opportunities.find(o=>o.id===r.opportunityId&&o.companyId===cid)?.siteId||state.equipment.find(e=>e.id===r.equipmentId&&e.companyId===cid)?.siteId||state.activities.find(a=>a.id===r.sourceActivityId&&a.companyId===cid)?.siteId||"";
   const candidates=pending.filter(t=>compatibleScope(state,cid,t.siteId,scopedSite)&&(t.radarKey===r.id||
    (r.opportunityId&&t.opportunityId===r.opportunityId)||
    (r.equipmentId&&t.equipmentId===r.equipmentId&&t.evidenceKey===r.id&&(!t.evidenceDate||t.evidenceDate===r.evidenceDate))||
    (r.sourceActivityId&&t.sourceActivityId===r.sourceActivityId)));
   if(!candidates.length){unmatched.push(r);continue;}
   const t=[...candidates].sort((a,b)=>(a.dueDate||"9999").localeCompare(b.dueDate||"9999")||a.id.localeCompare(b.id))[0];
   (commitmentHints[t.id]??=[]).push(r);
  }
  // An unrelated appointment must never hide a separate revenue opportunity.
  if(unmatched.length){
   const first=unmatched[0],c=companies.get(cid);
   actions.push({...first,companyName:c.name||c.companyName||"Account",supporting:unmatched.slice(1),signalCount:unmatched.length});
  }
 }
 return {actions:actions.sort(order),commitmentHints,stock,stockMatches,stockConflicts};
}
