// One projection of the canonical CRM. No provider calls, additional storage or autonomous writes.
import {commercialCortex} from "../../src/commercial-cortex.js";
import {searchMemory} from "../../src/commercial-memory.js";
import {stateRequest} from "./state.mjs";
const dayFormat=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"});
export function londonDate(now){const p=Object.fromEntries(dayFormat.formatToParts(new Date(now*1000)).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;}
const fail=(status,error)=>({status,error});
async function snapshot(db){
 const r=await stateRequest(new Request("https://maple.internal/api/state"),db);
 if(!r.ok)return null;return (await r.json()).state;
}
function offset(q){const raw=q.get("offset")||"0";return /^\d{1,5}$/.test(raw)?Number(raw):null}
const compact=r=>({key:r.key,kind:r.kind,title:r.title,companyName:r.companyName,siteName:r.siteName,reason:r.reason,date:r.date,time:r.time,status:r.status,decisionType:r.decisionType,preparation:r.preparation,requiresApproval:true,value:r.value??null,scopeIssue:!!r.scopeIssue,evidence:r.evidence.slice(0,8).map(e=>({...e,facts:e.facts.slice(0,10)}))});
export async function dailyBrief(db,q,now){
 const lane=q.get("lane")||"focus",start=offset(q);
 if(!["focus","now","next","later"].includes(lane)||start===null)return fail(400,"Invalid agenda view");
 const state=await snapshot(db);if(!state)return fail(503,"CRM unavailable");
 const date=londonDate(now),{plan}=commercialCortex(state,date);
 const rows=plan[lane],items=rows.slice(start,start+20).map(compact);
 return {status:200,date,lane,companies:state.companies.length,counts:plan.counts,pipeline:plan.pipeline,total:rows.length,nextOffset:start+20<rows.length?start+20:null,items,source:"Recorded CRM evidence; no live AI calls or invented buying intent"};
}
export async function memoryBrief(db,q){
 const query=(q.get("q")||"").trim(),start=offset(q);
 if(!query||query.length>160||start===null)return fail(400,"Enter a search of up to 160 characters");
 const state=await snapshot(db);if(!state)return fail(503,"CRM unavailable");
 const result=searchMemory(state,query,{offset:start,limit:20});
 return {status:200,...result,nextOffset:start+20<result.total?start+20:null,source:"Existing private CRM records only; not an external search"};
}
