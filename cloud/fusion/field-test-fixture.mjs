// Disposable synthetic fixtures only.
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {pack} from "../../scripts/atlas_cloud_pack.mjs";
export function fixture(n=120){
 const sql=new DatabaseSync(":memory:");sql.exec("PRAGMA foreign_keys=ON");
 for(const name of ["schema.sql","migrations/0002_fusion_demo.sql","migrations/0003_atlas_postcode.sql","migrations/0004_atlas_catalogue.sql","migrations/0005_neural_cache.sql","migrations/0006_atlas_field_memory.sql","migrations/0008_catalogue_guards.sql","migrations/0010_resource_guard.sql"])sql.exec(readFileSync(new URL("./"+name,import.meta.url),"utf8"));
 const db={prepare(q){const stmt=sql.prepare(q),wrap=a=>({first:async()=>stmt.get(...a)||null,all:async()=>({results:stmt.all(...a)}),run:async()=>({meta:{changes:Number(stmt.run(...a).changes)}})});return {...wrap([]),bind:(...a)=>wrap(a)};}};
 db.batch=async statements=>{sql.exec("BEGIN");try{const results=[];for(const s of statements)results.push(await s.run());sql.exec("COMMIT");return results;}catch(e){sql.exec("ROLLBACK");throw e;}};
 const base=Array.from({length:n},(_,i)=>({companyNumber:String(i+1).padStart(8,"0"),name:"Synthetic Business "+(i+1),registeredOfficeDistrict:"SA11",sicCodes:["52101"],premisesVerified:false,buyingIntent:"Unknown"}));
 function publish(date,records=base){
  const data=pack({format:"fsi-atlas-v1",sourceDate:date,count:records.length,records},"onspd-2026-11-0123456789abcdef");
  sql.prepare("INSERT INTO atlas_catalogue_manifest(snapshot,source_date,territory_version,record_count,page_count,created_at) VALUES(?,?,?,?,?,?)").run(data.snapshot,date,data.territoryVersion,data.recordCount,data.pageCount,date);
  const add=sql.prepare("INSERT INTO atlas_catalogue_page(snapshot,district,page,record_count,digest,payload) VALUES(?,?,?,?,?,?)");
  for(const p of data.pages)add.run(data.snapshot,p.district,p.page,p.recordCount,p.digest,p.payload);
  sql.prepare("UPDATE atlas_catalogue_manifest SET status='ready' WHERE snapshot=?").run(data.snapshot);
  sql.prepare("INSERT INTO atlas_catalogue_current(id,snapshot) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot").run(data.snapshot);
  return data.snapshot;
 }
 const snapshot=publish("2026-12-01");return {sql,db,snapshot,base,publish};
}
