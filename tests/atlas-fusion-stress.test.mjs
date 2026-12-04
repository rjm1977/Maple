import test from "node:test";
import assert from "node:assert/strict";
import {validateFusion,fusionSearch,planFusionBookmark,planFusionDismiss,createFusionClient} from "../src/atlas-fusion.js";
import {createFusionHandler} from "../scripts/atlas-fusion-handler.mjs";
const row={id:"stress-site-1",name:"Fictional Works",category:"metal_fabrication",sector:"manufacturing",longitude:-3.8,latitude:51.65,sourceConfidence:.9,operatingStatus:"open",premisesVerified:false,buyingIntent:"Unknown",legalIdentityVerified:false,requiresHumanReview:true,researchStatus:"no_exact_name",suggestedCompanyNumber:null,district:"SA11",phone:"01632960444",domain:"example.com",website:"https://example.com/contact",site:"Fictional Works, SA11 1AA"};
const snapshot=(records=[row],date="2026-12-04")=>({format:"atlas-fusion-v1",source:"Overture Maps Places",retrievedDate:date,companySnapshotDate:date,bounds:[-4.06,51.55,-3.64,51.72],count:records.length,records});
const state={companies:[],contacts:[],activities:[],settings:{}};
test("ten thousand mapped sites: bounded result, deterministic ranking, no writes",()=>{
 const rows=Array.from({length:10000},(_,i)=>({...row,id:"stress-site-"+i,name:"Fictional "+i,district:i%2?"SA10":"SA11",phone:i%3?row.phone:""}));
 const t=performance.now(),data=validateFusion(snapshot(rows)),result=fusionSearch(data,state,null,{districts:["SA10","SA11"]});
 assert.equal(result.total,10000);assert.equal(result.rows.length,5);
 assert.deepEqual(result.rows.map(r=>r.id),fusionSearch(data,state,null,{districts:["SA10","SA11"]}).rows.map(r=>r.id));
 assert.deepEqual(state.settings,{});assert.ok(result.rows.every(r=>r.premisesVerified===false));
 console.log("ATLAS FUSION 10K STRESS "+JSON.stringify({records:rows.length,returned:result.rows.length,elapsedMs:Math.round(performance.now()-t)}));
});
test("duplicate IDs, malformed coordinates, stale legal match and contact hold",()=>{
 assert.throws(()=>validateFusion(snapshot([row,row])));
 assert.throws(()=>validateFusion(snapshot([{...row,latitude:NaN}])));
 const linked={...row,researchStatus:"name_district_sector_agree",suggestedCompanyNumber:"00000001"};
 const data=validateFusion(snapshot([linked]));
 const c={records:[{name:"Other name",companyNumber:"00000001"}],sourceDate:"2026-12-03"};
 const r=fusionSearch(data,state,c).rows[0];assert.equal(r.companyNumber,null);
 const s={...state,companies:[{id:"a",name:"Other name",companiesHouseNumber:"00000001"}],contacts:[{companyId:"a",marketingOptOut:true}]};
 assert.ok(fusionSearch(data,s,c).rows[0].hold);
});
test("concurrent load deduplicated; network outage and rollback retain current session data",async()=>{
 let calls=0,t=0,kind="ok";const client=createFusionClient(async()=>{calls++;if(kind==="offline")throw Error("offline");return new Response(JSON.stringify(kind==="old"?snapshot([row],"2026-12-03"):snapshot()));},()=>t);
 await Promise.all(Array.from({length:30},()=>client.load()));assert.equal(calls,1);assert.equal(client.get().count,1);
 t=600001;kind="offline";await client.load();assert.equal(client.failed(),true);assert.equal(client.get().retrievedDate,"2026-12-04");
 t+=60001;kind="old";await client.load();assert.equal(client.get().retrievedDate,"2026-12-04");
 const fresh=createFusionClient(async()=>{throw Error("offline")});await fresh.load();assert.equal(fresh.get(),null);assert.equal(fresh.failed(),true);
 console.log("ATLAS FUSION RECOVERY: 30 concurrent requests coalesced; session fallback works; fresh offline session has no mapped catalogue.");
});
test("bookmark limit and replay cannot overwrite existing saved sites",()=>{
 let s=state;for(let i=0;i<500;i++){const r={...row,id:"stress-site-"+i};s={...s,settings:{atlasSiteSaved:planFusionBookmark(s,r,"2026-12-04")}};}
 const existing=s.settings.atlasSiteSaved;assert.equal(Object.keys(existing).length,500);assert.equal(planFusionBookmark(s,{...row,id:"stress-site-1"},"later"),existing);
 assert.throws(()=>planFusionBookmark(s,{...row,id:"overflow-site"},"later"));assert.equal(Object.keys(existing).length,500);
});
test("separate source IDs with identical business name and location group into one result",()=>{
 const result=fusionSearch(validateFusion(snapshot([row,{...row,id:"stress-site-2"}])),state,null);
 assert.equal(result.total,1);assert.equal(result.rows[0].aliases.length,2);console.log("ATLAS FUSION DUPLICATE GROUP PASSED");
});
test("read only endpoint rejects writes and provider failure",async()=>{
 const invoke=async(h,method)=>{let body;const res={statusCode:0,setHeader(){},end(x){body=JSON.parse(x)}};await h({method},res);return {status:res.statusCode,body}};
 const handler=createFusionHandler(async()=>snapshot());assert.equal((await invoke(handler,"GET")).status,200);assert.equal((await invoke(handler,"PUT")).status,405);assert.equal((await invoke(createFusionHandler(async()=>{throw Error("offline")}),"GET")).status,503);
});

test("adversarial: corrupted refresh cannot destroy retained catalogue",async()=>{
 let t=0,mode="good",saved;const store={load:async()=>saved,save:async v=>{saved=v;}};
 const client=createFusionClient(async()=>new Response(JSON.stringify(mode==="good"?snapshot():{...snapshot(),records:[row,row],count:2})),()=>t,store);
 await client.load();t=600001;mode="corrupt";await client.load();assert.equal(client.get().count,1);assert.equal(saved.count,1);assert.equal(client.failed(),true);
});
test("adversarial: skipped and bookmarked aliases survive exact source ID replacement",()=>{
 const before=validateFusion(snapshot()),r=fusionSearch(before,state,null,{automatic:true}).rows[0];
 const saved=planFusionBookmark(state,r,"2026-12-04"),skipped=planFusionDismiss(state,r,"2026-12-04");
 const after=validateFusion(snapshot([{...row,id:"replacement-site-1"}]));
 for(const settings of [{atlasSiteSaved:saved},{atlasSiteDismissed:skipped}])assert.equal(fusionSearch(after,{...state,settings},null,{automatic:true}).total,0);
 assert.equal(fusionSearch(after,{...state,settings:{atlasSiteSaved:saved}},null,{fusionSiteId:row.id}).total,1);
});
test("diagnostic: slightly shifted map coordinates are not exact duplicates",()=>{
 const shifted={...row,id:"shifted-site-1",latitude:51.65001};
 const r=fusionSearch(validateFusion(snapshot([row,shifted])),state,null,{automatic:true});assert.equal(r.total,2);
 console.log("AUTOPILOT KNOWN GAP: same name and contact, ~1m coordinate difference, two results. Do not count as duplicate protection.");
});
test("diagnostic: complete contact information is not required for suggestions",()=>{
 const r=fusionSearch(validateFusion(snapshot([{...row,phone:"",domain:"",website:""}])),state,null,{automatic:true});
 assert.equal(r.total,1);assert.equal(r.rows[0].phone,"");assert.equal(r.rows[0].website,"");
 console.log("AUTOPILOT KNOWN GAP: address-only candidate can be recommended; no independently verified direct call.");
});
test("diagnostic: empty newer valid source can replace populated cached catalogue",async()=>{
 let t=0,empty=false;const c=createFusionClient(async()=>new Response(JSON.stringify(empty?snapshot([],"2026-12-05"):snapshot())),()=>t);
 await c.load();assert.equal(c.get().count,1);t=600001;empty=true;await c.load();assert.equal(c.get().count,0);
 console.log("AUTOPILOT KNOWN GAP: a structurally valid empty refresh replaces previously populated data.");
});
test("adversarial: no fabricated leads when everything has been researched",()=>{
 const data=validateFusion(snapshot()),r=fusionSearch(data,state,null,{automatic:true}).rows[0],settings={atlasSiteDismissed:planFusionDismiss(state,r,"2026-12-04")};
 assert.equal(fusionSearch(data,{...state,settings},null,{automatic:true}).total,0);
 assert.equal(fusionSearch(data,{...state,settings},null,{query:"Fictional"}).rows[0].dismissed,true);
});
