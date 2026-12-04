// Exercises actual server and database using fictional fixtures; no public listener.
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {createDemo} from "./atlas-demo-server.mjs";
const {PGlite}=await import(pathToFileURL(join(process.env.DEMO_TEST_DEPS,"node_modules/@electric-sql/pglite/dist/index.js")).href);
const temp=await mkdtemp(join(tmpdir(),"atlas-demo-smoke-")),db=new PGlite(join(temp,"db"));
let s;
try{
 const date=new Date().toISOString().slice(0,10),row={id:"demo-fixture-1",name:"Fictional Demo Works",category:"metal_fabrication",sector:"manufacturing",longitude:-3.8,latitude:51.65,sourceConfidence:.9,operatingStatus:"open",premisesVerified:false,buyingIntent:"Unknown",legalIdentityVerified:false,requiresHumanReview:true,researchStatus:"no_exact_name",suggestedCompanyNumber:null,district:"SA11",phone:"01632960444",domain:"example.com",website:"",site:"Fictional Works, SA11 1AA"};
 const demo=await createDemo({driver:db,catalogue:async()=>{throw Error("not supplied")},fusion:async()=>({format:"atlas-fusion-v1",source:"Overture Maps Places",retrievedDate:date,companySnapshotDate:"1970-01-01",bounds:[-4.06,51.55,-3.64,51.72],count:1,records:[row]})});s=demo.server;
 await new Promise(r=>s.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+s.address().port;
 const landing=await fetch(base,{redirect:"manual"});assert.equal(landing.status,302);assert.equal(landing.headers.get("location"),"/?start=atlas");assert.equal((await fetch(base)).status,200);assert.equal((await fetch(base+"/crm.js")).status,200);
 assert.equal((await fetch(base+"/api/atlas-catalogue")).status,503);
 const data=await(await fetch(base+"/api/atlas-fusion")).json();assert.equal(data.records[0].id,row.id);
 const state=await(await fetch(base+"/api/state")).json();assert.equal(state.state.companies.length,0);
 const payload=JSON.stringify({version:state.version,state:{...state.state,settings:{...state.state.settings,atlasSiteSaved:{[row.id]:{id:row.id,name:row.name}}}}});
 assert.equal((await fetch(base+"/api/state",{method:"PUT",headers:{"Content-Type":"application/json",Origin:"https://untrusted.example"},body:payload})).status,403);
 assert.equal((await fetch(base+"/api/state",{method:"PUT",headers:{"Content-Type":"application/json",Origin:base},body:payload})).status,200);
 const saved=await(await fetch(base+"/api/state")).json();assert.equal(saved.state.settings.atlasSiteSaved[row.id].id,row.id);
 assert.equal((await fetch(base+"/api/atlas-fusion",{method:"POST",body:"{}"})).status,405);
 assert.equal((await fetch(base+"/api/atlas-intelligence",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({profiles:["25110"]})})).status,503);
 console.log("ATLAS PRIVATE DEMO SMOKE PASSED: isolated SQL state, mapped data, missing legal source, no configured AI, cross-origin write rejection, private loopback.");
}finally{if(s)await new Promise(r=>s.close(r));await db.close();await rm(temp,{recursive:true,force:true});}
