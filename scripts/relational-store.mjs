// Isolated relational migration laboratory. NOT wired to a public API or live Blob.
import {createHash} from "node:crypto";
import {COLLECTIONS,normalise,validateStateIntegrity,validateFinancialChanges} from "../src/api/state-contract.js";
const schema="fsi_lab";
const table=k=>{if(!COLLECTIONS.includes(k))throw Error("Unknown collection");return schema+"."+k;};
const workspaceId=id=>{if(typeof id!=="string"||!/^lab-[a-z0-9-]{1,80}$/.test(id))throw Error("Only isolated lab workspaces are allowed");return id;};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const digest=x=>createHash("sha256").update(JSON.stringify(canonical(x))).digest("hex");
const validate=s=>{const n=normalise(s);validateStateIntegrity(n);return n;};
const metaOf=s=>Object.fromEntries(Object.entries(s).filter(([k])=>!COLLECTIONS.includes(k)));
const fk=(cols,target,refs)=>"FOREIGN KEY ("+cols+") REFERENCES "+schema+"."+target+" ("+refs+") DEFERRABLE INITIALLY DEFERRED";
export function schemaSql(){
 const ddl=["CREATE SCHEMA IF NOT EXISTS "+schema,
 "CREATE TABLE IF NOT EXISTS "+schema+".workspaces (id text PRIMARY KEY, version integer NOT NULL CHECK (version>=1), metadata jsonb NOT NULL)",
 "CREATE TABLE IF NOT EXISTS "+schema+".audit (workspace text NOT NULL REFERENCES "+schema+".workspaces(id), version integer NOT NULL, operation text NOT NULL, collection text, record_id text, digest text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(workspace,version))"];
 // Create referenced tables before referencing tables; deferred checks defer row constraints, not DDL resolution.
 for(const k of ["companies","sites","opportunities","contacts","equipment","tasks","activities"]){
  const linked=k!=="companies",site=linked&&k!=="sites",deal=k==="tasks"||k==="activities";
  const cols=["workspace text NOT NULL REFERENCES "+schema+".workspaces(id)","id text NOT NULL CHECK (length(btrim(id))>0)","ordinal integer NOT NULL CHECK (ordinal>=0)","payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND payload ? 'id' AND jsonb_typeof(payload->'id')='string' AND payload->>'id'=id)","PRIMARY KEY(workspace,id)","UNIQUE(workspace,ordinal)"];
  if(linked){cols.push("company_id text GENERATED ALWAYS AS (nullif(payload->>'companyId','')) STORED",fk("workspace,company_id","companies","workspace,id"));if(!deal)cols.push("CHECK(company_id IS NOT NULL)");}
  if(k==="sites"||k==="opportunities")cols.push("UNIQUE(workspace,id,company_id)");
  if(site)cols.push("site_id text GENERATED ALWAYS AS (nullif(payload->>'siteId','')) STORED","CHECK(site_id IS NULL OR company_id IS NOT NULL)",fk("workspace,site_id,company_id","sites","workspace,id,company_id"));
  if(deal)cols.push("opportunity_id text GENERATED ALWAYS AS (nullif(payload->>'opportunityId','')) STORED","CHECK(opportunity_id IS NULL OR company_id IS NOT NULL)",fk("workspace,opportunity_id,company_id","opportunities","workspace,id,company_id"));
  ddl.push("CREATE TABLE IF NOT EXISTS "+table(k)+" ("+cols.join(",")+")");
  if(linked)ddl.push("CREATE INDEX IF NOT EXISTS "+k+"_company ON "+table(k)+" (workspace,company_id)");
  if(site)ddl.push("CREATE INDEX IF NOT EXISTS "+k+"_site ON "+table(k)+" (workspace,site_id)");
  if(deal)ddl.push("CREATE INDEX IF NOT EXISTS "+k+"_opportunity ON "+table(k)+" (workspace,opportunity_id)");
 }
 ddl.push("CREATE UNIQUE INDEX IF NOT EXISTS contacts_one_primary ON "+table("contacts")+" (workspace,company_id) WHERE payload->'isPrimary'='true'::jsonb");
 ddl.push("CREATE INDEX IF NOT EXISTS tasks_due ON "+table("tasks")+" (workspace,(payload->>'dueDate'))","CREATE INDEX IF NOT EXISTS fleet_renewal ON "+table("equipment")+" (workspace,(payload->>'contractEndDate'))","CREATE INDEX IF NOT EXISTS deals_stage ON "+table("opportunities")+" (workspace,(payload->>'stage'))");
 return ddl.join(";\n")+";";
}
// Query/transaction interface works with the embedded test engine and a dedicated pg pool.
// No credentials, external connections, or automatic migrations in application code.
export function pgDriver(pool){return {query:(sql,args)=>pool.query(sql,args),async transaction(fn){const client=await pool.connect();try{await client.query("BEGIN");const result=await fn(client);await client.query("COMMIT");return result;}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}}};}
async function readLocked(tx,id){
 const w=(await tx.query("SELECT version,metadata FROM "+schema+".workspaces WHERE id=$1 FOR UPDATE",[id])).rows[0];
 if(!w)throw Error("Workspace missing");
 const state={...w.metadata};
 for(const k of COLLECTIONS)state[k]=(await tx.query("SELECT payload FROM "+table(k)+" WHERE workspace=$1 ORDER BY ordinal",[id])).rows.map(r=>r.payload);
 validateStateIntegrity(state);return {version:w.version,state};
}
async function audit(tx,id,version,operation,collection,record,hash){await tx.query("INSERT INTO "+schema+".audit(workspace,version,operation,collection,record_id,digest) VALUES($1,$2,$3,$4,$5,$6)",[id,version,operation,collection,record,hash]);}
export function makeBackup(state){const s=validate(state);return {format:"fsi-relational-backup-v1",digest:digest(s),state:structuredClone(s)};}
export function verifyBackup(b){if(b?.format!=="fsi-relational-backup-v1"||typeof b.digest!=="string"||digest(b.state)!==b.digest)throw Error("Backup checksum mismatch");return validate(b.state);}
export function createLab(driver){return {
 async initialize(){for(const sql of schemaSql().split(";").map(s=>s.trim()).filter(Boolean))await driver.query(sql);},
 async importSnapshot(id,raw){workspaceId(id);const s=validate(raw);return driver.transaction(async tx=>{
  await tx.query("INSERT INTO "+schema+".workspaces(id,version,metadata) VALUES($1,1,$2::jsonb)",[id,JSON.stringify(metaOf(s))]);
  for(const k of COLLECTIONS){for(let i=0;i<s[k].length;i+=500){
   const batch=s[k].slice(i,i+500);
   await tx.query("INSERT INTO "+table(k)+"(workspace,id,ordinal,payload) SELECT $1, item->>'id', ($2::integer + n - 1)::integer, item FROM jsonb_array_elements($3::jsonb) WITH ORDINALITY AS r(item,n)",[id,i,JSON.stringify(batch)]);
  }}
  await audit(tx,id,1,"import",null,null,digest(s));return {version:1,digest:digest(s)};
 });},
 async read(id){workspaceId(id);return driver.transaction(tx=>readLocked(tx,id));},
 async account(id,company){workspaceId(id);return driver.transaction(async tx=>{
  const w=(await tx.query("SELECT version FROM "+schema+".workspaces WHERE id=$1 FOR UPDATE",[id])).rows[0];if(!w)throw Error("Workspace missing");
  const c=(await tx.query("SELECT payload FROM "+table("companies")+" WHERE workspace=$1 AND id=$2",[id,company])).rows[0];if(!c)return null;
  const result={company:c.payload,version:w.version};for(const k of COLLECTIONS.filter(k=>k!=="companies"))result[k]=(await tx.query("SELECT payload FROM "+table(k)+" WHERE workspace=$1 AND company_id=$2 ORDER BY ordinal",[id,company])).rows.map(r=>r.payload);return result;
 });},
 async updateRecord(id,k,recordId,expectedVersion,replacement){workspaceId(id);table(k);
  if(replacement?.id!==recordId)throw Error("Record ID cannot change");
  return driver.transaction(async tx=>{
   const current=await readLocked(tx,id);if(current.version!==expectedVersion)throw Error("Stale workspace version");
   const next=structuredClone(current.state),index=next[k].findIndex(r=>r.id===recordId);if(index<0)throw Error("Record missing");
   next[k][index]=replacement;validateStateIntegrity(next);validateFinancialChanges(next,current.state);
   await tx.query("UPDATE "+table(k)+" SET payload=$3::jsonb WHERE workspace=$1 AND id=$2",[id,recordId,JSON.stringify(replacement)]);
   const version=current.version+1;await tx.query("UPDATE "+schema+".workspaces SET version=$2 WHERE id=$1",[id,version]);
   await audit(tx,id,version,"update",k,recordId,digest(next));return {version};
  });
 },
 async saveSnapshot(id,expectedVersion,raw){
  workspaceId(id);const next=validate(raw);
  return driver.transaction(async tx=>{
   const current=await readLocked(tx,id);if(current.version!==expectedVersion)throw Error("Stale workspace version");
   validateFinancialChanges(next,current.state);
   // Delete only removed, moved or changed rows, then insert their final versions. All foreign keys are deferred; primary-contact swaps also work.
   const changes=[];
   for(const k of COLLECTIONS){
    const before=new Map(current.state[k].map((r,i)=>[r.id,{r,i}])),after=new Map(next[k].map((r,i)=>[r.id,{r,i}]));
    const changed=(a,b)=>!a||!b||a.i!==b.i||digest(a.r)!==digest(b.r);
    const remove=[...before].filter(([id,a])=>changed(a,after.get(id))).map(([id])=>id);
    const insert=[...after].filter(([id,b])=>changed(before.get(id),b)).map(([id,b])=>({id,ordinal:b.i,payload:b.r}));
    changes.push({k,remove,insert});
   }
   for(const {k,remove} of changes)for(let i=0;i<remove.length;i+=500)await tx.query("DELETE FROM "+table(k)+" WHERE workspace=$1 AND id=ANY($2::text[])",[id,remove.slice(i,i+500)]);
   for(const {k,insert} of changes)for(let i=0;i<insert.length;i+=500)await tx.query("INSERT INTO "+table(k)+"(workspace,id,ordinal,payload) SELECT $1,item.id,item.ordinal,item.payload FROM jsonb_to_recordset($2::jsonb) AS item(id text,ordinal integer,payload jsonb)",[id,JSON.stringify(insert.slice(i,i+500))]);
   const version=current.version+1;await tx.query("UPDATE "+schema+".workspaces SET version=$2,metadata=$3::jsonb WHERE id=$1",[id,version,JSON.stringify(metaOf(next))]);
   await audit(tx,id,version,"snapshot",null,null,digest(next));return {state:next,version};
  });
 },
 async exportBackup(id){const {state}=await this.read(id);return makeBackup(state);},
 async restore(id,backup){return this.importSnapshot(id,verifyBackup(backup));}
};}
