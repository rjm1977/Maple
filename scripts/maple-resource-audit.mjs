// Resource and adversarial audit. Disposable SQLite only; provider calls simulated.
// No deployment, external fetch, source download, secrets or production writes.
import {fixture} from "../cloud/fusion/field-test-fixture.mjs";
import {fieldSearch,fieldDecision} from "../cloud/fusion/atlas-field.mjs";
import {routeAI} from "../cloud/fusion/router.mjs";
import {workspaceRequest} from "../cloud/fusion/workspace.mjs";
import {stateRequest} from "../cloud/fusion/state.mjs";
import {EMPTY} from "../src/api/state-contract.js";
import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import assert from "node:assert/strict";
const results=[];
async function audit(name,fn){try{const r=await fn();results.push({name,...r})}catch(e){results.push({name,status:"error",detail:String(e.message).slice(0,300)})}}
const result=(pass,detail)=>({status:pass?"pass":"gap",detail});
async function use(n,fn){const f=fixture(n);try{return await fn(f)}finally{f.sql.close()}}
function meter(db){
 const stats={statements:0,writes:0,maxParams:0,returnedBytes:0};
 const wrap=(s,count)=>Object.fromEntries(["first","all","run"].map(k=>[k,async()=>{stats.statements++;stats.maxParams=Math.max(stats.maxParams,count);const r=await s[k]();if(k==="run")stats.writes+=r.meta?.changes??0;else stats.returnedBytes+=Buffer.byteLength(JSON.stringify(r));return r}]));
 return {stats,db:{prepare(q){const s=db.prepare(q);return {...wrap(s,0),bind:(...a)=>wrap(s.bind(...a),a.length)}}}};
}
await audit("Ordinary postcode lookup: no upstream or AI, no writes, bounded query size",()=>use(1000,async({db,sql})=>{
 const state=structuredClone(EMPTY);state.companies=Array.from({length:1000},(_,i)=>({id:"c"+i,name:"Known "+i,companiesHouseNumber:String(i+2000).padStart(8,"0"),notes:"x".repeat(1100)}));
 const r=await stateRequest(new Request("https://maple.example/api/state",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({state,version:null})}),db);assert.equal(r.status,200);
 const m=meter(db);const prior=globalThis.fetch;let external=0;
 globalThis.fetch=async()=>{external++;throw Error("Unexpected external call")};
 let elapsed;try{const start=performance.now();for(let i=0;i<40;i++){const x=await fieldSearch(m.db,{postcode:"SA11"});assert.equal(x.status,200);assert.equal(x.prospects.length,5)}elapsed=performance.now()-start;}finally{globalThis.fetch=prior;}
 return result(m.stats.writes===0&&external===0&&m.stats.maxParams<=100,{lookups:40,...m.stats,externalCalls:external,fixtureCrmRecords:1000,fixtureCrmBytes:Buffer.byteLength(JSON.stringify(state)),localElapsedMs:Math.round(elapsed),note:"Local SQLite timing, not Cloudflare CPU or billable reads."});
}));
await audit("Repeated identical searches: deduplicate or cache database work",()=>use(120,async({db})=>{
 const m=meter(db);for(let i=0;i<25;i++)assert.equal((await fieldSearch(m.db,{postcode:"SA11"})).status,200);
 return result(m.stats.statements<25*5,{identicalLookups:25,...m.stats,note:"Immutable catalogue windows reused per database binding; mutable decisions, CRM and current manifest reread."});
}));
await audit("Active research cap: no overflow; restores release capacity",()=>use(1005,async({db,sql,snapshot,base})=>{
 const s=sql.prepare("INSERT INTO atlas_field_memory(company_number,name,district,sic_codes,source_date,snapshot,decision,revision,updated_at) VALUES(?,?,?,?,?,?,'skipped',1,?)");
 for(const p of base.slice(0,1000))s.run(p.companyNumber,p.name,p.registeredOfficeDistrict,JSON.stringify(p.sicCodes),"2026-12-01",snapshot,"2026-12-04");
 const r=await fieldSearch(db,{postcode:"SA11",cursor:1000,snapshot}),p=r.prospects[0],decision={companyNumber:p.companyNumber,revision:p.revision,decision:"saved",snapshot,district:p.district,page:p.page};
 const full=await fieldDecision(db,decision);
 const restored=await fieldDecision(db,{companyNumber:base[0].companyNumber,revision:1,decision:"open"});
 const saved=await fieldDecision(db,decision);
 return result(full.status===409&&restored.status===200&&saved.status===200,{full:full.status,restored:restored.status,newSave:saved.status});
}));
await audit("AI disabled without explicit free-plan flag",()=>use(1,async({db})=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error("Unexpected")};
 const x=await routeAI({DB:db,GROQ_API_KEY:"fixture",AI:{run:fetcher}},"test",{fetcher});
 return result(x.status===503&&calls===0,{http:x.status,simulatedCalls:calls});
}));
await audit("Provider outage: no repeated fallback spend across a burst",()=>use(1,async({db,sql})=>{
 let groq=0,workers=0;
 const env={DB:db,FREE_PLAN_CONFIRMED:"yes",GROQ_FREE_PLAN_CONFIRMED:"yes",WORKERS_AI_FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"fixture",AI:{run:async()=>{workers++;throw Error("Fixture unavailable")}}};
 const fetcher=async()=>{groq++;return new Response("",{status:429})};
 const responses=await Promise.all(Array.from({length:25},()=>routeAI(env,"x".repeat(4000),{fetcher})));
 const usage=sql.prepare("SELECT provider,units FROM fusion_ai_usage ORDER BY provider").all();
 return result(groq<=1&&workers<=1,{requests:25,simulatedGroqAttempts:groq,simulatedWorkersAIAttempts:workers,failed:responses.filter(r=>r.status===503).length,usage,note:"Provider calls are simulated; independent gates and shared persistent single-flight."});
}));
await audit("Global login limit: attacker cannot lock out legitimate owner",()=>use(1,async({db,sql})=>{
 sql.exec(readFileSync(new URL("../cloud/fusion/migrations/0009_workspace_auth.sql",import.meta.url),"utf8"));
 const pw="ab".repeat(32);
 const env={DB:db,MAPLE_WORKSPACE_PASSWORD:pw},origin="https://maple.example";
 const call=code=>workspaceRequest(new Request(origin+"/workspace/api/login",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({code})}),env,{clock:()=>1796385600});
 for(let i=0;i<5;i++)assert.equal((await call("ef".repeat(32))).status,401);
 const owner=await call(pw);
 return result(owner.status===200,{ownerAfterFiveBadAttempts:owner.status,note:"Stateless 256-bit access-key rejection; owner must generate random key, not choose a password."});
}));
await audit("Unauthenticated malformed sessions consume no database calls",()=>use(1,async({db})=>{
 const m=meter(db),env={DB:m.db,MAPLE_WORKSPACE_PASSWORD:"ab".repeat(32)};
 for(let i=0;i<50;i++){const x=await workspaceRequest(new Request("https://maple.example/workspace/api/tasks"),env);assert.equal(x.status,401)}
 return result(m.stats.statements===0,{requests:50,...m.stats});
}));
for(const r of results)console.log("RESOURCE_AUDIT "+JSON.stringify(r));
console.log("RESOURCE_TOTAL "+JSON.stringify({pass:results.filter(r=>r.status==="pass").length,gap:results.filter(r=>r.status==="gap").length,error:results.filter(r=>r.status==="error").length}));
if(results.some(r=>r.status==="error"))process.exitCode=1;
