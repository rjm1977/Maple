// Intelligent Capture: a read-only extraction contract and an atomic approval planner.
import {closedDeal,closedTask,validDate} from "./intelligence.js";
const clean=v=>typeof v==="string"?v.trim():"";
const norm=v=>clean(v).toLowerCase().replace(/\s+/g," ");
const collections={opportunity:"opportunities",equipment:"equipment",task:"tasks"};
export const captureSource=a=>clean(a?.notes||a?.description||a?.body).slice(0,2400);
function keyOf(kind,evidence,title){
 const input=[kind,norm(evidence),norm(title)].join("|");
 let h=2166136261;for(let i=0;i<input.length;i++){h^=input.charCodeAt(i);h=Math.imul(h,16777619);}
 return kind+"-"+(h>>>0).toString(36);
}
export function captureProposals(raw,activity){
 const source=captureSource(activity),out=[],seen=new Set(),counts={};
 if(!source||!Array.isArray(raw))return out;
 for(const p of raw){
  if(!p||!Object.hasOwn(collections,p.kind)||out.length>=8||(counts[p.kind]||0)>=3)continue;
  const title=clean(p.title),evidence=clean(p.evidence);
  if(!title||title.length>180||evidence.length<5||evidence.length>400||!norm(source).includes(norm(evidence)))continue;
  const signature=p.kind+"|"+norm(title);
  if(seen.has(signature))continue;
  const key=keyOf(p.kind,evidence,title);
  if(out.some(x=>x.key===key))continue;
  const dueDate=p.kind==="task"&&validDate(p.dueDate)&&evidence.includes(p.dueDate)?p.dueDate:"";
  out.push({kind:p.kind,title,evidence,dueDate,key});seen.add(signature);counts[p.kind]=(counts[p.kind]||0)+1;
 }
 return out;
}
export const captureId=(activityId,key)=>String(activityId)+"-capture-"+key;
export function captureMatch(state,activity,p,title=p.title){
 const rows=state[collections[p.kind]]||[];
 return rows.find(r=>r.companyId===activity.companyId&&
  (r.id===captureId(activity.id,p.key)||
   (!(activity.siteId&&r.siteId&&activity.siteId!==r.siteId)&&
    (p.kind==="equipment"||p.kind==="task"&&!closedTask(r)||p.kind==="opportunity"&&!closedDeal(r))&&
    norm(p.kind==="equipment"?[r.make||r.brand,r.model||r.name].filter(Boolean).join(" "):r.title||r.name)===norm(title))));
}
export function captureDeals(state,activity){
 return state.opportunities.filter(o=>o.companyId===activity.companyId&&!closedDeal(o)&&(!activity.siteId||!o.siteId||activity.siteId===o.siteId));
}
export function planCapture(state,activityId,raw,choices,now){
 const a=state.activities.find(x=>x.id===activityId),c=a&&state.companies.find(x=>x.id===a.companyId);
 if(!a||!c||a.aiReviewedAt)throw Error("This note is no longer available for review.");
 if(a.siteId&&!state.sites.some(s=>s.id===a.siteId&&s.companyId===c.id))throw Error("The saved note's depot is no longer valid. Correct it before approving.");
 const proposals=captureProposals(raw,a),selected=new Map(),records=[],seen=new Set();
 if(!Array.isArray(choices)||!choices.length)throw Error("Select at least one suggestion.");
 for(const choice of choices){
  const p=proposals.find(x=>x.key===choice.key),title=clean(choice.title);
  if(!p||selected.has(p.key)||!title||title.length>180)throw Error("Review each selected proposal.");
  if(p.kind==="task"&&!validDate(choice.dueDate))throw Error("Confirm every follow-up date.");
  const signature=p.kind+"|"+norm(title);
  if(seen.has(signature)||captureMatch(state,a,p,title))throw Error("A matching record already exists. Deselect it and review the existing record.");
  if(p.kind==="task"&&state.tasks.some(t=>t.companyId===c.id&&t.sourceActivityId===a.id&&!closedTask(t))&&!choice.confirmSeparate)throw Error("Confirm that this follow-up is separate from the existing action.");
  seen.add(signature);selected.set(p.key,{p,title,dueDate:choice.dueDate||"",link:clean(choice.link)});
 }
 const deals=captureDeals(state,a);
 for(const {p,title,dueDate,link} of selected.values()){
  const entry={id:captureId(a.id,p.key),companyId:c.id,companyName:c.name||c.companyName||"Company",siteId:a.siteId||"",sourceActivityId:a.id,aiCaptureKind:p.kind,evidence:p.evidence,createdAt:now,updatedAt:now};
  if(p.kind==="opportunity")records.push({collection:"opportunities",record:{...entry,title,name:title,stage:"Prospecting",status:"open",kind:"Other",estimateKnown:false,notes:"Potential requirement from reviewed customer note. Confirm specification and value."}});
  if(p.kind==="equipment")records.push({collection:"equipment",record:{...entry,model:title,status:"reported",notes:"Customer-reported fleet description; verify individual machines and specifications."}});
  if(p.kind==="task"){
   let opportunityId="";
   if(link.startsWith("new:")){
    const target=selected.get(link.slice(4));
    if(!target||target.p.kind!=="opportunity")throw Error("Select the new opportunity before linking its follow-up.");
    opportunityId=captureId(a.id,target.p.key);
   }else if(link){
    if(!deals.some(o=>o.id===link))throw Error("Follow-up must link to an open opportunity at this company and depot.");
    opportunityId=link;
   }
   records.push({collection:"tasks",record:{...entry,title,dueDate,status:"open",type:"follow-up",opportunityId}});
  }
 }
 return {records,activityPatch:{aiReviewedAt:now,aiApprovedIds:records.map(x=>x.record.id)}};
}
