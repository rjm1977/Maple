// Mandatory real PostgreSQL engine test (embedded WASM; not a remote database).
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {createLab,makeBackup} from "./relational-store.mjs";
import {searchMemory} from "../src/commercial-memory.js";
const temp=mkdtempSync(join(tmpdir(),"fsi-pg-lab-"));
let db,restored;
try{
 execFileSync("npm",["install","--prefix",temp,"--no-package-lock","--no-audit","--no-fund","--ignore-scripts","@electric-sql/pglite@0.3.14"],{stdio:"inherit",timeout:90000});
 const {PGlite}=await import(pathToFileURL(join(temp,"node_modules/@electric-sql/pglite/dist/index.js")).href);
 db=new PGlite();const lab=createLab(db);await lab.initialize();
 const s={schemaVersion:6,settings:{territory:"Test",custom:true},legacyField:{keep:"original"},companies:Array.from({length:1000},(_,i)=>({id:"c"+i,name:"Fictional Account "+i})),sites:Array.from({length:1000},(_,i)=>({id:"s"+i,companyId:"c"+i,name:"Depot "+i})),opportunities:Array.from({length:1000},(_,i)=>({id:"o"+i,companyId:"c"+i,siteId:"s"+i,title:"Electric truck requirement",stage:"Quoted",value:15000})),contacts:[],equipment:[],tasks:[],activities:Array.from({length:10000},(_,i)=>({id:"a"+i,companyId:"c"+Math.floor(i/10),siteId:"s"+Math.floor(i/10),opportunityId:"o"+Math.floor(i/10),notes:"Lithium quotation evidence reference "+i}))};
 let start=performance.now();const imported=await lab.importSnapshot("lab-original",s);console.log("FSI RELATIONAL IMPORT: 13,000 records in "+Math.round(performance.now()-start)+" ms");
 const round=await lab.read("lab-original");assert.deepEqual(round.state,s);assert.equal(imported.digest,makeBackup(round.state).digest);
 start=performance.now();const account=await lab.account("lab-original","c417");assert.equal(account.activities.length,10);assert.equal(account.opportunities.length,1);assert.equal(account.sites.length,1);assert.equal(account.activities[0].companyId,"c417");console.log("FSI RELATIONAL ACCOUNT QUERY: 10 activities in "+Math.round(performance.now()-start)+" ms");
 assert.equal(searchMemory(round.state,"lithium quotation",{companyId:"c417"}).total,10);
 const outcomes=await Promise.allSettled([lab.updateRecord("lab-original","activities","a4170",1,{...s.activities[4170],notes:"Updated evidence"}),lab.updateRecord("lab-original","activities","a4171",1,{...s.activities[4171],notes:"Conflicting evidence"})]);assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);assert.match(outcomes.find(x=>x.status==="rejected").reason.message,/Stale workspace version/);
 const after=await lab.read("lab-original");assert.equal(after.version,2);assert.equal(after.state.activities.filter(x=>x.notes==="Updated evidence"||x.notes==="Conflicting evidence").length,1);
 await assert.rejects(lab.updateRecord("lab-original","activities","a4170",2,{...s.activities[4170],siteId:"s418"}),/Invalid depot link/);
 await assert.rejects(lab.updateRecord("lab-original","opportunities","o417",2,{...s.opportunities[417],value:"1.001"}),/Invalid opportunity value/);
 assert.equal((await lab.read("lab-original")).version,2);
 // Test SQL itself, not just the JavaScript validator.
 await assert.rejects(db.transaction(tx=>tx.query("INSERT INTO fsi_lab.activities(workspace,id,ordinal,payload) VALUES($1,$2,10001,$3::jsonb)",["lab-original","bad",JSON.stringify({id:"bad",companyId:"c417",siteId:"s418"})])));
 assert.equal((await db.query("SELECT count(*)::integer AS n FROM fsi_lab.activities WHERE workspace=$1",["lab-original"])).rows[0].n,10000);
 const backup=await lab.exportBackup("lab-original");const tampered=structuredClone(backup);tampered.state.activities[0].notes="Tampered";await assert.rejects(lab.restore("lab-tampered",tampered),/checksum mismatch/);
 restored=new PGlite();const recovery=createLab(restored);await recovery.initialize();start=performance.now();await recovery.restore("lab-restored",backup);const recovered=await recovery.read("lab-restored");assert.deepEqual(recovered.state,after.state);assert.equal(makeBackup(recovered.state).digest,backup.digest);console.log("FSI RELATIONAL RESTORE: independent database, 13,000 records, matching checksum in "+Math.round(performance.now()-start)+" ms");
 await assert.rejects(recovery.restore("lab-restored",backup));assert.deepEqual((await recovery.read("lab-restored")).state,after.state);
 assert.equal((await db.query("SELECT count(*)::integer AS n FROM fsi_lab.audit WHERE workspace=$1",["lab-original"])).rows[0].n,2);
 console.log("FSI RELATIONAL LAB PASSED: actual PostgreSQL engine, relational constraints, indexed account reads, atomic optimistic update, rollback, audit, tamper rejection and independent restore. No live database or customer data.");
}finally{if(restored)await restored.close();if(db)await db.close();rmSync(temp,{recursive:true,force:true});}
