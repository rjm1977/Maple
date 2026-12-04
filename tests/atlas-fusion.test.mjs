import test from "node:test";import assert from "node:assert/strict";import {validateFusion,fusionSearch,planFusionBookmark,planFusionDismiss,createFusionClient} from "../src/atlas-fusion.js";import {atlasOneQuery} from "../src/atlas-one.js";
const row={id:"fixture-site-1",name:"Fictional Works",category:"metal_fabrication",sector:"manufacturing",longitude:-3.8,latitude:51.65,sourceConfidence:.9,operatingStatus:"open",premisesVerified:false,buyingIntent:"Unknown",legalIdentityVerified:false,requiresHumanReview:true,researchStatus:"no_exact_name",suggestedCompanyNumber:null,district:"SA11",phone:"01632960444",domain:"example.com",website:"",site:"Fictional Works, SA11 1AA"};
const raw={format:"atlas-fusion-v1",source:"Overture Maps Places",retrievedDate:"2026-12-04",companySnapshotDate:"2026-12-04",bounds:[-4.06,51.55,-3.64,51.72],count:1,records:[row]};
const state={companies:[],contacts:[],activities:[],settings:{}};
test("site contact evidence survives absent legal identity and company catalogue",()=>{const data=validateFusion(raw),r=fusionSearch(data,state,null,atlasOneQuery("manufacturers in Neath"));assert.equal(r.total,1);assert.equal(r.rows[0].companyNumber,null);assert.equal(r.rows[0].phone,row.phone);assert.equal(r.rows[0].domain,row.domain);assert.equal(r.rows[0].premisesVerified,false);});
test("same-name contact hold and unknown area protected",()=>{const data=validateFusion(raw),s={...state,companies:[{id:"c",name:row.name,doNotContact:true}]};assert.ok(fusionSearch(data,s,null,{}).rows[0].hold);assert.equal(fusionSearch(data,state,null,atlasOneQuery("find manufacturers near me")).total,0);assert.throws(()=>planFusionBookmark(s,fusionSearch(data,s,null,{}).rows[0],"2026-12-04"));});
test("unsafe link, conflicting domain and invalid site dropped",()=>{const d=validateFusion({...raw,records:[{...row,website:"https://other.example",phone:"07123456789",site:"Other SA1 1AA"}]});assert.equal(d.records[0].website,"");assert.equal(d.records[0].phone,"");assert.equal(d.records[0].site,"");});
test("save bookmark idempotent without creating a company or task",()=>{const r=fusionSearch(validateFusion(raw),state,null,{}).rows[0],saved=planFusionBookmark(state,r,"2026-12-04");assert.equal(saved[row.id].id,row.id);assert.equal(planFusionBookmark({...state,settings:{atlasSiteSaved:saved}},r,"later"),saved);assert.equal(state.companies.length,0);});

test("saved site can reopen by exact place ID and suggested legal number enforces hold even without company catalogue",()=>{const linked={...row,researchStatus:"name_district_sector_agree",suggestedCompanyNumber:"00000001"};const data=validateFusion({...raw,records:[linked]});assert.equal(fusionSearch(data,state,null,{fusionSiteId:"other"}).total,0);assert.equal(fusionSearch(data,state,null,{fusionSiteId:row.id}).total,1);const s={...state,companies:[{id:"c",name:"Different registered name",companiesHouseNumber:"00000001",doNotContact:true}]};assert.ok(fusionSearch(data,s,null,{}).rows[0].hold);});

test("autopilot omits known, saved, dismissed and held sites, and groups exact duplicates",()=>{
 const records=[row,{...row,id:"fixture-site-2"},{...row,id:"fixture-site-3",name:"Known Works"},{...row,id:"fixture-site-4",name:"Skipped Works"},{...row,id:"fixture-site-5",name:"Saved Works"},{...row,id:"fixture-site-6",name:"Held Works"},{...row,id:"fixture-site-7",name:"Other branch",latitude:51.66}];
 const data=validateFusion({...raw,count:records.length,records}),base={...state,companies:[{id:"a",name:"Known Works"},{id:"b",name:"Held Works",doNotContact:true}]};
 const saved=planFusionBookmark(base,fusionSearch(data,base,null,{query:"Saved Works"}).rows[0],"2026-12-04");
 const dismissed=planFusionDismiss(base,fusionSearch(data,base,null,{query:"Skipped Works"}).rows[0],"2026-12-04");
 const s={...base,settings:{atlasSiteSaved:saved,atlasSiteDismissed:dismissed}},r=fusionSearch(data,s,null,{automatic:true});
 assert.deepEqual(r.rows.map(x=>x.name).sort(),["Fictional Works","Other branch"]);assert.equal(r.rows.find(x=>x.name===row.name).aliases.length,2);
 assert.equal(fusionSearch(data,s,null,{query:"Saved Works"}).rows[0].saved,true);
});
test("conflicting duplicate cannot bypass hold when reopening alias",()=>{const records=[row,{...row,id:"fixture-site-2",phone:"01632960445"}],d=validateFusion({...raw,count:2,records});assert.equal(fusionSearch(d,state,null,{automatic:true}).total,0);assert.match(fusionSearch(d,state,null,{fusionSiteId:"fixture-site-2"}).rows[0].hold,/Conflicting/);});
test("persisted public site catalogue restores in a fresh client when network unavailable",async()=>{let saved;const store={load:async()=>saved,save:async v=>{saved=v;}};const c=createFusionClient(async()=>new Response(JSON.stringify(raw)),()=>0,store);await c.load();assert.equal(c.source(),"shared");const fresh=createFusionClient(async()=>{throw Error("offline");},()=>0,store);await fresh.load();assert.equal(fresh.get().count,1);assert.equal(fresh.source(),"local");assert.match(fresh.warning(),/saved mapped sites/);});

test("postcode-first: exact listed postcode takes precedence without invented distance",()=>{
 const records=[{...row,id:"fixture-site-1",name:"A Other District Site",site:"Other Works, SA11 2BB",website:"https://example.com"}, {...row,id:"fixture-site-2",name:"Z Exact Site",domain:"",website:"",site:"Exact Works, SA11 1AA"}];
 const d=validateFusion({...raw,count:2,records}),q=atlasOneQuery("sa111aa"),r=fusionSearch(d,state,null,q);
 assert.equal(r.total,2);assert.equal(r.rows[0].name,"Z Exact Site");assert.equal(r.rows[0].exactPostcode,true);assert.equal(r.rows[1].exactPostcode,false);assert.equal(r.rows[0].distance,undefined);
 assert.equal(fusionSearch(d,state,null,atlasOneQuery("SW1A1AA")).total,0);
});
