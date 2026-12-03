// One read-only commercial projection for daily work, account context and evidence review.
// Ranking remains owned by commercialLoop/dailyPlan; never invent a second score.
import {commercialLoop} from "./commercial-loop.js";
import {dailyPlan} from "./daily-plan.js";
import {validDate,historyDate,validRecordScope,compatibleScope,closedDeal,closedTask,knownEstimate,quotedAmount,quotationBasis} from "./intelligence.js";
const str=v=>typeof v==="string"?v.trim():"";
const compact=v=>str(v).slice(0,300);
const fields={
 companies:["name","companyName","recordType","type","industry","town","createdAt"],
 sites:["name","town","postcode","siteType"],
 opportunities:["title","stage","status","quotedAt","revisitDate","nextAction","expectedCloseDate","requirement","kind"],
 equipment:["make","model","name","status","contractEndDate","serviceDueDate","trainingReviewDate","incumbentSupplier","supplierRelationship"],
 activities:["title","type","notes","description","body","createdAt","observedDate","commercialClue","signalType","sourceUrl"],
 tasks:["title","status","dueDate","startTime","eventType","notes"]
};
export function commercialCortex(state,today){
 const loop=commercialLoop(state,today),plan=dailyPlan(state,today,loop);
 const indexes=Object.fromEntries(Object.keys(fields).map(k=>[k,new Map(state[k].map(r=>[r.id,r]))]));
 const companyRows=new Map(),all=new Map(),signals=new Map();
 const get=(k,id)=>indexes[k]?.get(id);
 const scope=(r,cid,sid,k)=>k==="companies"?r?.id===cid:!!r&&r.companyId===cid&&validRecordScope(state,r)&&compatibleScope(state,cid,sid,k==="sites"?r.id:r.siteId);
 function reference(k,id,cid,sid){
  const r=get(k,id);if(!scope(r,cid,sid,k))return null;
  const facts=fields[k].flatMap(key=>{const value=compact(r[key]);return value?[{field:key,value}]:[];});
  if(k==="opportunities"){const estimate=knownEstimate(r),quote=quotedAmount(r);if(estimate!==null)facts.push({field:"estimated total (GBP)",value:String(estimate)});if(quote!==null)facts.push({field:"quoted amount (GBP)",value:String(quote)},{field:"quotation basis",value:quotationBasis(r)||"Not recorded"});}
  return {collection:k,recordId:r.id,companyId:cid,siteId:k==="sites"?r.id:r.siteId||"",facts};
 }
 const choices=r=>{
  const id=r.signalId||r.id||"";
  if(r.kind==="capture")return ["Review the saved conversation.","Approve only explicitly supported updates."];
  if(r.kind==="task")return r.appointment?["Confirm the recorded booking details.","Prepare measurements or questions; record the actual outcome."]:["Check the recorded commitment and linked evidence.","Contact the customer; record the outcome or reschedule."];
  if(id.startsWith("stock:"))return ["Verify the recorded requirement and stock specifications.","Confirm residual capacity, load centre and site suitability before offering."];
  if(id.startsWith("quote-date:"))return ["Confirm the original quotation issue date.","Correct the record before assessing quotation age."];
  if(id.startsWith("quote:"))return ["Review the existing quotation and agreed follow-up.","Confirm decision timing, objections and next action."];
  if(id.startsWith("recovery:"))return ["Review the recorded lost-business reason.","Confirm whether the requirement has reopened; do not treat it as active revenue."];
  if(id.startsWith("contractEndDate:")||id.startsWith("competitor:"))return ["Verify the recorded contract end date and incumbent arrangement.","Ask about renewal timing and replacement requirements."];
  if(id.startsWith("serviceDueDate:")||id.startsWith("trainingReviewDate:"))return ["Confirm the recorded review date and actual requirement.","Agree the appropriate service or training follow-up."];
  if(id.startsWith("signal:")||id.startsWith("clue:"))return ["Check the original evidence and its date.","Qualify the requirement before offering equipment."];
  return ["Review the account and recorded requirement.","Agree and record the next useful action."];
 };
 function prepare(r){
  const cid=r.companyId||"",rawSid=r.siteId||"",deal=get("opportunities",r.opportunityId),eq=get("equipment",r.equipmentId),act=get("activities",r.sourceActivityId||r.activityId),task=get("tasks",r.taskId||r.linkedTaskId);
  const sid=rawSid||[deal,eq,act,task].find(x=>x?.companyId===cid&&x.siteId)?.siteId||"";
  const refs=[],seen=new Set();
  const add=(k,id)=>{if(!id)return;const ref=reference(k,id,cid,sid),key=k+":"+id;if(ref&&!seen.has(key)){refs.push(ref);seen.add(key);}};
  add("companies",cid);add("sites",sid);add("opportunities",r.opportunityId);add("equipment",r.equipmentId);add("activities",r.sourceActivityId||r.activityId);add("tasks",r.taskId||r.linkedTaskId);
  for(const hint of r.hints||[]){if(hint.companyId!==cid)continue;add("opportunities",hint.opportunityId);add("equipment",hint.equipmentId);add("activities",hint.sourceActivityId);}
  const personal=!cid&&r.kind==="task"&&task&&!task.companyId&&!task.siteId&&!task.opportunityId;
  if(personal)refs.push({collection:"tasks",recordId:task.id,companyId:"",siteId:"",facts:fields.tasks.flatMap(field=>compact(task[field])?[{field,value:compact(task[field])}]:[])});
  const requested=[["opportunities",r.opportunityId],["equipment",r.equipmentId],["activities",r.sourceActivityId||r.activityId],["tasks",r.taskId||r.linkedTaskId]].filter(x=>x[1]);
  const bad=!!r.scopeIssue||!personal&&(!get("companies",cid)||sid&&!reference("sites",sid,cid,sid)||requested.some(([k,id])=>!reference(k,id,cid,sid)));
  const candidate=!bad&&deal&&!closedDeal(deal)&&scope(deal,cid,sid,"opportunities")?knownEstimate(deal):null;
  return {...r,siteId:bad?"":sid,scopeIssue:bad,value:candidate,evidence:bad?refs.filter(x=>x.collection==="companies"):refs,preparation:bad?["Correct the company, depot or linked record before acting."]:choices(r),decisionType:bad?"needs-correction":r.kind==="task"?"recorded-commitment":r.kind==="capture"?"review-required":"suggestion",requiresApproval:true};
 }
 const project=r=>{if(all.has(r.key))return all.get(r.key);const row=prepare(r);all.set(r.key,row);if(row.companyId){const arr=companyRows.get(row.companyId)||[];arr.push(row);companyRows.set(row.companyId,arr);}if(row.signalId)signals.set(JSON.stringify([row.companyId,row.signalId]),row);return row;};
 const now=plan.now.map(project),next=plan.next.map(project),later=plan.later.map(project),focus=plan.focus.map(project);
 return {loop,plan:{...plan,now,next,later,focus},getSignal:(cid,id)=>signals.get(JSON.stringify([cid,id]))||null,account:(cid,sid="")=>{if(!get("companies",cid)||sid&&!reference("sites",sid,cid,sid))return [];return (companyRows.get(cid)||[]).filter(r=>!sid||r.siteId===sid);}};
}
