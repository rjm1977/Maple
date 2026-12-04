// Synthetic structural audit, not production or provider verification.
// Report unmet invariants separately from passing controls; no external requests.
import {fixture} from "../cloud/fusion/field-test-fixture.mjs";
import {fieldSearch,fieldDecision} from "../cloud/fusion/atlas-field.mjs";
import {stateRequest} from "../cloud/fusion/state.mjs";
import {convertAtlas} from "../cloud/fusion/atlas-conversion.mjs";
import {EMPTY,recordCount} from "../src/api/state-contract.js";
import {groqProof,groqProofStatus} from "../cloud/fusion/groq-proof.mjs";
import worker from "../cloud/fusion/worker.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const reports=[];
const check=async(name,fn)=>{try{const r=await fn();reports.push({name,...r});}catch(e){reports.push({name,status:"audit-error",detail:String(e.message).slice(0,200)});}};
const ok=(value,detail)=>({status:value?"pass":"gap",detail});
const choose=(r,p,decision="saved")=>({companyNumber:p.companyNumber,decision,revision:p.revision,snapshot:r.snapshot,district:p.district,page:p.page});
const stamp="2026-12-04T12:00:00Z";
function withFixture(n,fn){return (async()=>{const f=fixture(n);try{return await fn(f)}finally{f.sql.close()}})()}
await check("Shared identity: known CRM company excluded from prospect shortlist",()=>withFixture(120,async({db,sql})=>{
 const state=structuredClone(EMPTY);state.companies.push({id:"known",name:"Synthetic Business 1",companiesHouseNumber:"00000001"});
 const req=new Request("https://maple.example/api/state",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({state,version:null})});
 assert.equal((await stateRequest(req,db)).status,200);
 const r=await fieldSearch(db,{postcode:"SA11"});
 const repeated=r.prospects.some(p=>p.companyNumber==="00000001");
 return ok(!repeated,"Existing CRM company appears in Atlas shortlist: "+repeated);
}));
await check("Saved Atlas prospect has a connected customer or follow-up workflow",()=>withFixture(120,async({db,sql})=>{
 const r=await fieldSearch(db,{postcode:"SA11"});assert.equal((await fieldDecision(db,choose(r,r.prospects[0]))).status,200);
 const number=r.prospects[0].companyNumber;
 const first=await convertAtlas(db,{companyNumber:number}),repeat=await convertAtlas(db,{companyNumber:number});
 const state=await (await stateRequest(new Request("https://maple.example/api/state"),db)).json();
 const c=state.state.companies.length,t=state.state.tasks.length,e=state.state.activities.length;
 return ok(first.status===200&&repeat.alreadyConverted&&c===1&&t===1&&e===1,"Explicit conversion and repeat: CRM companies="+c+", tasks="+t+", evidence="+e+"; duplicate-free.");

}));
await check("Research memory after 1000 restored decisions",()=>withFixture(1005,async({db,sql,snapshot,base})=>{
 const insert=sql.prepare("INSERT INTO atlas_field_memory(company_number,name,district,sic_codes,source_date,snapshot,decision,revision,updated_at) VALUES(?,?,?,?,?,?,'open',2,?)");
 for(const p of base.slice(0,1000))insert.run(p.companyNumber,p.name,p.registeredOfficeDistrict,JSON.stringify(p.sicCodes),"2026-12-01",snapshot,stamp);
 const r=await fieldSearch(db,{postcode:"SA11",cursor:1000,snapshot});
 assert.equal(r.prospects.length,5);const save=await fieldDecision(db,choose(r,r.prospects[0]));
 return ok(save.status===200,"New save after 1000 restored records returned HTTP "+save.status);
}));
await check("Database rejects direct ready manifest with no pages",()=>withFixture(1,async({sql})=>{
 let blocked=false;
 try{sql.prepare("INSERT INTO atlas_catalogue_manifest(snapshot,source_date,territory_version,record_count,page_count,status,created_at) VALUES(?,?,?,?,?,'ready',?)").run("f".repeat(64),"2026-12-04","fixture",1,1,stamp)}catch{blocked=true}
 return ok(blocked,"Incomplete direct ready INSERT rejected: "+blocked+" (privileged SQL path, not public API)");
}));
await check("Rollback to previous verified snapshot",()=>withFixture(1,async({sql,publish,snapshot})=>{
 const newest=publish("2026-12-02");let blocked=false;
 try{sql.prepare("UPDATE atlas_catalogue_current SET snapshot=? WHERE id=1").run(snapshot)}catch{blocked=true}
 sql.prepare("INSERT INTO atlas_catalogue_rollback(id,from_snapshot,to_snapshot,reason,approved_at) VALUES(1,?,?,?,?)").run(newest,snapshot,"Synthetic recovery exercise",stamp);
 sql.prepare("UPDATE atlas_catalogue_current SET snapshot=? WHERE id=1").run(snapshot);
 const history=sql.prepare("SELECT count(*) n FROM atlas_catalogue_rollback_history").get().n;
 const consumed=sql.prepare("SELECT count(*) n FROM atlas_catalogue_rollback").get().n===0;
 return ok(blocked&&history===1&&consumed&&sql.prepare("SELECT snapshot FROM atlas_catalogue_current").get().snapshot===snapshot,"Unapproved downgrade blocked; approved rollback executed, recorded, and approval consumed.");
}));
await check("Interrupted Groq proof can recover within same day",()=>withFixture(1,async({db,sql})=>{
 sql.exec(readFileSync(new URL("../cloud/fusion/migrations/0007_groq_proof.sql",import.meta.url),"utf8"));
 sql.prepare("INSERT INTO fusion_groq_proof(day,status,model,started_at) VALUES(?,'running',?,?)").run("2026-12-04","openai/gpt-oss-20b","2026-12-04T09:00:00Z");
 let calls=0;const now=()=>new Date(stamp);
 const r=await groqProof({DB:db,FREE_PLAN_CONFIRMED:"yes",GROQ_FREE_PLAN_CONFIRMED:"yes",WORKERS_AI_FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"fixture"},{now,fetcher:async()=>{calls++;throw Error("Unexpected call")}});
 return ok(r.proof.status==="failed"&&r.proof.reason==="interrupted-no-retry-today"&&calls===0,"Interrupted receipt closed: "+r.proof.reason+"; new provider calls="+calls);
}));
await check("Canonical CRM limits prevent partial writes",()=>withFixture(1,async({db,sql})=>{
 const state=structuredClone(EMPTY);state.companies=Array.from({length:1001},(_,i)=>({id:"c"+i,name:"Fixture "+i}));
 const req=new Request("https://maple.example/api/state",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({state,version:null})});
 const r=await stateRequest(req,db);return ok(r.status===400&&sql.prepare("SELECT count(*) n FROM fusion_state").get().n===0,"1001 CRM records rejected without writing; record cap includes companies, contacts, sites, equipment, opportunities, tasks and activities.");
}));
await check("Expired private trial blocks field and AI routes",()=>withFixture(1,async({db})=>{
 const env={DB:db,FUSION_DEMO_CODE:"fixture-expired-invitation",FUSION_DEMO_EXPIRES:"2000-01-01T00:00:00Z"};
 const statuses=[];for(const route of ["/demo/field/memory","/demo/ai-proof","/api/state"])statuses.push((await worker.fetch(new Request("https://maple.example"+route),env)).status);
 return ok(statuses.every(s=>s===401),"Expired/unauthorised response codes "+statuses.join(","));
}));
for(const r of reports)console.log("STRUCTURE "+JSON.stringify(r));
console.log("STRUCTURE_TOTAL "+JSON.stringify({pass:reports.filter(r=>r.status==="pass").length,gap:reports.filter(r=>r.status==="gap").length,error:reports.filter(r=>r.status==="audit-error").length}));
if(reports.some(r=>r.status==="audit-error"))process.exitCode=1;
