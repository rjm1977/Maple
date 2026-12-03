// Daily selling plan. Read-only, grounded in CRM commitments and shared commercial intelligence.
import {commercialLoop} from "./commercial-loop.js";
import {closedTask,closedDeal,validDate,compatibleScope,validSite,knownEstimate} from "./intelligence.js";
const date=v=>validDate(v)?v:"";
const historyDate=v=>date(v)||(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v))&&validDate(v.slice(0,10))?v.slice(0,10):"");
const clock=v=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)?v:"";
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
const field=new Set(["site-survey","customer-visit","part-ex-valuation","prospecting-day","site-visit"]);
const clean=v=>typeof v==="string"?v.trim():"";
const amount=knownEstimate;
export function dailyPlan(state,today,loop){
 const result={now:[],next:[],later:[],focus:[],counts:{overdue:0,due:0,upcoming:0,undated:0,signals:0,fieldToday:0,open:0,capture:0},pipeline:{knownValue:0,knownDeals:0,unknownDeals:0}};
 if(!validDate(today))return result;
 loop=loop||commercialLoop(state,today);
 const companies=new Map(state.companies.map(c=>[c.id,c])),deals=new Map(state.opportunities.filter(o=>companies.has(o.companyId)).map(o=>[o.id,o]));
 const sites=new Map(state.sites.map(s=>[s.id,s]));
 const context=(cid,sid)=>({companyName:companies.get(cid)?.name||companies.get(cid)?.companyName||"Unlinked commitment",siteName:sites.get(sid)?.companyId===cid?sites.get(sid)?.name||"Recorded depot":""});
 const open=state.tasks.filter(t=>!closedTask(t)), seen=new Set();
 const push=(group,r)=>{if(seen.has(r.key))return;seen.add(r.key);result[group].push(r);};
 for(const t of open){
  const due=date(t.dueDate),delta=due?days(today,due):null,kind=clean(t.eventType||t.category||t.type).toLowerCase(),visit=field.has(kind),appointment=Boolean(t.calendarEvent||visit);
  const deal=deals.get(t.opportunityId),linked=deal&&deal.companyId===t.companyId&&compatibleScope(state,t.companyId,t.siteId,deal.siteId)?deal:null;
  const sid=t.siteId||linked?.siteId||"",time=t.allDay?"":clock(t.startTime||t.time),scopeIssue=!validSite(state,t.companyId,t.siteId)||Boolean(t.opportunityId&&!linked);
  const hints=loop.commitmentHints[t.id]||[];
  const status=delta===null?"No date":delta<0?"Overdue":delta===0?"Due today":"Upcoming";
  result.counts.open++;result.counts[delta===null?"undated":delta<0?"overdue":delta===0?"due":"upcoming"]++;
  if(visit&&delta===0)result.counts.fieldToday++;
  const rank=delta===null?60:delta===0&&appointment&&time?0:delta<0?1:delta===0?(appointment?2:3):70;
  const priority=({urgent:0,high:1,normal:2,medium:2,low:3})[clean(t.priority).toLowerCase()]??2;
  push(delta!==null&&delta<=0?"now":"later",{key:"task:"+t.id,kind:"task",taskId:t.id,companyId:t.companyId,siteId:sid,...context(t.companyId,sid),title:t.title||"Follow-up",reason:status+(due?" · "+due:t.dueDate?" · invalid date, correct it":" · choose a date")+(scopeIssue?" · check company/depot link":""),date:due,status,rank,priority,appointment,visit,time,scopeIssue,opportunityId:linked?.id||"",value:amount(linked),hints});
 }
 for(const account of loop.actions){
  for(const r of [account,...(account.supporting||[])]){
   const c=companies.get(r.companyId);if(!c)continue;
   const deal=deals.get(r.opportunityId),eq=state.equipment.find(e=>e.id===r.equipmentId&&e.companyId===r.companyId),act=state.activities.find(a=>a.id===r.sourceActivityId&&a.companyId===r.companyId),sid=r.siteId||deal?.siteId||eq?.siteId||act?.siteId||"";
   const rank=Number.isFinite(r.rank)?r.rank:90;
   result.counts.signals++;
   push("next",{...r,key:"signal:"+r.id,kind:"signal",signalId:r.id,siteId:sid,...context(r.companyId,sid),rank,priority:2,status:"Suggested",date:date(r.when),opportunityId:deal&&deal.companyId===r.companyId&&compatibleScope(state,r.companyId,sid,deal.siteId)?r.opportunityId:"",value:deal&&deal.companyId===r.companyId&&compatibleScope(state,r.companyId,sid,deal.siteId)?amount(deal):null,hints:[]});
  }
 }
 for(const a of state.activities){
  if(!companies.has(a.companyId)||a.aiReviewedAt||(a.createdAt&&(!historyDate(a.createdAt)||historyDate(a.createdAt)>today))||["prospect-created","system","ai-review","market-signal","sale-decision"].includes(a.type)||clean(a.notes||a.description||a.body).length<15)continue;
  result.counts.capture++;
  push("next",{key:"capture:"+a.id,kind:"capture",activityId:a.id,companyId:a.companyId,siteId:a.siteId||"",...context(a.companyId,a.siteId),title:"Review conversation for CRM updates",reason:Array.isArray(a.aiPendingProposals)&&a.aiPendingProposals.length?a.aiPendingProposals.length+" saved suggestions await review":clean(a.notes||a.description||a.body).slice(0,150),rank:55,priority:2,status:"Suggested",date:historyDate(a.createdAt),value:null,hints:[]});
 }
 const order=(a,b)=>a.rank-b.rank||(a.rank===0?(a.time||"9999").localeCompare(b.time||"9999"):0)||a.priority-b.priority||(a.date||"9999").localeCompare(b.date||"9999")||(a.time||"9999").localeCompare(b.time||"9999")||a.key.localeCompare(b.key);
 result.now.sort(order);result.next.sort(order);result.later.sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999")||order(a,b));
 // Small, useful shortlist: no more than five actions; never hide any in the full queues.
 const candidates=[...result.now,...result.next.filter(r=>r.kind==="signal"),...result.next.filter(r=>r.kind==="capture")];
 const chosen=new Set();
 for(const r of candidates){if(result.focus.length>=5)break;if(chosen.has(r.key))continue;result.focus.push(r);chosen.add(r.key);}
 const relevant=new Set([...result.now,...result.next].map(r=>r.opportunityId).filter(Boolean));
 for(const id of relevant){const o=deals.get(id);if(!o||closedDeal(o))continue;const v=amount(o);if(v===null)result.pipeline.unknownDeals++;else{result.pipeline.knownDeals++;result.pipeline.knownValue+=v;}}
 return result;
}
