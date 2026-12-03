// Intelligent Capture: a read-only extraction contract and an atomic approval planner.
import {closedDeal,closedTask,validDate} from "./intelligence.js";
const clean=v=>typeof v==="string"?v.trim():"";
const norm=v=>clean(v).toLowerCase().replace(/\s+/g," ");
const collections={opportunity:"opportunities",equipment:"equipment",task:"tasks"};
export const captureSource=a=>clean(a?.notes||a?.description||a?.body).slice(0,2400);
function keyOf(kind,evidence,title){
 const input=[kind,norm(evidence)].join("|");
 let h=2166136261;for(let i=0;i<input.length;i++){h^=input.charCodeAt(i);h=Math.imul(h,16777619);}
 return kind+"-"+(h>>>0).toString(36);
}
// Conservative checks: reject rather than infer uncertain commercial commitments.
const stopWords=new Set(["a","an","the","to","for","of","on","in","at","and","with","customer","client","please"]);
const tokens=v=>norm(v).match(/[\p{L}\p{N}]+/gu)||[];
const negative=/\b(?:no|not|never|without|none|neither|declin(?:e|ed|es)|cancel(?:led|ed|s)?|reject(?:ed|s)?|don['’]t|doesn['’]t|didn['’]t|won['’]t|cannot|can['’]t|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|ruled out|no longer)\b/i;
const uncertain=/\b(?:maybe|perhaps|might|possibly|hypothetical|example only|not sure|unconfirmed|if needed|if required|if we|if they)\b/i;
function evidenceContext(source,evidence){
 const normalized=norm(source),needle=norm(evidence),contexts=[];
 let start=0;
 while((start=normalized.indexOf(needle,start))>=0){
  const end=start+needle.length;
  if((start===0||! /[\p{L}\p{N}]/u.test(normalized[start-1]))&&(end===normalized.length||! /[\p{L}\p{N}]/u.test(normalized[end]))){
   const left=normalized.slice(0,start).split(/[.!?;]\s+|[!?;]\s*/).pop();
   const right=/[.!?;]$/.test(needle)&&(/^\s/.test(normalized.slice(end))||end===normalized.length)?"":normalized.slice(end).split(/[.!?;]\s+|[!?;]\s*/)[0];
   contexts.push(left+needle+right);
  }
  start=end;
 }
 return contexts;
}
function groundedTitle(title,evidence){
 const supported=new Set(tokens(evidence));
 return tokens(title).every(t=>supported.has(t)||stopWords.has(t))&&[...title.matchAll(/[£$€%]/g)].every(m=>evidence.includes(m[0]));
}
export function captureProposals(raw,activity){
 const source=captureSource(activity),out=[],seen=new Set(),counts={};
 if(!source||!Array.isArray(raw))return out;
 for(const p of raw){
  if(!p||!Object.hasOwn(collections,p.kind)||out.length>=8||(counts[p.kind]||0)>=3)continue;
  const title=clean(p.title),evidence=clean(p.evidence);
  if(!title||title.length>180||evidence.length<5||evidence.length>400||!norm(source).includes(norm(evidence)))continue;
  const contexts=evidenceContext(source,evidence);
  if(!contexts.length||contexts.some(v=>negative.test(v)||uncertain.test(v))||!groundedTitle(title,evidence))continue;
  const signature=p.kind+"|"+norm(title);
  if(seen.has(signature))continue;
  const key=keyOf(p.kind,evidence,title);
  if(out.some(x=>x.key===key))continue;
  const dueDate=p.kind==="task"&&validDate(p.dueDate)&&evidence.includes(p.dueDate)?p.dueDate:"";
  out.push({kind:p.kind,title,evidence,dueDate,key});seen.add(signature);counts[p.kind]=(counts[p.kind]||0)+1;
 }
 return out;
}
// Explicit, unambiguous dated actions are extracted locally; AI is not responsible for copying dates.
// No relative date inference, automatic booking, or interpretation of conditional language.
export function explicitDatedTasks(activity){
 const source=captureSource(activity),out=[];
 if(!source)return out;
 const clauses=source.split(/(?<=[.!?;])\s+|[\r\n]+/).map(s=>s.trim());
 for(const clause of clauses){
  const evidence=clause.replace(/[.!?;]+$/,"").trim();
  const match=evidence.match(/^(Call|Phone|Email|Follow up|Follow-up|Contact)(?: (?:the )?(?:customer|client))? on (\d{4}-\d{2}-\d{2})$/i);
  if(!match||!validDate(match[2]))continue;
  // Contradictory / conditional actions elsewhere in the note require human review.
  const other=clauses.filter(c=>c!==clause);
  if(other.some(c=>/\b(?:call|phone|email|follow.up|contact|appointment|commitment|action|it|that)\b/i.test(c)&&(negative.test(c)||uncertain.test(c)||/\b(?:instead|reschedul|postpon|change|move|but)\w*\b/i.test(c))))continue;
  out.push({kind:"task",title:match[1]+" customer",evidence,dueDate:match[2]});
 }
 return captureProposals(out,activity);
}
export function reconcileCapture(raw,activity){
 const model=captureProposals(raw,activity),explicit=explicitDatedTasks(activity);
 const overlap=(p,t)=>p.kind==="task"&&(norm(p.evidence).includes(norm(t.evidence))||norm(t.evidence).includes(norm(p.evidence)));
 const replaced=model.filter(p=>!explicit.some(t=>overlap(p,t)));
 const combined=captureProposals([...explicit,...replaced],activity);
 return {proposals:combined,diagnostics:{providerAccepted:model.length,providerOpportunities:model.filter(p=>p.kind==="opportunity").length,explicitDatedTasks:combined.filter(p=>explicit.some(t=>t.key===p.key)).length}};
}
export const captureId=(activityId,key)=>String(activityId)+"-capture-"+key;
export function captureMatch(state,activity,p,title=p.title,scope={}){
 const rows=state[collections[p.kind]]||[];
 return rows.find(r=>r.companyId===activity.companyId&&
  (r.id===captureId(activity.id,p.key)||
   (!(activity.siteId&&r.siteId&&activity.siteId!==r.siteId)&&
    (p.kind==="equipment"||p.kind==="task"&&!closedTask(r)||p.kind==="opportunity"&&!closedDeal(r))&&
    norm(p.kind==="equipment"?[r.make||r.brand,r.model||r.name].filter(Boolean).join(" "):r.title||r.name)===norm(title)&&
    (p.kind!=="task"||((r.opportunityId||"")===(scope.opportunityId||"")&&(!scope.dueDate||r.dueDate===scope.dueDate))))));
}
export function captureDeals(state,activity){
 return state.opportunities.filter(o=>o.companyId===activity.companyId&&!closedDeal(o)&&(!activity.siteId||!o.siteId||activity.siteId===o.siteId)&&(!o.siteId||state.sites.some(s=>s.id===o.siteId&&s.companyId===activity.companyId)));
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
  if(seen.has(signature)|| (p.kind!=="task"&&captureMatch(state,a,p,title)))throw Error("A matching record already exists. Deselect it and review the existing record.");
  if(p.kind==="task"&&state.tasks.some(t=>t.companyId===c.id&&t.sourceActivityId===a.id&&!t.aiCaptureKind&&!closedTask(t))&&!choice.confirmSeparate)throw Error("Confirm that this follow-up is separate from the existing action.");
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
    const deal=deals.find(o=>o.id===link);
    if(!deal)throw Error("Follow-up must link to an open opportunity at this company and depot.");
    opportunityId=link;if(!entry.siteId)entry.siteId=deal.siteId||"";
   }
   if(captureMatch(state,{...a,siteId:entry.siteId},p,title,{opportunityId,dueDate}))throw Error("A matching record already exists. Deselect it and review the existing record.");
   records.push({collection:"tasks",record:{...entry,title,dueDate,status:"open",type:"follow-up",opportunityId}});
  }
 }
 const approvedIds=[...new Set([...(Array.isArray(a.aiApprovedIds)?a.aiApprovedIds:[]),...records.map(x=>x.record.id)])];
 const remaining=proposals.filter(p=>!selected.has(p.key)&&!approvedIds.includes(captureId(a.id,p.key))&&!(p.kind!=="task"&&captureMatch(state,a,p)));
 return {records,activityPatch:{aiReviewedAt:remaining.length?"":now,aiApprovedIds:approvedIds,aiPendingProposals:remaining,aiCaptureSource:captureSource(a)}};
}
