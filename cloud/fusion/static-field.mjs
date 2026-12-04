import {atlasQuality,atlasShortlist} from "../../src/atlas-quality.js";
// Authenticated workspace uses the exact public version's assets binding.
// Only explicit owner decisions are persisted; the catalogue is never copied into D1.
import {postcode} from "./atlas.mjs";
import {atlasCommercialBrief} from "../../src/atlas-commercial.js";
import {library,readNeural,guidance} from "./neural.mjs";
const number=/^[A-Z0-9]{8}$/,hash=/^[a-f0-9]{64}$/,district=/^(SA|CF|NP|BS|HR|LD)[0-9]{1,2}[A-Z]?$/;
const fail=(status,error)=>({status,error});
const bounded=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const scope="Companies House registered-office district only; trading premises, contact details and buying intent are not verified.";
const cache=new WeakMap();
const bytes=s=>new TextEncoder().encode(s);
async function sha(raw){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes(raw))),x=>x.toString(16).padStart(2,"0")).join("")}
async function asset(assets,path,max){
 const r=await assets.fetch(new Request("https://maple.internal/atlas-knowledge/"+path));
 if(!r.ok)throw Error("Public catalogue unavailable");
 const raw=await r.text();if(bytes(raw).length>max)throw Error("Oversized public asset");return raw;
}
async function manifest(assets){
 let c=cache.get(assets);if(!c){c={manifest:null,pages:new Map()};cache.set(assets,c)}
 // Assets binding is specific to this immutable Worker version.
 if(c.manifest)return c.manifest;
 const m=JSON.parse(await asset(assets,"manifest.json",65536));
 if(m.format!=="maple-public-knowledge-v1"||!hash.test(m.snapshot)||!/^\d{4}-\d{2}-\d{2}$/.test(m.sourceDate)||!bounded(m.recordCount,100000)||m.recordCount<1||!m.districts||typeof m.districts!=="object")throw Error("Invalid public manifest");
 const rows=Object.entries(m.districts);
 if(!rows.length||rows.length>300||rows.some(([d,v])=>!district.test(d)||!bounded(v?.count,100000)||v.count<1||!bounded(v.bytes,1048576)||v.bytes<1||!hash.test(v.sha256))||rows.reduce((n,[,v])=>n+v.count,0)!==m.recordCount)throw Error("Invalid public index");
 c.manifest=m;return m;
}
async function records(assets,m,d){
 if(!Object.hasOwn(m.districts,d))return [];
 const c=cache.get(assets),key=m.snapshot+":"+d;
 if(c.pages.has(key)){const result=c.pages.get(key);c.pages.delete(key);c.pages.set(key,result);return result}
 const v=m.districts[d],raw=await asset(assets,m.snapshot+"/"+d+".json",1048576);
 if(bytes(raw).length!==v.bytes||await sha(raw)!==v.sha256)throw Error("Public asset digest mismatch");
 const p=JSON.parse(raw),seen=new Set();
 if(p.format!=="maple-public-district-v1"||p.snapshot!==m.snapshot||p.district!==d||!Array.isArray(p.records)||p.records.length!==v.count)throw Error("Invalid public district");
 for(const r of p.records){
  if(typeof r.companyNumber!=="string"||!number.test(r.companyNumber)||seen.has(r.companyNumber)||r.district!==d||typeof r.name!=="string"||!r.name.trim()||r.name.length>180||!Array.isArray(r.sicCodes)||r.sicCodes.length<1||r.sicCodes.length>4||r.sicCodes.some(x=>typeof x!=="string"||!/^\d{5}$/.test(x))||r.sourceUrl!=="https://find-and-update.company-information.service.gov.uk/company/"+r.companyNumber)throw Error("Invalid candidate");
  seen.add(r.companyNumber);
 }
 c.pages.set(key,p.records);if(c.pages.size>8)c.pages.delete(c.pages.keys().next().value);
 return p.records;
}
const card=(r,neural,revision=0)=>({companyNumber:r.companyNumber,name:r.name,district:r.district,sourceUrl:"https://find-and-update.company-information.service.gov.uk/company/"+r.companyNumber,revision,guidance:guidance(r.sicCodes,neural)});
const neuralFor=async db=>{try{return await readNeural(db,await library())}catch{return new Map()}};
export async function staticSearch(env,{postcode:input,cursor=0,snapshot=""}={}){
 const p=postcode(input);
 if(!p||!district.test(p.district)||!bounded(cursor,100000)||typeof snapshot!=="string"||(snapshot&&!hash.test(snapshot))||cursor>0&&!snapshot)return fail(400,"Enter a supported postcode and start a fresh search.");
 const m=await manifest(env.PUBLIC_KNOWLEDGE);
 if(snapshot&&snapshot!==m.snapshot)return fail(409,"Catalogue updated. Search again.");
 const rows=await records(env.PUBLIC_KNOWLEDGE,m,p.district);
 const ranked=rows.map((r,index)=>({r,index,quality:atlasQuality({...r,registered:true})})).filter(x=>x.quality.tier===1).sort((a,b)=>b.quality.score-a.quality.score||a.r.name.localeCompare(b.r.name)||a.r.companyNumber.localeCompare(b.r.companyNumber));
 const candidates=ranked.slice(0,96),ids=candidates.map(x=>x.r.companyNumber);
 const state=ids.length?(await env.DB.prepare("SELECT company_number,decision,revision FROM atlas_static_memory WHERE company_number IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all()).results:[];
 const known=ids.length?(await env.DB.prepare("SELECT json_extract(j.value,'$.companiesHouseNumber') AS number FROM fusion_state s,json_each(s.payload,'$.companies') j WHERE s.id=1 AND json_extract(j.value,'$.companiesHouseNumber') IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all()).results:[];
 const seen=new Map(state.map(x=>[x.company_number,x])),existing=new Set(known.map(x=>x.number));
 const available=candidates.filter(({r})=>!existing.has(r.companyNumber)&&(!seen.has(r.companyNumber)||seen.get(r.companyNumber).decision==="open"));
 const selection=atlasShortlist(available.map(({r,index})=>({...r,id:r.companyNumber,registered:true,index})),p.district);
 const shortlist=selection.shown.map(r=>({r,index:r.index})),neural=shortlist.length?await neuralFor(env.DB):new Map();
 const nextCursor=null;
 return {status:200,district:p.district,snapshot:m.snapshot,sourceDate:m.sourceDate,cursor,nextCursor,scope:scope+" Conservative three-name research shortlist; lower-signal records withheld.",prospects:shortlist.map(({r,index})=>({...card(r,neural,seen.get(r.companyNumber)?.revision??0),page:Math.floor(index/32)}))};
}
export async function staticDecision(env,b={},now=()=>new Date()){
 const {companyNumber:id,decision,revision,snapshot,district:d,page}=b;
 if(typeof id!=="string"||!number.test(id)||!bounded(revision,1000000)||!["saved","skipped","open"].includes(decision))return fail(400,"Invalid prospect decision.");
 const stamp=now().toISOString();
 if(decision==="open"){
  if(revision===0)return fail(400,"Nothing to restore.");
  const x=await env.DB.prepare("UPDATE atlas_static_memory SET decision='open',revision=revision+1,updated_at=? WHERE company_number=? AND revision=? AND decision!='open'").bind(stamp,id,revision).run();
  return x.meta?.changes===1?{status:200,decision,revision:revision+1}:fail(409,"Decision changed. Refresh.");
 }
 if(typeof d!=="string"||!district.test(d)||typeof snapshot!=="string"||!hash.test(snapshot)||!bounded(page,5000))return fail(400,"Refresh from catalogue.");
 const m=await manifest(env.PUBLIC_KNOWLEDGE);if(m.snapshot!==snapshot)return fail(409,"Catalogue updated. Search again.");
 const found=(await records(env.PUBLIC_KNOWLEDGE,m,d)).slice(page*32,page*32+32).find(x=>x.companyNumber===id);
 if(!found)return fail(404,"Prospect not on this catalogue page.");
 const result=await env.DB.prepare("INSERT INTO atlas_static_memory(company_number,name,district,sic_codes,source_date,snapshot,decision,revision,updated_at) SELECT ?,?,?,?,?,?,?,1,? WHERE (SELECT count(*) FROM atlas_static_memory WHERE decision IN ('saved','skipped'))<1000 AND ((?=0 AND (SELECT count(*) FROM atlas_static_memory)<100000) OR EXISTS(SELECT 1 FROM atlas_static_memory WHERE company_number=? AND revision=? AND decision='open')) ON CONFLICT(company_number) DO UPDATE SET name=excluded.name,district=excluded.district,sic_codes=excluded.sic_codes,source_date=excluded.source_date,snapshot=excluded.snapshot,decision=excluded.decision,revision=atlas_static_memory.revision+1,updated_at=excluded.updated_at WHERE atlas_static_memory.revision=? AND atlas_static_memory.decision='open'").bind(id,found.name,d,JSON.stringify(found.sicCodes),m.sourceDate,m.snapshot,decision,stamp,revision,id,revision,revision).run();
 return result.meta?.changes===1?{status:200,decision,revision:revision+1}:fail(409,"Decision changed or memory limit reached. Refresh.");
}
export async function staticMemory(env,{decision="saved",offset=0}={}){
 if(!["saved","skipped"].includes(decision)||!bounded(offset,1000))return fail(400,"Invalid memory view.");
 const rows=(await env.DB.prepare("SELECT company_number,name,district,sic_codes,source_date,revision,updated_at FROM atlas_static_memory WHERE decision=? ORDER BY updated_at DESC,company_number LIMIT 51 OFFSET ?").bind(decision,offset).all()).results;
 const neural=rows.length?await neuralFor(env.DB):new Map();
 return {status:200,decision,nextOffset:rows.length>50?offset+50:null,scope,prospects:rows.slice(0,50).map(x=>({...card({companyNumber:x.company_number,name:x.name,district:x.district,sicCodes:JSON.parse(x.sic_codes)},neural,x.revision),sourceDate:x.source_date,updatedAt:x.updated_at}))};
}
export async function staticSaved(db,id){return db.prepare("SELECT name,district,sic_codes,source_date,snapshot FROM atlas_static_memory WHERE company_number=? AND decision='saved'").bind(id).first()}
