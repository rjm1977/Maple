// One salesperson, five prospects, read-only search. No model or upstream calls.
import {postcode} from "./atlas.mjs";
import {library,readNeural,guidance} from "./neural.mjs";
const number=/^[A-Z0-9]{8}$/;
const hash=/^[a-f0-9]{64}$/;
const scope="District search only; a full postcode is reduced to its district, not individually verified. Registered offices, trading premises, phone numbers and buying intent must not be confused.";
const bounded=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const error=(status,message)=>({status,error:message});
const card=(r,cache,revision=0)=>({companyNumber:r.companyNumber,name:r.name,district:r.registeredOfficeDistrict,sourceUrl:"https://find-and-update.company-information.service.gov.uk/company/"+r.companyNumber,revision,guidance:guidance(r.sicCodes,cache)});
// Cache ONLY immutable, content-addressed catalogue pages in the current isolate.
 // 16 windows * 3 pages * 64 KiB maximum serialized payload; no CRM/session data cached.
const immutablePages=new WeakMap();
async function pagesFor(db,snapshot,district,start){
 let cache=immutablePages.get(db);if(!cache){cache=new Map();immutablePages.set(db,cache);}
 const key=snapshot+"|"+district+"|"+start;
 if(cache.has(key)){const value=cache.get(key);cache.delete(key);cache.set(key,value);return value;}
 const rows=(await db.prepare("SELECT page,payload FROM atlas_catalogue_page WHERE snapshot=? AND district=? AND page>=? ORDER BY page LIMIT 3").bind(snapshot,district,start).all()).results;
 cache.set(key,rows);if(cache.size>16)cache.delete(cache.keys().next().value);
 return rows;
}
async function manifest(db){
 return db.prepare("SELECT m.snapshot,m.source_date FROM atlas_catalogue_current c JOIN atlas_catalogue_manifest m ON m.snapshot=c.snapshot WHERE c.id=1 AND m.status='ready'").first();
}
export async function fieldSearch(db,{postcode:input,cursor=0,snapshot=""}={}){
 const p=postcode(input);
 if(!p||!bounded(cursor,160031)||typeof snapshot!=="string"||(snapshot&&!hash.test(snapshot))||cursor>0&&!snapshot)return error(400,"Enter a supported postcode and start a fresh search.");
 const m=await manifest(db);
 if(!m)return error(503,"The regional business catalogue has not been published yet. No live research allowance was used.");
 if(snapshot&&snapshot!==m.snapshot)return error(409,"The catalogue has been updated. Search again for current results.");
 const start=Math.floor(cursor/32),offset=cursor%32;
 const pages=await pagesFor(db,m.snapshot,p.district,start);
 const candidates=[];
 for(const row of pages){
  const list=JSON.parse(row.payload);
  for(let i=row.page===start?offset:0;i<list.length;i++)candidates.push({row:list[i],cursor:row.page*32+i,page:row.page});
 }
 const ids=candidates.map(x=>x.row.companyNumber);
 const memory=ids.length?(await db.prepare("SELECT company_number,decision,revision FROM atlas_field_memory WHERE company_number IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all()).results:[];
 const seen=new Map(memory.map(x=>[x.company_number,x]));
 // Only known legal identities qualify for exclusion; never guess from a similar name.
 const known=ids.length?(await db.prepare("SELECT json_extract(j.value,'$.companiesHouseNumber') AS number FROM fusion_state s,json_each(s.payload,'$.companies') j WHERE s.id=1 AND json_extract(j.value,'$.companiesHouseNumber') IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all()).results:[];
 const knownNumbers=new Set(known.map(x=>x.number));
 const available=candidates.filter(x=>!knownNumbers.has(x.row.companyNumber)&&(!seen.has(x.row.companyNumber)||seen.get(x.row.companyNumber).decision==="open"));
 const shortlist=available.slice(0,5);
 const cache=shortlist.length?await readNeural(db,await library()):new Map();
 let nextCursor=null;
 if(available.length>5)nextCursor=shortlist[4].cursor+1;
 else if(pages.length===3&&pages[2].page<5000)nextCursor=(pages[2].page+1)*32;
 return {status:200,district:p.district,snapshot:m.snapshot,sourceDate:m.source_date,cursor,nextCursor,scope,prospects:shortlist.map(x=>({...card(x.row,cache,seen.get(x.row.companyNumber)?.revision??0),page:x.page}))};
}
export async function fieldDecision(db,b={},now=()=>new Date()){
 const {companyNumber:id,decision,revision,snapshot,district,page}=b;
 if(typeof id!=="string"||!number.test(id)||!bounded(revision,1_000_000)||!["saved","skipped","open"].includes(decision))return error(400,"Invalid prospect decision.");
 const stamp=now().toISOString();
 if(decision==="open"){
  if(revision===0)return error(400,"Nothing to restore.");
  const r=await db.prepare("UPDATE atlas_field_memory SET decision='open',revision=revision+1,updated_at=? WHERE company_number=? AND revision=? AND decision!='open'").bind(stamp,id,revision).run();
  return r.meta?.changes===1?{status:200,decision,revision:revision+1}:error(409,"This decision changed. Reopen the shortlist.");
 }
 const p=postcode(district);
 if(!p||p.district!==district||typeof snapshot!=="string"||!hash.test(snapshot)||!bounded(page,5000))return error(400,"Refresh the prospect from the catalogue.");
 const m=await manifest(db);
 if(!m||m.snapshot!==snapshot)return error(409,"Catalogue updated. Search again.");
 const source=await db.prepare("SELECT payload FROM atlas_catalogue_page WHERE snapshot=? AND district=? AND page=?").bind(snapshot,district,page).first();
 const found=source&&JSON.parse(source.payload).find(x=>x.companyNumber===id);
 if(!found)return error(404,"Prospect is not present on this catalogue page.");
 // Read source evidence on the server. Guard publication and revision in the actual write.
 const r=await db.prepare("INSERT INTO atlas_field_memory(company_number,name,district,sic_codes,source_date,snapshot,decision,revision,updated_at) SELECT ?,?,?,?,?,?,?,1,? WHERE EXISTS(SELECT 1 FROM atlas_catalogue_current WHERE id=1 AND snapshot=?) AND (SELECT count(*) FROM atlas_field_memory WHERE decision IN ('saved','skipped'))<1000 AND ((?=0 AND (SELECT count(*) FROM atlas_field_memory)<100000) OR EXISTS(SELECT 1 FROM atlas_field_memory WHERE company_number=? AND revision=? AND decision='open')) ON CONFLICT(company_number) DO UPDATE SET name=excluded.name,district=excluded.district,sic_codes=excluded.sic_codes,source_date=excluded.source_date,snapshot=excluded.snapshot,decision=excluded.decision,revision=atlas_field_memory.revision+1,updated_at=excluded.updated_at WHERE atlas_field_memory.revision=? AND atlas_field_memory.decision='open'").bind(id,found.name,district,JSON.stringify(found.sicCodes),m.source_date,snapshot,decision,stamp,snapshot,revision,id,revision,revision).run();
 if(r.meta?.changes!==1)return error(409,"Prospect already decided, catalogue changed or memory limit reached. Refresh.");
 return {status:200,decision,revision:revision+1};
}
export async function fieldMemory(db,{decision="saved",offset=0}={}){
 if(!["saved","skipped"].includes(decision)||!bounded(offset,1000))return error(400,"Invalid memory view.");
 const rows=(await db.prepare("SELECT company_number,name,district,sic_codes,source_date,revision,updated_at FROM atlas_field_memory WHERE decision=? ORDER BY updated_at DESC,company_number LIMIT 51 OFFSET ?").bind(decision,offset).all()).results;
 const cache=rows.length?await readNeural(db,await library()):new Map();
 return {status:200,decision,nextOffset:rows.length>50?offset+50:null,scope:"Saved research as recorded at the displayed snapshot date; not a verified customer or current trading location.",prospects:rows.slice(0,50).map(x=>({...card({companyNumber:x.company_number,name:x.name,registeredOfficeDistrict:x.district,sicCodes:JSON.parse(x.sic_codes)},cache,x.revision),sourceDate:x.source_date,updatedAt:x.updated_at}))};
}
