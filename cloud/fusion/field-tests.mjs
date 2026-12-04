import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./field-test-fixture.mjs";
import {fieldSearch,fieldDecision,fieldMemory} from "./atlas-field.mjs";
import worker from "./worker.mjs";
const decision=(result,p,choice)=>({companyNumber:p.companyNumber,decision:choice,revision:p.revision,snapshot:result.snapshot,district:p.district,page:p.page});
test("Atlas field: five results, correct district, next cursor covers every candidate with no duplication or AI writes",async()=>{
 const {db,sql}=fixture(120);let r=await fieldSearch(db,{postcode:"SA11"});assert.equal(r.prospects.length,5);const seen=new Set();
 for(let i=0;i<30;i++){
  for(const p of r.prospects){assert.ok(!seen.has(p.companyNumber));seen.add(p.companyNumber);assert.equal(p.guidance.guidanceSource,"commercial-rules");assert.equal(p.guidance.buyingIntent,"Unknown");}
  if(r.nextCursor===null)break;r=await fieldSearch(db,{postcode:"SA11",cursor:r.nextCursor,snapshot:r.snapshot});
 }
 assert.equal(seen.size,120);
 assert.equal((await fieldSearch(db,{postcode:"SA1"})).prospects.length,0);
 assert.equal((await fieldSearch(db,{postcode:"SW1A 1AA"})).status,400);
 assert.equal((await fieldSearch(db,{postcode:"SA11",cursor:5})).status,400);
 assert.equal(sql.prepare("SELECT count(*) n FROM fusion_neural_budget").get().n,0);
 assert.equal(sql.prepare("SELECT count(*) n FROM fusion_atlas_budget").get().n,0);
 assert.equal(sql.prepare("SELECT count(*) n FROM atlas_field_memory").get().n,0);sql.close();
});
test("Atlas field: save and skip persist across catalogue refresh, restore is reversible and stale writes rejected",async()=>{
 const {db,sql,publish,base}=fixture();
 let r=await fieldSearch(db,{postcode:"SA11"});const a=r.prospects[0],b=r.prospects[1];
 const concurrent=await Promise.all([fieldDecision(db,decision(r,a,"saved")),fieldDecision(db,decision(r,a,"skipped"))]);assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);
 assert.equal((await fieldDecision(db,decision(r,b,"skipped"))).status,200);
 const saved=await fieldMemory(db,{decision:"saved"});assert.equal(saved.prospects.length,1);
 assert.equal((await fieldMemory(db,{decision:"skipped"})).prospects.length,1);
 const next=await fieldSearch(db,{postcode:"SA11"});assert.equal(next.prospects.length,5);assert.ok(!next.prospects.some(p=>[a.companyNumber,b.companyNumber].includes(p.companyNumber)));
 publish("2026-12-02",base.map(x=>({...x,name:x.name+" revised"})));
 assert.equal((await fieldDecision(db,decision(r,r.prospects[2],"saved"))).status,409);
 assert.equal((await fieldSearch(db,{postcode:"SA11",cursor:5,snapshot:r.snapshot})).status,409);
 r=await fieldSearch(db,{postcode:"SA11"});assert.ok(!r.prospects.some(p=>p.companyNumber===a.companyNumber));
 const restore={companyNumber:a.companyNumber,revision:saved.prospects[0].revision,decision:"open"};
 assert.equal((await fieldDecision(db,restore)).status,200);assert.equal((await fieldDecision(db,restore)).status,409);
 assert.equal((await fieldSearch(db,{postcode:"SA11"})).prospects[0].companyNumber,a.companyNumber);
 assert.equal((await fieldSearch(db,{postcode:"SA11"})).prospects[0].revision,2);
 assert.equal((await fieldDecision(db,{...decision(r,r.prospects[0],"saved"),companyNumber:"99999999"})).status,404);
 assert.equal(sql.prepare("SELECT count(*) n FROM fusion_state").get().n,0);sql.close();
});
test("Atlas field: long previously skipped run is bounded and can reach the next group",async()=>{
 const {db,sql,snapshot,base}=fixture();
 const insert=sql.prepare("INSERT INTO atlas_field_memory(company_number,name,district,sic_codes,source_date,snapshot,decision,revision,updated_at) VALUES(?,?,?,?,?,?,'skipped',1,?)");
 for(const x of base.slice(0,96))insert.run(x.companyNumber,x.name,x.registeredOfficeDistrict,JSON.stringify(x.sicCodes),"2026-12-01",snapshot,"2026-12-04");
 const r=await fieldSearch(db,{postcode:"SA11"});assert.equal(r.prospects.length,0);assert.equal(r.nextCursor,96);
 const next=await fieldSearch(db,{postcode:"SA11",cursor:r.nextCursor,snapshot:r.snapshot});assert.equal(next.prospects[0].companyNumber,"00000097");assert.equal(next.prospects.length,5);
 const memory=await fieldMemory(db,{decision:"skipped"});assert.equal(memory.prospects.length,50);assert.equal(memory.nextOffset,50);assert.equal((await fieldMemory(db,{decision:"skipped",offset:50})).prospects.length,46);sql.close();
});
test("Atlas field: route authentication, origin check, invalid payload and missing catalogue fail safely",async()=>{
 const {db,sql}=fixture();const env={DB:db,FUSION_DEMO_CODE:"synthetic-fixture-invite",FUSION_DEMO_EXPIRES:"2099-01-01T00:00:00Z"};const base="https://maple.example";
 const call=(path,body,cookie="",origin=base)=>worker.fetch(new Request(base+path,{method:body===undefined?"GET":"POST",headers:{Origin:origin,Cookie:cookie,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
 assert.equal((await call("/demo/field/search",{postcode:"SA11"})).status,401);
 const login=await call("/demo/login",{code:env.FUSION_DEMO_CODE});assert.equal(login.status,200);const cookie=login.headers.get("Set-Cookie").split(";")[0];
 assert.equal((await call("/demo/field/search",{postcode:"SA11"},cookie,"https://bad.example")).status,403);
 assert.equal((await call("/demo/field/search",[],cookie)).status,400);
 assert.equal((await call("/demo/field/decision",{companyNumber:"99999999",decision:"saved",revision:0},cookie)).status,400);
 assert.equal((await call("/demo/field/search",{postcode:"SA11"},cookie)).status,200);
 sql.exec("DELETE FROM atlas_catalogue_current");
 const unavailable=await call("/demo/field/search",{postcode:"SA11"},cookie);assert.equal(unavailable.status,503);assert.match((await unavailable.json()).error,/not been published/);
 assert.equal(sql.prepare("SELECT count(*) n FROM fusion_atlas_budget").get().n,0);sql.close();
});
