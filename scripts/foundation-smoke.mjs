import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {openStore} from "../foundation/store.mjs";
import {demoState} from "../foundation/demo-seed.mjs";
import {radar} from "../src/radar.js";
const dir=mkdtempSync(join(tmpdir(),"fsi-foundation-test-")),file=join(dir,"pilot.sqlite");
let a,b;
try{
 a=openStore(file);const original=demoState(),initial=a.write(original,null);
 assert.deepEqual(initial.state,original);assert.equal(radar(initial.state,new Date().toISOString().slice(0,10)).length,3);
 b=openStore(file);assert.deepEqual(b.read().state,original);
 const next=structuredClone(original),c=next.companies[0];c.name+=" updated";
 const change=a.write(next,initial.version);assert.deepEqual(change.changes,{inserted:0,updated:1,deleted:0});
 assert.throws(()=>b.write(original,initial.version),e=>e.status===409);
 assert.deepEqual(b.read().state,next);
 const invalid=structuredClone(next);invalid.contacts[0].companyId="missing";
 assert.throws(()=>a.write(invalid,change.version),e=>e.status===400);
 const invalidDeal=structuredClone(next);invalidDeal.tasks[0].opportunityId="lost-valley";
 assert.throws(()=>a.write(invalidDeal,change.version),e=>e.status===400);
 assert.deepEqual(a.read().state,next);assert.equal(a.audit().length,2);
 const unchanged=a.write(next,change.version);assert.equal(unchanged.version,change.version);assert.deepEqual(unchanged.changes,{inserted:0,updated:0,deleted:0});
 const call=structuredClone(next);call.tasks[0].status="completed";call.activities.unshift({id:"new-call",companyId:c.id,opportunityId:"deal-atlas",type:"call",description:"Fictional decision discussed"});call.tasks.unshift({id:"new-action",companyId:c.id,opportunityId:"deal-atlas",sourceActivityId:"new-call",title:"Follow up",status:"open",dueDate:"2026-12-03"});
 const saved=a.write(call,change.version);assert.deepEqual(saved.changes,{inserted:2,updated:1,deleted:0});assert.deepEqual(saved.state,call);assert.equal(a.account(c.id).activities.length,1);
 a.close();a=null;b.close();b=null;a=openStore(file);assert.deepEqual(a.read().state,call);
 const restore=openStore(join(dir,"restore.sqlite"));try{restore.write(a.read().state,null);assert.deepEqual(restore.read().state,call)}finally{restore.close()}
 const big=structuredClone(call);for(let i=0;i<1000;i++)big.tasks.push({id:"task-"+i,companyId:c.id,status:"open",title:"Fictional action "+i});a.write(big,saved.version);const v=a.read();big.tasks.at(-1).status="completed";const one=a.write(big,v.version);assert.deepEqual(one.changes,{inserted:0,updated:1,deleted:0});assert.equal(a.read().state.tasks.length,1002);
 console.log("PASS exact round trip, three Radar signals, 1-row update, concurrent stale edit rejection, invalid company/deal links, unchanged save, atomic call+follow-up, reopen, export/restore, 1000-task selective write");
}finally{a?.close();b?.close();rmSync(dir,{recursive:true,force:true})}
