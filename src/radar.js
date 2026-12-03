// Revenue Radar: free, evidence-based suggestions. No new records are created here.
import {validDate,closedDeal,closedTask,historyDate,activeEquipment,validRecordScope,lostDeal,compatibleScope} from "./intelligence.js";
import {nearbyAccounts} from "./revenue.js";
export const clueTypes=["Competitor contract / renewal","Fleet replacement","Service / breakdown problem","Training requirement","Hire / temporary cover","Parts / attachments","Referral / introduction","Expansion / new requirement"];
const str=v=>String(v??"").trim();
const date=historyDate;
const days=(a,b)=>date(a)&&date(b)?Math.round((Date.parse(b)-Date.parse(a))/86400000):null;
const key=(type,id)=>type+":"+id;
export function radar(state,today,{allSignals=false}={}){
 if(!validDate(today))return [];
 const rows=[],companies=new Map(state.companies.map(c=>[c.id,c])),openTasks=state.tasks.filter(t=>!closedTask(t)),reviews=new Set(state.activities.filter(a=>validRecordScope(state,a)&&a.radarReviewedKey&&typeof a.notes==="string"&&a.notes.trim()).map(a=>a.companyId+"|"+a.radarReviewedKey));
 const push=r=>{if(!companies.has(r.companyId)||reviews.has(r.companyId+"|"+r.id))return;
 const linked=openTasks.find(t=>t.companyId===r.companyId&&(t.radarKey===r.id||r.opportunityId&&t.opportunityId===r.opportunityId||r.sourceActivityId&&t.sourceActivityId===r.sourceActivityId));
 if(linked&&!allSignals)return; rows.push({...r,companyName:companies.get(r.companyId).name||companies.get(r.companyId).companyName||"Account"});};
 for(const e of state.equipment){if(!activeEquipment(e)||!validRecordScope(state,e))continue;const supplier=str(e.incumbentSupplier),due=validDate(e.contractEndDate)?e.contractEndDate:"",d=days(today,due);
  if(supplier&&str(e.supplierRelationship)==="external"&&d!==null&&d>=-90&&d<=90)
   push({id:key("competitor",e.id)+":"+due,companyId:e.companyId,kind:"Competitor countdown",title:"Review incumbent contract",reason:supplier+" · recorded end "+due+" · "+str(e.model||e.name),rank:d<=30?1:3,due,source:"Equipment record",equipmentId:e.id});
 }
 for(const o of state.opportunities){if(!validRecordScope(state,o))continue;const due=validDate(o.revisitDate)?o.revisitDate:"",d=days(today,due);
  if(lostDeal(o)&&d!==null&&d<=0)push({id:key("recovery",o.id)+":"+due,companyId:o.companyId,kind:"Lost-business recovery",title:"Review previously lost requirement",reason:str(o.title||o.name)+" · "+str(o.decisionReason||"Reason unconfirmed")+" · agreed review "+due,rank:2,due,opportunityId:o.id,source:"Lost opportunity"});
 }
 for(const a of state.activities){if(!validRecordScope(state,a)||!clueTypes.includes(a.commercialClue)||!str(a.notes||a.description)||!date(a.createdAt)||date(a.createdAt)>today)continue;
  const due=validDate(a.clueReviewDate)?a.clueReviewDate:"",d=days(today,due),age=days(date(a.createdAt),today);
  if(due?d>30||d< -90:age>30)continue;
  const kind=a.commercialClue==="Competitor contract / renewal"?"Competitor countdown":"Revenue multiplier";
  push({id:key("clue",a.id)+":"+(due||date(a.createdAt)),companyId:a.companyId,kind,title:"Investigate "+a.commercialClue.toLowerCase(),reason:str(a.notes||a.description).slice(0,200)+(due?" · review "+due:" · recorded "+date(a.createdAt)),rank:due&&d<=0?1:3,due:due||date(a.createdAt),source:"Confirmed conversation clue",sourceActivityId:a.id});
 }
 // One surfaced suggestion per account at a time; exact source keys retained for review.
 const ordered=rows.sort((a,b)=>a.rank-b.rank||a.due.localeCompare(b.due)||a.id.localeCompare(b.id));if(allSignals)return ordered;const seen=new Set();return ordered.filter(r=>{if(seen.has(r.companyId))return false;seen.add(r.companyId);return true;});
}
export function profitableDetours(state,cid,today,maxMiles=10){
 const signals=new Map(radar(state,today).map(r=>[r.companyId,r]));
 return nearbyAccounts(state,cid,Math.max(8,state.companies.length)).filter(x=>x.miles<=maxMiles&&signals.has(x.company.id)).map(x=>({...x,signal:signals.get(x.company.id)})).sort((a,b)=>a.signal.rank-b.signal.rank||a.miles-b.miles).slice(0,3);
}
