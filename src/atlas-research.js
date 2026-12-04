import {identityName} from "./maple-identity.js";
import {atlasSource} from "./atlas-quick-check.js";
import {validDate} from "./intelligence.js";
// Listed evidence only, bound to the exact catalogue snapshot and legal identity.
export function atlasResearchIndex(raw,catalogue){
 if(!catalogue||raw?.format!=="atlas-research-v1"||raw.companySnapshotDate!==catalogue.sourceDate||!validDate(raw.retrievedDate)||!Array.isArray(raw.records)||raw.records.length>10000)throw Error("Research snapshot mismatch");
 const companies=new Map(catalogue.records.map(r=>[r.companyNumber,r])),out=new Map(),seen=new Set();
 for(const r of raw.records){
  const c=companies.get(r?.companyNumber);
  if(!c||seen.has(r.companyNumber)||identityName(c.name)!==identityName(r.name)||r.district!==c.registeredOfficeDistrict||r.status!=="listed"||r.source!=="Overture Maps Places"||r.premisesVerified!==false||typeof r.placeId!=="string"||!/^[a-zA-Z0-9_-]{8,100}$/.test(r.placeId))throw Error("Invalid research identity");
  seen.add(r.companyNumber);
  const phone=typeof r.phone==="string"&&/^0[123]\d{9}$/.test(r.phone)?r.phone:"";
  const website=atlasSource(r.website);
  const site=typeof r.site==="string"&&r.site.length<=240&&new RegExp("\\b"+r.district+"\\s*\\d[A-Z]{2}$","i").test(r.site)?r.site:"";
  if(phone||website||site)out.set(r.companyNumber,{phone,website,site,source:r.source,placeId:r.placeId,retrievedDate:raw.retrievedDate});
 }
 return out;
}
export function createAtlasResearchClient(fetcher=globalThis.fetch,now=()=>Date.now()){
 let snapshot=null,index=new Map(),pending=null,until=0;
 return {get(catalogue,number){return snapshot===catalogue?index.get(number)||null:null;},
 async load(catalogue){
  if(!catalogue)return;
  if(snapshot===catalogue&&now()<until)return pending||undefined;
  snapshot=catalogue;index=new Map();until=now()+60000;
  const job=(async()=>{try{
   const r=await fetcher("/api/atlas-research",{cache:"no-store",signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error("Research unavailable");
   const body=await r.text();if(body.length>8_000_000)throw Error("Research too large");
   const next=atlasResearchIndex(JSON.parse(body),catalogue);
   if(snapshot===catalogue){index=next;until=now()+600000;}
  }catch{}})();
  pending=job;await job;if(pending===job)pending=null;
 }};
}
