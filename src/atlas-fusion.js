import {validateGeo,geoSectors} from "./atlas-geo.js";
import {identityIndex,contactReviewIndex} from "./maple-identity.js";
import {atlasSource} from "./atlas-quick-check.js";
const district=/^(?:SA|CF|NP|BS|HR|LD)\d[A-Z0-9]?$/;
const validDomain=v=>typeof v==="string"&&v.length<=253&&/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(v)&&v.split(".").every(p=>p&&!p.startsWith("-")&&!p.endsWith("-"));
export function validateFusion(raw){
 if(raw?.format!=="atlas-fusion-v1")throw Error("Invalid site catalogue");
 const geo=validateGeo({...raw,format:"fsi-atlas-geo-v1"});
 return {...geo,format:"atlas-fusion-v1",records:geo.records.map((r,i)=>{
  const v=raw.records[i],d=typeof v.district==="string"&&district.test(v.district)?v.district:"",domain=validDomain(v.domain)?v.domain:"",url=atlasSource(v.website);
  const website=url&&domain&&new URL(url).hostname.toLowerCase().replace(/^www\./,"")===domain?url:"";
  const phone=typeof v.phone==="string"&&/^0[123]\d{9}$/.test(v.phone)?v.phone:"";
  const site=d&&typeof v.site==="string"&&v.site.length<=240&&new RegExp("\\b"+d+"\\s*\\d[A-Z]{2}$","i").test(v.site)?v.site:"";
  return {...r,district:d,domain,website,phone,site};
 })};
}
export function fusionSearch(data,state,catalogue,filter={},limit=5){
 if(!data||filter.needsArea)return {total:0,rows:[]};
 const index=identityIndex(state.companies),held=contactReviewIndex(state),legal=new Map((catalogue?.records||[]).map(r=>[r.companyNumber,r])),q=String(filter.query||"").toLowerCase(),p=String(filter.districtPrefix||"").toUpperCase(),rows=[];
 for(const r of data.records){
  if(filter.fusionSiteId&&filter.fusionSiteId!==r.id)continue;
  if(p&&(!r.district||(/\d/.test(p)?r.district!==p:!r.district.startsWith(p))))continue;
  if(Array.isArray(filter.districts)&&!filter.districts.includes(r.district))continue;
  if(filter.sector&&filter.sector!=="all"&&r.sector!==filter.sector)continue;
  const company=catalogue?.sourceDate===data.companySnapshotDate?legal.get(r.suggestedCompanyNumber):null;
  if(q&&!r.name.toLowerCase().includes(q)&&!r.site.toLowerCase().includes(q)&&!(company&&(company.name.toLowerCase().includes(q)||company.companyNumber.toLowerCase()===q)))continue;
  const m=index.lookup(r.name,r.suggestedCompanyNumber||undefined),legalMatch=company?index.lookup(company.name,company.companyNumber):null;
  const accounts=[...m.all,...(legalMatch?.all||[])],hold=m.conflicts.length||m.eligible.length>1||legalMatch?.conflicts.length||legalMatch?.eligible.length>1||new Set(accounts.map(c=>c.id)).size>1?"Possible account identity conflict":accounts.map(c=>held(c.id)).find(Boolean)||"";
  const saved=Boolean(state.settings?.atlasSiteSaved?.[r.id]?.id===r.id);
  rows.push({...r,companyNumber:company?.companyNumber||null,hold,saved,sectorLabel:geoSectors[r.sector],score:(hold?0:100)+(saved?0:20)+(r.phone?10:0)+(r.domain?8:0)+(r.site?6:0)});
 }
 rows.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return {total:rows.length,rows:rows.slice(0,limit)};
}
export function planFusionBookmark(state,row,at){
 if(!row||row.hold||!row.id||!row.name||row.premisesVerified!==false)throw Error("Review site identity before saving");
 const current=state.settings?.atlasSiteSaved||{};
 if(current[row.id]?.id===row.id)return current;
 if(Object.keys(current).length>=500)throw Error("Saved site limit reached");
 return {...current,[row.id]:{id:row.id,name:row.name,district:row.district,source:"Overture Maps Places",savedAt:at}};
}
export function createFusionClient(fetcher=globalThis.fetch,now=()=>Date.now()){
 let data=null,until=0,pending=null,failed=false;
 return {get:()=>data,failed:()=>failed,async load(){
  if(pending)return pending;if(now()<until)return;
  pending=(async()=>{try{const r=await fetcher("/api/atlas-fusion",{cache:"no-store",signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error("Unavailable");const text=await r.text();if(text.length>15_000_000)throw Error("Oversized site data");const next=validateFusion(JSON.parse(text));if(!data||next.retrievedDate>=data.retrievedDate)data=next;failed=false;until=now()+600000;}catch{failed=true;until=now()+60000;}})();
  try{await pending;}finally{pending=null;}
 }};
}
