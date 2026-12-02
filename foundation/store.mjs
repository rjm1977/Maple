// FSI relational storage pilot. Node 24 built-in SQLite; no service or npm dependency.
// Influenced by Atomic CRM's indexed foreign-key schema and activity_log view;
// independently implemented for FSI's UUID and legacy record format.
import {DatabaseSync} from "node:sqlite";
import {randomUUID} from "node:crypto";
export const collections=["companies","contacts","sites","equipment","opportunities","tasks","activities"];
const required=new Set(["contacts","sites","equipment","opportunities"]);
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const json=JSON.stringify;
export class FoundationError extends Error{constructor(status,message){super(message);this.status=status;}}
const bad=message=>{throw new FoundationError(400,message);};
export function validate(snapshot){
 if(!obj(snapshot)||snapshot.schemaVersion!==6||!obj(snapshot.settings))bad("Invalid snapshot");
 const ids=new Set();
 for(const k of collections){
  const seen=new Set();if(!Array.isArray(snapshot[k]))bad("Missing collection "+k);
  for(const r of snapshot[k]){
   if(!obj(r)||typeof r.id!=="string"||!r.id.trim()||r.id.length>180||seen.has(r.id))bad("Invalid or duplicate ID in "+k);
   seen.add(r.id);if(k==="companies")ids.add(r.id);
   if(k!=="companies"&&(required.has(k)||r.companyId!=null&&r.companyId!=="")&&!ids.has(r.companyId))bad("Missing company in "+k);
   if(k==="opportunities")for(const field of ["value","quotedValue","grossProfit","probability","quantity","quoteValidity","bookedValue"]){
    const v=r[field];if(v==null||v==="")continue;
    if(!["string","number"].includes(typeof v)||!String(v).trim()||!Number.isFinite(Number(v))||Number(v)<0||field==="probability"&&Number(v)>100||["quantity","quoteValidity"].includes(field)&&!Number.isInteger(Number(v)))bad("Invalid opportunity "+field);
   }
  }
 }
 const primary=new Set();for(const r of snapshot.contacts)if(r.isPrimary){if(primary.has(r.companyId))bad("Duplicate primary contact");primary.add(r.companyId);}
 const deals=new Map(snapshot.opportunities.map(r=>[r.id,r.companyId]));
 const activities=new Map(snapshot.activities.map(r=>[r.id,r.companyId]));
 for(const k of ["tasks","activities"])for(const r of snapshot[k]){
  if(r.opportunityId&&deals.get(r.opportunityId)!==r.companyId)bad("Invalid opportunity link in "+k);
  if(r.sourceActivityId&&activities.get(r.sourceActivityId)!==r.companyId)bad("Invalid activity link in "+k);
 }
}
export function openStore(file=":memory:"){
 const db=new DatabaseSync(file);db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;");
 db.exec("CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), version TEXT NOT NULL, extras TEXT NOT NULL CHECK(json_valid(extras)), ordering TEXT NOT NULL CHECK(json_valid(ordering))); CREATE TABLE IF NOT EXISTS audit (seq INTEGER PRIMARY KEY, version TEXT NOT NULL, previous_version TEXT, recorded_at TEXT NOT NULL, changes TEXT NOT NULL CHECK(json_valid(changes)));");
 for(const k of collections){
  const link=k==="companies"?"":", company_id TEXT "+(required.has(k)?"NOT NULL ":"")+"REFERENCES companies(id) DEFERRABLE INITIALLY DEFERRED";
  db.exec("CREATE TABLE IF NOT EXISTS "+k+" (id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload))"+link+", CHECK(json_extract(payload,'$.id')=id))");
  if(k!=="companies")db.exec("CREATE INDEX IF NOT EXISTS "+k+"_company ON "+k+"(company_id)");
 }
 db.exec("CREATE INDEX IF NOT EXISTS tasks_due ON tasks(json_extract(payload,'$.dueDate')); CREATE INDEX IF NOT EXISTS deals_stage ON opportunities(json_extract(payload,'$.stage')); CREATE INDEX IF NOT EXISTS activities_date ON activities(json_extract(payload,'$.createdAt'));");
 // Atomic CRM-style unified activity view: adapted to FSI's activity table and existing metadata.
 db.exec("CREATE VIEW IF NOT EXISTS activity_log AS SELECT 'company.'||id||'.created' AS id,'company.created' AS type,json_extract(payload,'$.createdAt') AS date,id AS company_id,payload FROM companies UNION ALL SELECT 'activity.'||id,COALESCE(json_extract(payload,'$.type'),'activity'),json_extract(payload,'$.createdAt'),company_id,payload FROM activities");
 db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS commercial_memory USING fts5(record_id UNINDEXED, collection UNINDEXED, company_id UNINDEXED, title, body, tokenize='unicode61 remove_diacritics 2')");
 const removeMemory=db.prepare("DELETE FROM commercial_memory WHERE collection=? AND record_id=?");
 const addMemory=db.prepare("INSERT INTO commercial_memory(record_id,collection,company_id,title,body) VALUES(?,?,?,?,?)");
 function indexRecord(k,r){removeMemory.run(k,r.id);const title=String(r.title||r.name||r.companyName||r.model||r.description||k).slice(0,220),body=Object.entries(r).filter(([key,v])=>!/(^id$|Id$|email|phone|url|latitude|longitude)/i.test(key)&&typeof v==="string").map(([,v])=>v).join(" ").slice(0,16000);addMemory.run(r.id,k,k==="companies"?r.id:r.companyId||"",title,body);}
 function rebuildMemory(){db.exec("BEGIN IMMEDIATE");try{db.exec("DELETE FROM commercial_memory");for(const k of collections)for(const row of db.prepare("SELECT payload FROM "+k).all())indexRecord(k,JSON.parse(row.payload));db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}}
 function search(query){const terms=String(query||"").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];const stop=new Set(["who","which","find","with","their","the","for","and","a","of","in","to","customers","customer","companies","company","have","has","are","is"]);const expanded=terms.filter(w=>!stop.has(w)).slice(0,12).map(w=>(Object.assign(Object.create(null),{unhappy:'("unhappy" OR "dissatisfaction" OR "slow" OR "breakdown" OR "complaint")',supplier:'("supplier" OR "incumbent")',renewal:'("renewal" OR "contract" OR "expiry")',diesel:'"diesel"',replacement:'("replacement" OR "replacing" OR "replace")'})[w]||'"'+w+'"*'));if(!expanded.length)return [];return db.prepare("SELECT record_id AS id,collection,company_id AS companyId,title,snippet(commercial_memory,4,'[',']',' … ',24) AS extract FROM commercial_memory WHERE commercial_memory MATCH ? ORDER BY bm25(commercial_memory) LIMIT 40").all(expanded.join(" AND "));}
 const metadata=()=>db.prepare("SELECT version,extras,ordering FROM workspace WHERE id=1").get();
 function readInternal(){
  const m=metadata();if(!m)return {state:null,version:null,exists:false};
  const state=JSON.parse(m.extras),ordering=JSON.parse(m.ordering);
  for(const k of collections){const byId=new Map(db.prepare("SELECT id,payload FROM "+k).all().map(r=>[r.id,JSON.parse(r.payload)]));state[k]=ordering[k].map(id=>{if(!byId.has(id))throw Error("Corrupt order: "+k);return byId.get(id);});if(byId.size!==state[k].length)throw Error("Corrupt count: "+k);}
  return {state,version:m.version,exists:true};
 }
 function read(){db.exec("BEGIN");try{const r=readInternal();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}
 function write(snapshot,expectedVersion){
  validate(snapshot);
  db.exec("BEGIN IMMEDIATE");
  try{
   const current=metadata();if((current?.version??null)!==expectedVersion)throw new FoundationError(409,"CRM changed; reload before saving.");
   const changes={inserted:0,updated:0,deleted:0},ordering={},extras=Object.fromEntries(Object.entries(snapshot).filter(([k])=>!collections.includes(k)));
   for(const k of collections){
    const existing=new Map(db.prepare("SELECT id,payload FROM "+k).all().map(r=>[r.id,r.payload]));
    ordering[k]=snapshot[k].map(r=>r.id);
    const upsert=k==="companies"?db.prepare("INSERT INTO companies(id,payload) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload"):db.prepare("INSERT INTO "+k+"(id,payload,company_id) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, company_id=excluded.company_id");
    for(const r of snapshot[k]){
     const payload=json(r),old=existing.get(r.id);
     if(old!==payload){const args=k==="companies"?[r.id,payload]:[r.id,payload,r.companyId||null];upsert.run(...args);indexRecord(k,r);changes[old===undefined?"inserted":"updated"]++;}
     existing.delete(r.id);
    }
    const remove=db.prepare("DELETE FROM "+k+" WHERE id=?");for(const id of existing.keys()){remove.run(id);removeMemory.run(k,id);changes.deleted++;}
   }
   if(current&&changes.inserted+changes.updated+changes.deleted===0&&current.extras===json(extras)&&current.ordering===json(ordering)){const r=readInternal();db.exec("COMMIT");return {...r,changes};}
   const version=randomUUID();
   db.prepare("INSERT INTO workspace(id,version,extras,ordering) VALUES (1,?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,extras=excluded.extras,ordering=excluded.ordering").run(version,json(extras),json(ordering));
   db.prepare("INSERT INTO audit(version,previous_version,recorded_at,changes) VALUES (?,?,?,?)").run(version,current?.version??null,new Date().toISOString(),json(changes));
   const saved=readInternal();db.exec("COMMIT");return {...saved,changes};
  }catch(e){db.exec("ROLLBACK");throw e;}
 }
 function account(id){const r=db.prepare("SELECT payload FROM companies WHERE id=?").get(id);if(!r)return null;return {company:JSON.parse(r.payload),...Object.fromEntries(collections.slice(1).map(k=>[k,db.prepare("SELECT payload FROM "+k+" WHERE company_id=?").all(id).map(x=>JSON.parse(x.payload))]))};}
 function audit(){return db.prepare("SELECT seq,version,previous_version,recorded_at,changes FROM audit ORDER BY seq").all().map(r=>({...r,changes:JSON.parse(r.changes)}));}
 if(metadata()&&!db.prepare("SELECT 1 FROM commercial_memory LIMIT 1").get())rebuildMemory();
 return {read,write,account,audit,search,close:()=>db.close()};
}
