// Actual SQLite experiment with synthetic data only. Never imports real customer data,
// opens a cloud database or requests a secret. Not yet the production state adapter.
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {EMPTY,COLLECTIONS,validateStateIntegrity,validateFinancialChanges,recordCount} from "../src/api/state-contract.js";
const ddl=readFileSync(new URL("../cloud/fusion/lab/crm-records.sql",import.meta.url),"utf8");
const order=["companies","sites","contacts","equipment","opportunities","activities","tasks"];
const sha=s=>createHash("sha256").update(s).digest("hex");
const db=()=>{const d=new DatabaseSync(":memory:");d.exec(ddl);return d};
function tx(d,fn){d.exec("BEGIN");try{const result=fn();d.exec("COMMIT");return result}catch(e){d.exec("ROLLBACK");throw e}}
function insert(d,collection,row,revision=1){
 d.prepare("INSERT INTO crm_records(collection,id,company_id,site_id,opportunity_id,payload,revision) VALUES(?,?,?,?,?,?,?)").run(collection,row.id,row.companyId||null,row.siteId||null,row.opportunityId||null,JSON.stringify(row),revision);
}
function readState(d){
 const meta=d.prepare("SELECT * FROM crm_metadata WHERE id=1").get();
 if(!meta)throw Error("Metadata missing");
 const state={schemaVersion:meta.schema_version,settings:JSON.parse(meta.settings)};
 for(const c of COLLECTIONS)state[c]=d.prepare("SELECT payload FROM crm_records WHERE collection=? ORDER BY id").all(c).map(r=>JSON.parse(r.payload));
 validateStateIntegrity(state);return state;
}
function fromSnapshot(d,state){
 validateStateIntegrity(state);validateFinancialChanges(state,structuredClone(EMPTY));
 return tx(d,()=>{
  d.prepare("INSERT INTO crm_metadata VALUES(1,?,?)").run(state.schemaVersion,JSON.stringify(state.settings));
  for(const c of order)for(const row of state[c])insert(d,c,row);
  const result=readState(d);assert.equal(recordCount(result),recordCount(state));
  return result;
 });
}
function comparable(state){return {...state,...Object.fromEntries(COLLECTIONS.map(c=>[c,[...state[c]].sort((a,b)=>a.id.localeCompare(b.id))]))}}
function makeState(n){
 const s=structuredClone(EMPTY);
 for(let i=0;i<n;i++){
  const suffix=String(i).padStart(4,"0"),cid="c"+suffix,sid="s"+suffix,oid="o"+suffix;
  s.companies.push({id:cid,name:"Synthetic customer "+suffix});
  s.sites.push({id:sid,companyId:cid,name:"Fictional depot"});
  s.contacts.push({id:"p"+suffix,companyId:cid,siteId:sid,name:"Fictional role",isPrimary:true});
  s.equipment.push({id:"e"+suffix,companyId:cid,siteId:sid,model:"Synthetic forklift",serviceDueDate:"2027-01-01"});
  s.opportunities.push({id:oid,companyId:cid,siteId:sid,title:"Synthetic quote",stage:"Quoted",value:20000,quotedAt:"2026-12-01"});
  s.activities.push({id:"a"+suffix,companyId:cid,siteId:sid,opportunityId:oid,notes:"Synthetic sales conversation"});
  s.tasks.push({id:"t"+suffix,companyId:cid,siteId:sid,opportunityId:oid,title:"Synthetic follow-up",status:"open"});
 }return s;
}
function backup(d){
 const payload=JSON.stringify({format:"maple-crm-record-lab-v1",metadata:d.prepare("SELECT * FROM crm_metadata WHERE id=1").get(),records:d.prepare("SELECT collection,id,company_id,site_id,opportunity_id,payload,revision FROM crm_records ORDER BY collection,id").all()});
 return {payload,sha256:sha(payload)};
}
function restore(d,b){
 if(sha(b.payload)!==b.sha256)throw Error("Backup digest mismatch");
 const v=JSON.parse(b.payload);if(v.format!=="maple-crm-record-lab-v1")throw Error("Unsupported format");
 return tx(d,()=>{
  d.prepare("INSERT INTO crm_metadata VALUES(1,?,?)").run(v.metadata.schema_version,v.metadata.settings);
  for(const r of v.records)insert(d,r.collection,JSON.parse(r.payload),r.revision);
  readState(d);
  assert.equal(d.prepare("PRAGMA foreign_key_check").all().length,0);
  assert.equal(backup(d).sha256,b.sha256);
 });
}
const d=db(),restored=db(),tampered=db();const start=performance.now();
try{
 const s=makeState(1000),m=fromSnapshot(d,s);
 assert.deepEqual(comparable(m),comparable(s));
 assert.equal(recordCount(m),7000);
 const select="SELECT collection,id,payload FROM crm_records WHERE company_id=? ORDER BY collection,id";
 const plan=d.prepare("EXPLAIN QUERY PLAN "+select).all("c0500").map(r=>r.detail);
 assert.ok(plan.some(x=>x.includes("crm_by_company")&&x.includes("SEARCH")));
 assert.equal(d.prepare(select).all("c0500").length,6);
 const update=d.prepare("UPDATE crm_records SET payload=?,revision=revision+1 WHERE collection='tasks' AND id=? AND revision=?");
 const current=d.prepare("SELECT payload,revision FROM crm_records WHERE collection='tasks' AND id='t0500'").get();
 const next={...JSON.parse(current.payload),status:"completed"};
 assert.equal(Number(update.run(JSON.stringify(next),"t0500",current.revision).changes),1);
 assert.equal(Number(update.run(current.payload,"t0500",current.revision).changes),0);
 assert.equal(d.prepare("SELECT count(*) n FROM crm_records WHERE revision=2").get().n,1);
 const bad={id:"bad",companyId:"c0000",siteId:"s0001",title:"Wrong depot"};
 assert.throws(()=>tx(d,()=>insert(d,"tasks",bad)),/FOREIGN KEY/);
 assert.throws(()=>tx(d,()=>insert(d,"contacts",{id:"duplicate-primary",companyId:"c0000",isPrimary:true})),/UNIQUE/);
 assert.equal(d.prepare("SELECT count(*) n FROM crm_records").get().n,7000);
 const b=backup(d);
 restore(restored,b);
 assert.deepEqual(comparable(readState(restored)),comparable(readState(d)));
 assert.equal(restored.prepare("SELECT revision FROM crm_records WHERE collection='tasks' AND id='t0500'").get().revision,2);
 assert.throws(()=>restore(tampered,{...b,payload:b.payload.replace("Synthetic customer","Tampered customer")}),/digest mismatch/);
 assert.equal(tampered.prepare("SELECT count(*) n FROM crm_records").get().n,0);
 assert.equal(d.prepare("PRAGMA quick_check").get().quick_check,"ok");
 console.log("CRM_RECORD_LAB "+JSON.stringify({pass:true,customers:1000,records:7000,accountLookupRows:6,queryPlan:plan,singleRecordUpdate:1,staleUpdateRejected:true,crossAccountSiteRejected:true,duplicatePrimaryRejected:true,backupRoundTrip:true,tamperRejected:true,backupBytes:Buffer.byteLength(b.payload),elapsedMs:Math.round(performance.now()-start),limits:["Synthetic SQLite only","No production migration","No independent encrypted backup or live D1 quota test"]}));
}finally{d.close();restored.close();tampered.close()}
