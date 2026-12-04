import "./field-tests.mjs";
import {postcode,foodRows,companyRows,discover,atlasSearch} from "./atlas.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "./worker.mjs";
import {reserve,routeAI,plan,POLICY} from "./router.mjs";
import {EMPTY} from "../../src/api/state-contract.js";

const makeDB=()=>{
 const sql=new DatabaseSync(":memory:");sql.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));sql.exec(readFileSync(new URL("./migrations/0010_resource_guard.sql",import.meta.url),"utf8"));
 const db={prepare(query){const stmt=sql.prepare(query);const wrap=(args)=>({first:async()=>stmt.get(...args)||null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})});return {bind:(...a)=>wrap(a),...wrap([])};}};
 db.batch=async statements=>{sql.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}};return {db,sql};
};
const token="fixture-only-not-a-real-secret-123456789";
const req=(path,method="GET",body,secret=token)=>new Request("https://maple.example"+path,{method,headers:{"authorization":"Bearer "+secret,"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
const fresh=()=>structuredClone(EMPTY);
test("authentication required, wrong token rejected, valid health",async()=>{
 const {db}=makeDB(),env={DB:db,FUSION_TEST_TOKEN:token};
 assert.equal((await worker.fetch(req("/health","GET",undefined,"wrong"),env)).status,401);
 assert.equal((await worker.fetch(new Request("https://maple.example/health"),env)).status,401);
 assert.equal((await worker.fetch(req("/health"),env)).status,200);
});
test("fresh state, persisted revision and stale write protection",async()=>{
 const {db}=makeDB(),env={DB:db,FUSION_TEST_TOKEN:token};
 const read=await (await worker.fetch(req("/api/state"),env)).json();
 assert.equal(read.exists,false);
 const state=fresh();state.companies.push({id:"one",name:"Synthetic"});
 const saved=await worker.fetch(req("/api/state","PUT",{state,version:null}),env);
 assert.equal(saved.status,200);const first=await saved.json();
 const next=await (await worker.fetch(req("/api/state"),env)).json();
 assert.equal(next.state.companies[0].name,"Synthetic");assert.equal(next.version,first.version);
 const changed=structuredClone(state);changed.companies[0].name="Updated";
 const results=await Promise.all([worker.fetch(req("/api/state","PUT",{state:changed,version:first.version}),env),worker.fetch(req("/api/state","PUT",{state,version:first.version}),env)]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
 assert.equal((await worker.fetch(req("/api/state","PUT",{state,version:null}),env)).status,409);
});
test("invalid links, duplicate ids and oversized payload do not write",async()=>{
 const {db,sql}=makeDB(),env={DB:db,FUSION_TEST_TOKEN:token};
 const state=fresh();state.contacts.push({id:"one",companyId:"missing"});
 assert.equal((await worker.fetch(req("/api/state","PUT",{state,version:null}),env)).status,400);
 assert.equal((await worker.fetch(req("/api/state","PUT",{state:{...fresh(),settings:{note:"x".repeat(1600000)}},version:null}),env)).status,413);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM fusion_state").get().n,0);
});
test("atomic reservations deny overflow, invalid provider and preserve day separation",async()=>{
 const {db}=makeDB(),day="2026-12-04";
 assert.equal(await reserve(db,"groq",POLICY.groq.limit,day),true);
 assert.equal(await reserve(db,"groq",1,day),false);
 assert.equal(await reserve(db,"unknown",1,day),false);
 assert.equal(await reserve(db,"groq",1,"2026-12-05"),true);
 const r=await Promise.all(Array.from({length:25},()=>reserve(db,"workers-ai",1,day)));
 assert.equal(r.filter(Boolean).length,20);
});
test("free-plan check blocks calls; oversized prompts rejected",async()=>{
 let calls=0;const {db}=makeDB(),env={DB:db,GROQ_API_KEY:"fixture",AI:{run:async()=>{calls++;}}};
 const fetcher=async()=>{calls++;throw Error("not expected")};
 assert.equal((await routeAI(env,"Hello",{fetcher})).status,503);
 assert.equal(calls,0);assert.equal(plan("x".repeat(4001)),null);
});
test("Groq outage falls back; provider identity returned; both failures stay free",async()=>{
 const {db}=makeDB();let calls=0;
 const env={DB:db,FREE_PLAN_CONFIRMED:"yes",GROQ_FREE_PLAN_CONFIRMED:"yes",WORKERS_AI_FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"fixture",AI:{run:async()=>({response:"Synthetic AI reply"})}};
 const fetcher=async()=>{calls++;return new Response("",{status:429})};
 const result=await routeAI(env,"test",{fetcher});
 assert.equal(result.status,200);assert.equal(result.provider,"workers-ai");assert.equal(calls,1);
 env.AI.run=async()=>{throw Error("outage")};
 assert.equal((await routeAI(env,"test",{fetcher})).status,503);
});
test("valid Groq result avoids fallback",async()=>{
 const {db}=makeDB();let fallback=0;
 const env={DB:db,FREE_PLAN_CONFIRMED:"yes",GROQ_FREE_PLAN_CONFIRMED:"yes",WORKERS_AI_FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"fixture",AI:{run:async()=>{fallback++}}};
 const fetcher=async()=>Response.json({choices:[{finish_reason:"stop",message:{content:"Synthetic response"}}]});
 const result=await routeAI(env,"test",{fetcher});assert.equal(result.provider,"groq");assert.equal(fallback,0);
});

test("browser pilot uses protected isolated synthetic cloud state with compare-and-swap",async()=>{
 const {db,sql}=makeDB();sql.exec(readFileSync(new URL("./migrations/0002_fusion_demo.sql",import.meta.url),"utf8"));
 const env={DB:db,FUSION_DEMO_CODE:"fixture-demo-code-not-real",FUSION_DEMO_EXPIRES:"2099-01-01T00:00:00Z"};
 const origin="https://maple.example";
 const get=(path,cookie="")=>new Request(origin+path,{headers:{Cookie:cookie}});
 const post=(path,body,cookie="",site=origin)=>new Request(origin+path,{method:"POST",headers:{"Content-Type":"application/json",Origin:site,Cookie:cookie},body:JSON.stringify(body)});
 const landing=await worker.fetch(get("/"),env);assert.equal(landing.status,200);assert.match(await landing.text(),/Where are you selling today/);
 assert.equal((await worker.fetch(get("/demo/state"),env)).status,401);
 assert.equal((await worker.fetch(post("/demo/login",{code:"bad"}),env)).status,401);
 assert.equal((await worker.fetch(post("/demo/login",{code:env.FUSION_DEMO_CODE},"","https://other.example"),env)).status,403);
 const login=await worker.fetch(post("/demo/login",{code:env.FUSION_DEMO_CODE}),env);assert.equal(login.status,200);
 const cookie=login.headers.get("Set-Cookie").split(";")[0];assert.match(login.headers.get("Set-Cookie"),/HttpOnly/);
 const initial=await (await worker.fetch(get("/demo/state",cookie),env)).json();assert.equal(initial.stage,0);
 const results=await Promise.all([worker.fetch(post("/demo/advance",{revision:0},cookie),env),worker.fetch(post("/demo/advance",{revision:0},cookie),env)]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
 const stored=await (await worker.fetch(get("/demo/state",cookie),env)).json();assert.equal(stored.stage,1);assert.equal(stored.revision,1);
 assert.equal((await worker.fetch(get("/api/state",cookie),env)).status,401);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM fusion_state").get().n,0);
 env.FUSION_DEMO_EXPIRES="2000-01-01T00:00:00Z";
 assert.equal((await worker.fetch(get("/demo/state",cookie),env)).status,401);
});

test("Atlas accepts only a territory postcode and rejects district prefix collisions",()=>{
 assert.equal(postcode("sa11 1aa").district,"SA11");assert.equal(postcode("SA1").district,"SA1");assert.equal(postcode("SW1A 1AA"),null);assert.equal(postcode("SA11 OR 1=1"),null);
 const record={FHRSID:123,BusinessName:"Example Ltd",BusinessType:"Manufacturers/packers",AddressLine1:"Unit 1",PostCode:"SA11 1AA",LocalAuthorityName:"Neath Port Talbot"};
 assert.equal(foodRows([record], "SA11").length,1);assert.equal(foodRows([record],"SA1").length,0);assert.equal(foodRows([{...record,BusinessName:"Trade name"}],"SA11").length,1);assert.equal(foodRows([{...record,AddressLine1:"1 Residential Street"}],"SA11").length,0);
 const ch={company_number:"12345678",company_name:"Example Engineering Ltd",company_status:"active",registered_office_address:{postal_code:"SA11 1AA"},sic_codes:["25110"]};
 assert.equal(companyRows([ch],"SA11")[0].premises,"Registered office only; confirm trading site before visiting");
});
test("Atlas automatic research uses exact district, category and source status",async()=>{
 const calls=[];const fetcher=async url=>{calls.push(String(url));if(url.includes("postcodes.io"))return Response.json({result:{admin_district:["Neath Port Talbot"]}});if(url.includes("BusinessTypes"))return Response.json({businessTypes:[{BusinessTypeId:1,BusinessTypeName:"Manufacturers/packers"},{BusinessTypeId:2,BusinessTypeName:"Distributors/Transporters"}]});return Response.json({establishments:[{FHRSID:123,BusinessName:"Example Ltd",BusinessType:"Manufacturers/packers",AddressLine1:"Unit 1",PostCode:"SA11 1AA",LocalAuthorityName:"Neath Port Talbot"}],meta:{totalPages:1}})};
 const d=await discover("SA11",{},fetcher);assert.equal(d.prospects.length,1);assert.equal(d.sources[0].status,"live");assert.equal(d.sources[1].status,"not connected");assert.equal(calls.length,4);
});

import {library,readNeural,guidance,warmNeural} from "./neural.mjs";
import {catalogueShortlist} from "./catalogue-neural.mjs";
function neuralDB(){
 const {db,sql}=makeDB();
 for(const path of ["0004_atlas_catalogue.sql","0005_neural_cache.sql"])sql.exec(readFileSync(new URL("./migrations/"+path,import.meta.url),"utf8"));
 return {db,sql};
}
const fakeProvider=(counter,invalid=false)=>async(url,options)=>{
 counter.calls++;const b=JSON.parse(options.body),input=JSON.parse(b.messages[1].content);
 assert.equal(b.reasoning_effort,"low");assert.equal(b.max_completion_tokens,512);
 assert.ok(input.length<=4);assert.ok(input.every(x=>Object.keys(x).sort().join(",")==="products,questions,reason,rule"));
 return Response.json({usage:{prompt_tokens:400,completion_tokens:60,total_tokens:460},choices:[{finish_reason:"stop",message:{content:JSON.stringify({selections:input.map(x=>({rule:x.rule,product:invalid?99:0,question:1}))})}}]});
};
test("Neural library compresses shared sector rules and deterministic fallback requires no AI",async()=>{
 const entries=await library();assert.equal(entries.length,8);assert.equal(new Set(entries.map(x=>x.signature)).size,8);
 const {db}=neuralDB(),empty=await readNeural(db,entries);
 for(let i=0;i<19577;i++){
  const g=guidance(i%2?["25110"]:["25620"],empty);
  assert.equal(g.rule,"metal");assert.equal(g.guidanceSource,"commercial-rules");assert.equal(g.buyingIntent,"Unknown");
 }
});
test("Neural maintenance capped, concurrent requests coalesced, all eight profiles persist and repeat costs zero calls",async()=>{
 const {db,sql}=neuralDB();const env={DB:db,FREE_PLAN_CONFIRMED:"yes",GROQ_FREE_PLAN_CONFIRMED:"yes",WORKERS_AI_FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"test"};let t=Date.parse("2026-12-04T10:00:00Z");const now=()=>new Date(t),counter={calls:0},fetcher=fakeProvider(counter);
 const first=await Promise.all([warmNeural(env,{fetcher,now}),warmNeural(env,{fetcher,now})]);
 assert.equal(first.filter(x=>x.status===200).length,1);assert.equal(counter.calls,1);
 t+=600001;
 assert.equal((await warmNeural(env,{fetcher,now})).added,4);assert.equal(counter.calls,2);
 const repeated=await warmNeural(env,{fetcher,now});assert.equal(repeated.providerCalls,0);assert.equal(counter.calls,2);
 const cache=await readNeural(db,await library());assert.equal(cache.size,8);assert.equal(guidance(["25110"],cache).guidanceSource,"cached-sector-ai");
 assert.equal(sql.prepare("SELECT reported_input FROM fusion_neural_budget").get().reported_input,800);
});
test("Neural refuses unconfirmed plan, rejects invalid outputs, caps failed attempts and leaves rules available",async()=>{
 const {db,sql}=neuralDB(),counter={calls:0};let t=Date.parse("2026-12-04T10:00:00Z");const now=()=>new Date(t),fetcher=fakeProvider(counter,true);
 const env={DB:db,GROQ_API_KEY:"test"};
 assert.equal((await warmNeural(env,{fetcher,now})).status,503);assert.equal(counter.calls,0);
 env.FREE_PLAN_CONFIRMED="yes";env.GROQ_FREE_PLAN_CONFIRMED="yes";env.WORKERS_AI_FREE_PLAN_CONFIRMED="yes";
 assert.equal((await warmNeural(env,{fetcher,now})).status,503);
 t+=600001;assert.equal((await warmNeural(env,{fetcher,now})).status,503);
 t+=600001;assert.equal((await warmNeural(env,{fetcher,now})).status,429);
 assert.equal(counter.calls,2);assert.equal(sql.prepare("SELECT count(*) n FROM fusion_neural_cache").get().n,0);
 assert.equal(guidance(["52101"],await readNeural(db,await library())).guidanceSource,"commercial-rules");
});
test("Catalogue shortlist is read-only, exact district and no AI network dependency",async()=>{
 const {db,sql}=neuralDB(),id="a".repeat(64);
 sql.prepare("INSERT INTO atlas_catalogue_manifest(snapshot,source_date,territory_version,record_count,page_count,created_at) VALUES(?,?,?,?,?,?)").run(id,"2026-12-01","fixture",1,1,"fixture");
 sql.prepare("INSERT INTO atlas_catalogue_page(snapshot,district,page,record_count,digest,payload) VALUES(?,?,?,?,?,?)").run(id,"SA11",0,1,"b".repeat(64),JSON.stringify([{companyNumber:"00000001",name:"Synthetic",sicCodes:["25110"],registeredOfficeDistrict:"SA11",premisesVerified:false,buyingIntent:"Unknown"}]));
 sql.prepare("UPDATE atlas_catalogue_manifest SET status='ready' WHERE snapshot=?").run(id);
 sql.prepare("INSERT INTO atlas_catalogue_current(id,snapshot) VALUES(1,?)").run(id);
 const r=await catalogueShortlist(db,"SA11");assert.equal(r.prospects.length,1);assert.equal(r.prospects[0].guidance.guidanceSource,"commercial-rules");
 assert.equal((await catalogueShortlist(db,"SA1")).prospects.length,0);
 assert.equal((await catalogueShortlist(db,"SW1A")).status,400);
 assert.equal(sql.prepare("SELECT count(*) n FROM fusion_neural_budget").get().n,0);
 const env={DB:db,FUSION_TEST_TOKEN:token};
 assert.equal((await worker.fetch(req("/api/fusion/catalogue?postcode=SA11","GET",undefined,"wrong"),env)).status,401);
 assert.equal((await worker.fetch(req("/api/fusion/catalogue?postcode=SA11"),env)).status,200);
 assert.equal((await worker.fetch(req("/api/fusion/neural/warm","POST"),env)).status,503);
});

test("readiness distinguishes actual schema and missing catalogue from an AI binding; makes zero inference calls",async()=>{
 const {db,sql}=makeDB();let calls=0;
 const env={DB:db,FUSION_TEST_TOKEN:token,AI:{run:async()=>{calls++;throw Error("No inference permitted in health");}}};
 let r=await worker.fetch(req("/health"),env);assert.equal(r.status,200);let h=await r.json();
 assert.equal(h.aiConfigured,true);assert.equal(h.aiInference,"not-tested");assert.equal(h.aiStatus,"disabled-free-plan-unconfirmed");assert.equal(h.catalogue.status,"schema-missing");
 env.FREE_PLAN_CONFIRMED="yes";env.GROQ_FREE_PLAN_CONFIRMED="yes";env.WORKERS_AI_FREE_PLAN_CONFIRMED="yes";
 for(const file of ["0004_atlas_catalogue.sql","0005_neural_cache.sql","0006_atlas_field_memory.sql"])sql.exec(readFileSync(new URL("./migrations/"+file,import.meta.url),"utf8"));
 h=await (await worker.fetch(req("/health"),env)).json();
 assert.equal(h.aiStatus,"configured-not-verified");assert.equal(h.catalogue.status,"not-published");assert.equal(h.neuralCacheInstalled,true);assert.equal(h.fieldMemoryInstalled,true);assert.equal(calls,0);sql.close();
});
test("legacy Atlas: full postcode must be independently verified even when district is cached; bounded calls",async()=>{
 const {db,sql}=makeDB();sql.exec(readFileSync(new URL("./migrations/0003_atlas_postcode.sql",import.meta.url),"utf8"));
 const now=()=>new Date("2026-12-04T10:00:00Z"),stamp="2026-12-04T09:00:00Z";
 const payload={district:"SA11",checkedAt:stamp,sources:[{name:"Synthetic register",status:"live"}],prospects:[]};
 sql.prepare("INSERT INTO fusion_atlas_cache(district,payload,checked_at) VALUES(?,?,?)").run("SA11",JSON.stringify(payload),stamp);
 let calls=0;const fetcher=async url=>{calls++;assert.ok(url.includes("/postcodes/"));return Response.json({result:{postcode:"SA11 1AA",admin_district:"Neath Port Talbot"}})};
 assert.equal((await atlasSearch("SA11",{DB:db},{now,fetcher})).cached,true);assert.equal(calls,0);
 assert.equal((await atlasSearch("SA11 1AA",{DB:db},{now,fetcher})).status,200);assert.equal(calls,1);
 assert.equal((await atlasSearch("SA11 9ZZ",{DB:db},{now,fetcher})).status,400);assert.equal(calls,2);
 const outside=async()=>Response.json({result:{postcode:"SA11 1AA",admin_district:"Outside territory"}});
 assert.equal((await atlasSearch("SA11 1AA",{DB:db},{now,fetcher:outside})).status,400);
 sql.prepare("UPDATE fusion_atlas_budget SET calls=15 WHERE day=?").run("2026-12-04");
 assert.equal((await atlasSearch("SA11 1AA",{DB:db},{now,fetcher})).status,429);assert.equal(calls,2);sql.close();
});
test("legacy Atlas: stale district data stays available when daily cap is exhausted or upstream fails, with explicit age and warning",async()=>{
 const {db,sql}=makeDB();sql.exec(readFileSync(new URL("./migrations/0003_atlas_postcode.sql",import.meta.url),"utf8"));
 const now=()=>new Date("2026-12-04T10:00:00Z"),stamp="2026-12-02T09:00:00Z";
 const payload={district:"SA11",checkedAt:stamp,sources:[{name:"Synthetic register",status:"live"}],prospects:[]};
 sql.prepare("INSERT INTO fusion_atlas_cache(district,payload,checked_at) VALUES(?,?,?)").run("SA11",JSON.stringify(payload),stamp);
 sql.prepare("INSERT INTO fusion_atlas_budget(day,calls) VALUES(?,?)").run("2026-12-04",15);
 let calls=0;const fetcher=async()=>{calls++;throw Error("Fixture upstream failure")};
 let r=await atlasSearch("SA11",{DB:db},{now,fetcher});assert.equal(r.status,200);assert.equal(r.stale,true);assert.equal(r.checkedAt,stamp);assert.match(r.warning,/previously researched/);assert.equal(calls,0);
 assert.equal((await atlasSearch("CF31",{DB:db},{now,fetcher})).status,429);
 sql.prepare("UPDATE fusion_atlas_budget SET calls=1 WHERE day=?").run("2026-12-04");
 r=await atlasSearch("SA11",{DB:db},{now,fetcher});assert.equal(r.stale,true);assert.equal(r.checkedAt,stamp);assert.equal(calls,1);
 assert.equal(sql.prepare("SELECT checked_at FROM fusion_atlas_cache WHERE district='SA11'").get().checked_at,stamp);
 sql.close();
});

import {groqProof,groqProofStatus} from "./groq-proof.mjs";
test("Groq proof uses fixed synthetic prompt, measures provider usage and deduplicates concurrent attempts",async()=>{
 const {db,sql}=makeDB();sql.exec(readFileSync(new URL("./migrations/0007_groq_proof.sql",import.meta.url),"utf8"));
 let calls=0,fallback=0;
 const env={DB:db,FREE_PLAN_CONFIRMED:"yes",GROQ_FREE_PLAN_CONFIRMED:"yes",WORKERS_AI_FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"fixture",AI:{run:async()=>{fallback++;throw Error("No fallback");}}};
 const now=()=>new Date("2026-12-04T12:00:00Z");
 const fetcher=async(url,options)=>{calls++;assert.equal(url,"https://api.groq.com/openai/v1/chat/completions");const b=JSON.parse(options.body);assert.equal(b.model,POLICY.groq.model);assert.equal(b.max_completion_tokens,256);return Response.json({model:b.model,choices:[{finish_reason:"stop",message:{content:"MAPLE_OK"}}],usage:{prompt_tokens:35,completion_tokens:12,total_tokens:47}})};
 assert.equal((await groqProofStatus(db,now)).status,"not-tested");
 const result=await Promise.all([groqProof(env,{now,fetcher}),groqProof(env,{now,fetcher})]);
 const proof=await groqProofStatus(db,now);assert.equal(proof.status,"passed");assert.equal(proof.total_tokens,47);assert.equal(calls,1);assert.equal(fallback,0);
 assert.equal(result.filter(x=>x.reused).length,1);
 assert.equal((await groqProof(env,{now,fetcher})).reused,true);assert.equal(calls,1);sql.close();
});
test("Groq proof refuses unconfirmed plan and rejects provider failures without fallback; endpoint requires session",async()=>{
 const {db,sql}=makeDB();sql.exec(readFileSync(new URL("./migrations/0007_groq_proof.sql",import.meta.url),"utf8"));
 let calls=0;const env={DB:db,GROQ_API_KEY:"fixture",AI:{run:async()=>{throw Error("No fallback");}},FUSION_DEMO_CODE:"fixture-demo-code-not-real",FUSION_DEMO_EXPIRES:"2099-01-01T00:00:00Z"};
 const fetcher=async()=>{calls++;return new Response("",{status:401})};
 const now=()=>new Date("2026-12-04T12:00:00Z");
 assert.equal((await groqProof(env,{now,fetcher})).status,503);assert.equal(calls,0);
 env.FREE_PLAN_CONFIRMED="yes";env.GROQ_FREE_PLAN_CONFIRMED="yes";env.WORKERS_AI_FREE_PLAN_CONFIRMED="yes";
 assert.equal((await groqProof(env,{now,fetcher})).proof.reason,"http-401");assert.equal(calls,1);
 const r=await worker.fetch(new Request("https://maple.example/demo/ai-proof"),env);assert.equal(r.status,401);
 assert.equal((await groqProof(env,{now,fetcher})).reused,true);assert.equal(calls,1);sql.close();
});
