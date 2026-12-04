import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fixture} from "./field-test-fixture.mjs";
import {workspaceRequest} from "./workspace.mjs";
import {fieldPage} from "./field-page.mjs";
import worker from "./worker.mjs";
const ORIGIN="https://maple.example",password="ab".repeat(32),stamp=1796385600;
function setup(){
 const f=fixture(120);for(const file of ["0007_groq_proof.sql","0009_workspace_auth.sql"])f.sql.exec(readFileSync(new URL("./migrations/"+file,import.meta.url),"utf8"));
 let now=stamp;
 const env={DB:f.db,MAPLE_WORKSPACE_PASSWORD:password,FREE_PLAN_CONFIRMED:"yes",GROQ_FREE_PLAN_CONFIRMED:"yes",GROQ_API_KEY:"synthetic-test",FUSION_DEMO_CODE:"synthetic-trial-invitation",FUSION_DEMO_EXPIRES:"2099-01-01T00:00:00Z"};
 const make=(path,b,cookie="",origin=ORIGIN)=>new Request(ORIGIN+"/workspace/api"+path,{method:b===undefined?"GET":"POST",headers:{...(b===undefined?{}:{"Content-Type":"application/json",Origin:origin}),...(cookie?{Cookie:cookie}:{})},...(b===undefined?{}:{body:JSON.stringify(b)})});
 const call=(path,b,cookie="",origin=ORIGIN,options={})=>workspaceRequest(make(path,b,cookie,origin),env,{clock:()=>now,...options});
 const login=async()=>{const r=await call("/login",{code:password});assert.equal(r.status,200);const raw=r.headers.get("set-cookie");assert.match(raw,/Secure; HttpOnly; SameSite=Strict/);return raw.split(";")[0];};
 return {...f,env,call,login,advance:n=>now+=n};
}
test("Owner-only session, cross-origin denial, expiry, rotation, logout",async t=>{
 const f=setup();t.after(()=>f.sql.close());
 assert.equal((await f.call("/tasks")).status,401);
 assert.equal((await f.call("/login",{code:password},"","https://evil.example")).status,403);
 const first=await f.login(),second=await f.login();
 assert.equal((await f.call("/session",undefined,first)).status,401);
 assert.equal((await f.call("/session",undefined,second)).status,200);
 f.env.MAPLE_WORKSPACE_PASSWORD="cd".repeat(32);
 assert.equal((await f.call("/session",undefined,second)).status,401);
 f.env.MAPLE_WORKSPACE_PASSWORD=password;
 assert.equal((await f.call("/logout",{},second)).status,200);
 assert.equal((await f.call("/session",undefined,second)).status,401);
 const third=await f.login();f.advance(43201);assert.equal((await f.call("/session",undefined,third)).status,401);
});
test("Invalid access keys never consume session writes or lock the owner out",async t=>{
 const f=setup();t.after(()=>f.sql.close());
 const attempts=await Promise.all(Array.from({length:50},()=>f.call("/login",{code:"ef".repeat(32)})));
 assert.equal(attempts.filter(r=>r.status===401).length,50);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM fusion_workspace_auth").get().n,0);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM fusion_workspace_session").get().n,0);
 await f.login();
});
test("Postcode to canonical company, evidence and follow-up with repeat and no external requests",async t=>{
 const f=setup();t.after(()=>f.sql.close());const c=await f.login();
 const r=await f.call("/field/search",{postcode:"SA11"},c);assert.equal(r.status,200);
 const data=await r.json(),p=data.prospects[0];
 const save=await f.call("/field/decision",{companyNumber:p.companyNumber,revision:p.revision,decision:"saved",snapshot:data.snapshot,district:p.district,page:p.page},c);assert.equal(save.status,200);
 assert.equal((await f.call("/field/convert",{companyNumber:p.companyNumber},c,"https://evil.example")).status,403);
 const add=await f.call("/field/convert",{companyNumber:p.companyNumber},c);assert.equal(add.status,200);
 const again=await f.call("/field/convert",{companyNumber:p.companyNumber},c);assert.equal((await again.json()).alreadyConverted,true);
 const tasks=await (await f.call("/tasks",undefined,c)).json();
 assert.equal(tasks.companies,1);assert.equal(tasks.tasks.length,1);
 const next=await (await f.call("/field/search",{postcode:"SA11"},c)).json();assert(!next.prospects.some(x=>x.companyNumber===p.companyNumber));
 assert.equal((await f.call("/field/convert",{companyNumber:"99999999"},c)).status,404);
});
test("Legacy trial does not access workspace research; browser script compiles",async t=>{
 const f=setup();t.after(()=>f.sql.close());
 const old=await worker.fetch(new Request(ORIGIN+"/demo/field/memory"),f.env);assert.equal(old.status,401);
 const page=await fieldPage({workspace:true}).text();
 assert.match(page,/Add to my sales/);assert.match(page,/My follow-ups/);assert.match(page,/const BASE='\/workspace\/api'/);
 const script=page.match(/<script>([\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new Function(script));
 const legacy=await fieldPage().text();assert.match(legacy,/const BASE='\/demo'/);
 assert.doesNotThrow(()=>new Function(legacy.match(/<script>([\s\S]*?)<\/script>/)[1]));
});
test("Protected Groq diagnostic accepts fixed prompt only; provider is simulated",async t=>{
 const f=setup();t.after(()=>f.sql.close());const c=await f.login();let calls=0;
 const providerFetch=async()=>{calls++;return Response.json({model:"openai/gpt-oss-20b",choices:[{finish_reason:"stop",message:{content:"MAPLE_OK"}}],usage:{prompt_tokens:20,completion_tokens:3,total_tokens:23}})};
 assert.equal((await f.call("/ai-proof",{prompt:"customer data"},c,ORIGIN,{providerFetch})).status,400);
 const r=await f.call("/ai-proof",{},c,ORIGIN,{providerFetch});assert.equal((await r.json()).proof.status,"passed");
 await f.call("/ai-proof",{},c,ORIGIN,{providerFetch});assert.equal(calls,1);
});
