// Public, fixed fictional-data compatibility probe. Not the CRM or a production database.
import { DurableObject } from "cloudflare:workers";
const headers={"cache-control":"no-store","x-content-type-options":"nosniff"};
export class FsiProbe extends DurableObject {
 constructor(ctx,env){
  super(ctx,env);
  const sql=ctx.storage.sql;
  ctx.storage.transactionSync(()=>{
   sql.exec("CREATE TABLE IF NOT EXISTS probe (id INTEGER PRIMARY KEY, note TEXT NOT NULL)");
   sql.exec("CREATE VIRTUAL TABLE IF NOT EXISTS probe_fts USING fts5(note)");
   sql.exec("INSERT OR IGNORE INTO probe VALUES (1, 'Fictional forklift renewal')");
   if(!sql.exec("SELECT rowid FROM probe_fts WHERE rowid=1").toArray().length)sql.exec("INSERT INTO probe_fts(rowid,note) VALUES (1, 'Fictional forklift renewal')");
  });
 }
 async fetch(){
  const sql=this.ctx.storage.sql;
  const stored=sql.exec("SELECT note FROM probe WHERE id=1").one().note==="Fictional forklift renewal";
  const fts=sql.exec("SELECT rowid FROM probe_fts WHERE probe_fts MATCH ?", "renewal").toArray().some(x=>x.rowid===1);
  let rollback=false;
  try{this.ctx.storage.transactionSync(()=>{sql.exec("UPDATE probe SET note='Rollback sentinel' WHERE id=1");throw new Error("Rollback probe");});}catch{rollback=sql.exec("SELECT note FROM probe WHERE id=1").one().note==="Fictional forklift renewal";}
  const ok=stored&&fts&&rollback;
  return Response.json({service:"FSI Cloud connection probe",fictionalOnly:true,sqlite:stored,fts5:fts,transactionRollback:rollback,ok},{status:ok?200:503,headers});
 }
}
export default {async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(request.method!=="GET")return new Response("Method not allowed",{status:405,headers});
 if(path==="/health")return env.FSI_PROBE.get(env.FSI_PROBE.idFromName("fixed-fictional-probe")).fetch("https://probe.internal/health");
 if(path!=="/")return new Response("Not found",{status:404,headers});
 return new Response("FSI Cloud Pilot: connection test only. No customer records. Open /health to verify SQLite, search and transaction rollback.",{headers:{...headers,"content-type":"text/plain; charset=utf-8"}});
}};
