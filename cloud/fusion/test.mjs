import {postcode,foodRows,companyRows,discover} from "./atlas.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "./worker.mjs";
import {reserve,routeAI,plan,POLICY} from "./router.mjs";
import {EMPTY} from "../../src/api/state-contract.js";

const makeDB=()=>{
 const sql=new DatabaseSync(":memory:");sql.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const db={prepare(query){const stmt=sql.prepare(query);const wrap=(args)=>({first:async()=>stmt.get(...args)||null,run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})});return {bind:(...a)=>wrap(a),...wrap([])};}};
 return {db,sql};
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
 const env={DB:db,FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"fixture",AI:{run:async()=>({response:"Synthetic AI reply"})}};
 const fetcher=async()=>{calls++;return new Response("",{status:429})};
 const result=await routeAI(env,"test",{fetcher});
 assert.equal(result.status,200);assert.equal(result.provider,"workers-ai");assert.equal(calls,1);
 env.AI.run=async()=>{throw Error("outage")};
 assert.equal((await routeAI(env,"test",{fetcher})).status,503);
});
test("valid Groq result avoids fallback",async()=>{
 const {db}=makeDB();let fallback=0;
 const env={DB:db,FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"fixture",AI:{run:async()=>{fallback++}}};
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
