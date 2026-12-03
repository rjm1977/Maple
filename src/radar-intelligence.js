import {ids, linkedTask, snapshot} from "./sales-proof-state.js";
export function evidenceFor(state,siteId){
 const site=state.sites.find(s=>s.id===siteId&&s.companyId===ids.company);
 if(!site)return [];
 const q=snapshot(state,ids.quote);
 const record=(id,label,text)=>({id,label,text});
 return [
  ...state.tasks.filter(t=>t.siteId===siteId&&t.status==="open").slice(0,2).map(t=>record(t.id,"Next action",t.title+" · "+t.dueDate)),
  ...state.activities.filter(a=>a.siteId===siteId).slice(0,3).map(a=>record(a.id,"History · "+a.title,a.notes)),
  ...(q?.siteId===siteId?[record(q.id,"Quote · V"+q.version,q.title+" · £"+q.amount+"/week · "+q.term)]:[]),
  ...state.opportunities.filter(o=>o.siteId===siteId&&o.status==="open").slice(0,2).map(o=>record(o.id,"Opportunity · "+o.stage,o.title+(o.blocker?" · Blocker: "+o.blocker:""))),
  ...state.equipment.filter(e=>e.siteId===siteId).map(e=>record(e.id,"Fleet",e.model))
 ];
}
export function trackedTask(state,siteId){
 if(siteId===ids.swansea)return linkedTask(state,snapshot(state,ids.quote));
 return state.tasks.find(t=>t.siteId===siteId&&t.status==="open"&&t.opportunityId==="proof-care-prospect");
}
