// A single explicit approval action for an unambiguous pair. Never auto-save.
import {captureProposals,captureDeals,captureMatch,planCapture} from "./capture-plan.js";
import {validDate,closedTask,validRecordScope} from "./intelligence.js";
export function simpleCaptureBundle(state,activity,raw){
 if(!activity||activity.aiReviewedAt||activity.opportunityId||!validRecordScope(state,activity))return null;
 const proposals=captureProposals(raw,activity),opportunities=proposals.filter(p=>p.kind==="opportunity"),tasks=proposals.filter(p=>p.kind==="task");
 if(proposals.length!==2||opportunities.length!==1||tasks.length!==1||!validDate(tasks[0].dueDate)||captureDeals(state,activity).length||state.tasks.some(t=>t.companyId===activity.companyId&&!closedTask(t)))return null;
 const [o]=opportunities,[t]=tasks;if(captureMatch(state,activity,o))return null;
 const choices=[{key:o.key,title:o.title,dueDate:"",link:""},{key:t.key,title:t.title,dueDate:t.dueDate,link:"new:"+o.key}];
 try{const p=planCapture(state,activity.id,proposals,choices,"2000-01-01T00:00:00Z");return p.records.length===2?choices:null;}catch{return null;}
}
