// Isolated local SQL proof of concept. NOT a production deployment or public API.
import {DatabaseSync} from "node:sqlite";
import {randomUUID} from "node:crypto";
import {COLLECTIONS,EMPTY,normalise,validateStateIntegrity} from "./validation.mjs";
import {normalize,getSearchTerms,matchesAllTerms} from "./atomic-search.mjs";
const required=new Set(["contacts","sites","equipment","opportunities"]);
const titleOf=(k,r)=>String(k==="companies"?(r.name||r.companyName||""):k==="equipment"?[r.make,r.model,r.serial].filter(Boolean).join(" "):r.title||r.name||r.subject||r.description||r.notes||"").slice(0,200);
const fields=["name","companyName","title","subject","description","notes","note","town","location","address","postcode","website","jobTitle","phone","email","make","model","serial","kind","stage","requirement","competitor","nextAction","decisionReason","incumbentSupplier","signalType"];
const textOf=(k,r)=>normalize([titleOf(k,r),...fields.map(f=>r[f])].filter(v=>typeof v==="string").join(" "));
const link=(k,r)=>k==="companies"?r.id:r.companyId||null;
const encode=JSON.stringify;
export class Conflict extends Error {}
export class SqlStore{
 constructor(path=":memory:"){
  this.db=new DatabaseSync(path);
  this.db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;");
  this.db.exec("CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK(id=1),version TEXT NOT NULL,extras TEXT NOT NULL); CREATE TABLE IF NOT EXISTS revisions(version TEXT PRIMARY KEY,created TEXT NOT NULL,inserted INTEGER NOT NULL,updated INTEGER NOT NULL,deleted INTEGER NOT NULL);");
  for(const k of COLLECTIONS){
   const relation=k==="companies"?"":", company_id TEXT "+(required.has(k)?"NOT NULL ":"")+"REFERENCES companies(id) DEFERRABLE INITIALLY DEFERRED";
   this.db.exec("CREATE TABLE IF NOT EXISTS "+k+"(id TEXT PRIMARY KEY,ord INTEGER NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))"+relation+"); CREATE INDEX IF NOT EXISTS "+k+"_ord ON "+k+"(ord);");
   if(k!=="companies")this.db.exec("CREATE INDEX IF NOT EXISTS "+k+"_company ON "+k+"(company_id);");
  }
  this.db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(collection UNINDEXED,record_id UNINDEXED,company_id UNINDEXED,title,content,tokenize='unicode61 remove_diacritics 2');");
 }
 read(){
  const m=this.db.prepare("SELECT version,extras FROM meta WHERE id=1").get();
  if(!m)return {state:structuredClone(EMPTY),version:null,exists:false};
  const state=JSON.parse(m.extras);
  for(const k of COLLECTIONS)state[k]=this.db.prepare("SELECT body FROM "+k+" ORDER BY ord,id").all().map(r=>JSON.parse(r.body));
  return {state,version:m.version,exists:true};
 }
 save(source,expected){
  const state=normalise(source);validateStateIntegrity(state);
  const d=this.db;
  d.exec("BEGIN IMMEDIATE");
  try{
   const m=d.prepare("SELECT version FROM meta WHERE id=1").get();
   if((m?.version??null)!==expected)throw new Conflict("CRM changed; reload before saving");
   const counts={inserted:0,updated:0,deleted:0,reordered:0};
   const old=new Map(COLLECTIONS.map(k=>[k,new Map(d.prepare("SELECT id,ord,body FROM "+k).all().map(r=>[r.id,r]))]));
   // Remove dependent rows before company rows; deferred foreign keys verify the final transaction.
   for(const k of [...COLLECTIONS].reverse()){
    const next=new Set(state[k].map(r=>r.id));
    const del=d.prepare("DELETE FROM "+k+" WHERE id=?");
    const unindex=d.prepare("DELETE FROM search_index WHERE collection=? AND record_id=?");
    for(const id of old.get(k).keys())if(!next.has(id)){unindex.run(k,id);del.run(id);counts.deleted++;}
   }
   const index=d.prepare("INSERT INTO search_index(collection,record_id,company_id,title,content) VALUES(?,?,?,?,?)");
   const unindex=d.prepare("DELETE FROM search_index WHERE collection=? AND record_id=?");
   for(const k of COLLECTIONS){
    const cols=k==="companies"?"id,ord,body":"id,ord,body,company_id";
    const values=k==="companies"?"?,?,?":"?,?,?,?";
    const update="ord=excluded.ord,body=excluded.body"+(k==="companies"?"":",company_id=excluded.company_id");
    const up=d.prepare("INSERT INTO "+k+"("+cols+") VALUES("+values+") ON CONFLICT(id) DO UPDATE SET "+update);
    const order=d.prepare("UPDATE "+k+" SET ord=? WHERE id=?");
    state[k].forEach((r,i)=>{
     const previous=old.get(k).get(r.id),body=encode(r);
     if(previous?.body===body){if(previous.ord!==i){order.run(i,r.id);counts.reordered++;}return;}
     const params=[r.id,i,body];if(k!=="companies")params.push(link(k,r));up.run(...params);
     unindex.run(k,r.id);index.run(k,r.id,link(k,r),normalize(titleOf(k,r)),textOf(k,r));
     counts[previous?"updated":"inserted"]++;
    });
   }
   const extras=Object.fromEntries(Object.entries(state).filter(([k])=>!COLLECTIONS.includes(k)));
   const version='"'+randomUUID()+'"';
   d.prepare("INSERT INTO meta(id,version,extras) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,extras=excluded.extras").run(version,encode(extras));
   d.prepare("INSERT INTO revisions VALUES(?,?,?,?,?)").run(version,new Date().toISOString(),counts.inserted,counts.updated,counts.deleted);
   d.exec("COMMIT");
   return {state,version,exists:true,counts};
  }catch(e){d.exec("ROLLBACK");throw e;}
 }
 search(query,limit=30){
  const terms=getSearchTerms(String(query??"").slice(0,200)).slice(0,12);
  if(!terms.length)return [];
  // Tokens consist only of Unicode letters and numbers. No raw query syntax or SQL is accepted.
  const expression=terms.map(t=>'"'+t+'"*').join(" AND ");
  const n=Math.max(1,Math.min(100,Number.isInteger(limit)?limit:30));
  const results=this.db.prepare("SELECT collection,record_id,company_id,bm25(search_index,0,0,0,4,1) AS rank FROM search_index WHERE search_index MATCH ? ORDER BY rank,collection,record_id LIMIT ?").all(expression,n*2);
  return results.flatMap(x=>{
   if(!COLLECTIONS.includes(x.collection))return [];
   const item=this.db.prepare("SELECT body FROM "+x.collection+" WHERE id=?").get(x.record_id);
   if(!item)return [];const r=JSON.parse(item.body);
   if(!matchesAllTerms(textOf(x.collection,r),terms))return [];
   return [{collection:x.collection,id:x.record_id,companyId:x.company_id,title:titleOf(x.collection,r),excerpt:String(r.notes||r.description||r.note||r.nextAction||"").slice(0,180)}];
  }).slice(0,n);
 }
 close(){this.db.close();}
}
