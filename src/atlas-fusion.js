import {validateGeo,geoSectors} from "./atlas-geo.js";
import {identityIndex,contactReviewIndex} from "./maple-identity.js";
import {atlasSource} from "./atlas-quick-check.js";
import {atlasDayMatch} from "./atlas-autopilot.js";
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
// Group only identical normalized name, coordinates, postal district and sector.
// Multiple branches remain separate; conflicting evidence suppresses actions.
const siteKey=r=>JSON.stringify([r.name.trim().normalize("NFKC").toLowerCase(),r.longitude,r.latitude,r.district,r.sector]);
const own=(obj,key)=>obj&&Object.hasOwn(obj,key)?obj[key]:null;
function memoryMatch(memory,row){
 return row.aliases.some(id=>own(memory,id)?.id===id)||Object.values(memory||{}).some(v=>v?.siteKey===row.siteKey);
}
export function fusionSearch(data,state,catalogue,filter={},limit=5){
 if(!data||filter.needsArea||filter.outsideArea)return {total:0,rows:[]};
 const index=identityIndex(state.companies),held=contactReviewIndex(state),legal=new Map((catalogue?.records||[]).map(r=>[r.companyNumber,r])),q=String(filter.query||"").toLowerCase(),p=String(filter.districtPrefix||"").toUpperCase(),groups=new Map(),rows=[];
 const recorded=new Set((state.activities||[]).map(a=>a.atlasCompanyNumber).filter(Boolean));
 const savedMemory=state.settings?.atlasSiteSaved||{},dismissedMemory=state.settings?.atlasSiteDismissed||{};
 const reopen=filter.fusionSiteId?own(savedMemory,filter.fusionSiteId):null;
 for(const r of data.records){const k=siteKey(r);const group=groups.get(k)||[];group.push(r);groups.set(k,group);}
 for(const [key,group] of groups){
  group.sort((a,b)=>a.id.localeCompare(b.id));const r=group[0],aliases=group.map(v=>v.id);
  if(filter.fusionSiteId&&!aliases.includes(filter.fusionSiteId)&&reopen?.siteKey!==key)continue;
  if(p&&(!r.district||(/\d/.test(p)?r.district!==p:!r.district.startsWith(p))))continue;
  if(Array.isArray(filter.districts)&&!filter.districts.includes(r.district))continue;
  if(filter.sector&&filter.sector!=="all"&&r.sector!==filter.sector)continue;
  const suggestions=[...new Set(group.map(v=>v.suggestedCompanyNumber).filter(Boolean))];
  const companies=catalogue?.sourceDate===data.companySnapshotDate?suggestions.map(n=>legal.get(n)).filter(Boolean):[];
  if(q&&!filter.fusionSiteId&&!r.name.toLowerCase().includes(q)&&!group.some(v=>v.site.toLowerCase().includes(q))&&!companies.some(c=>c.name.toLowerCase().includes(q)||c.companyNumber.toLowerCase()===q))continue;
  const matches=[index.lookup(r.name),...suggestions.map(n=>index.lookup(r.name,n)),...companies.map(c=>index.lookup(c.name,c.companyNumber))];
  const accounts=[...new Map(matches.flatMap(m=>m.all).map(c=>[c.id,c])).values()];
  const evidence={};let conflict=false;
  for(const field of ["phone","domain","website","site"]){
   const values=[...new Set(group.map(v=>v[field]).filter(Boolean))];
   if(values.length>1){conflict=true;evidence[field]="";}else evidence[field]=values[0]||"";
  }
  if(evidence.website&&(!evidence.domain||new URL(evidence.website).hostname.toLowerCase().replace(/^www\./,"")!==evidence.domain))evidence.website="";
  const hold=conflict?"Conflicting mapped contact evidence":suggestions.length>1||matches.some(m=>m.conflicts.length||m.eligible.length>1)||accounts.length>1?"Possible account identity conflict":accounts.map(c=>held(c.id)).find(Boolean)||"";
  const item={...r,...evidence,aliases,siteKey:key,companyNumber:companies.length===1&&suggestions.length===1?companies[0].companyNumber:null,hold,known:accounts.length>0||suggestions.some(n=>recorded.has(n)),sectorLabel:geoSectors[r.sector]};
  item.saved=memoryMatch(savedMemory,item);item.dismissed=memoryMatch(dismissedMemory,item);
  if(filter.automatic&&(item.hold||item.known||item.saved||item.dismissed||!(item.phone||item.domain||item.site)))continue;
  // Matching a listed postcode is evidence of the same postal unit, not distance.
  const pc=item.site.match(/\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})$/i);
  const dayMatch=filter.visitAnchors?atlasDayMatch(item,filter.visitAnchors):null;
  if(filter.visitAnchors&&!dayMatch)continue;
  item.exactPostcode=Boolean(dayMatch?.exact||filter.postcode&&pc&&(pc[1]+" "+pc[2]).toUpperCase()===filter.postcode);
  item.visitDistanceKm=dayMatch?.distance??null;
  item.score=(hold?0:100)+(item.saved||item.dismissed?0:20)+(item.phone?10:0)+(item.domain?8:0)+(item.site?6:0)+(dayMatch&&!hold?dayMatch.weight:item.exactPostcode&&!hold?200:0);
  rows.push(item);
 }
 rows.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return {total:rows.length,rows:rows.slice(0,Math.max(0,Math.min(10000,limit)))};
}
function planSiteMemory(state,row,at,field){
 if(!row||row.hold||!row.id||!row.name||row.premisesVerified!==false)throw Error("Review site identity before saving");
 const current=state.settings?.[field]||{};
 const candidate={...row,aliases:row.aliases||[row.id],siteKey:row.siteKey||siteKey(row)};
 // Explicit IDs, not a guessed site fingerprint, govern direct write idempotence.
 if(candidate.aliases.some(id=>own(current,id)?.id===id))return current;
 if(Object.keys(current).length>=500)throw Error("Saved site limit reached");
 return {...current,[row.id]:{id:row.id,name:row.name,district:row.district,sector:row.sector,siteKey:candidate.siteKey,source:"Overture Maps Places",savedAt:at}};
}
export function planFusionBookmark(state,row,at){return planSiteMemory(state,row,at,"atlasSiteSaved");}
export function planFusionDismiss(state,row,at){return planSiteMemory(state,row,at,"atlasSiteDismissed");}
export function createFusionClient(fetcher=globalThis.fetch,now=()=>Date.now(),storage=null){
 let data=null,until=0,pending=null,failed=false,source="none",loaded=false,warning="";
 return {get:()=>data,failed:()=>failed,source:()=>source,warning:()=>warning,async load(onCached){
  if(pending)return pending;if(now()<until)return;
  pending=(async()=>{
   if(!loaded){loaded=true;try{const old=storage&&await storage.load();if(old){data=validateFusion(old);source="local";onCached?.();}}catch{warning="Saved mapped catalogue could not be read.";}}
   try{
    const r=await fetcher("/api/atlas-fusion",{cache:"no-store",signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error("Unavailable");
    const text=await r.text();if(text.length>15_000_000)throw Error("Oversized site data");const next=validateFusion(JSON.parse(text));
    if(data&&(next.retrievedDate<data.retrievedDate||next.companySnapshotDate<data.companySnapshotDate))throw Error("Older catalogue");
    data=next;source="shared";failed=false;warning="";
    try{if(storage)await storage.save(next);}catch{warning="Mapped sites available, but offline storage failed.";}
    until=now()+600000;
   }catch{failed=true;if(data)source="local";warning=data?"Using saved mapped sites; refresh unavailable.":"Mapped sites unavailable.";until=now()+60000;}
  })();
  try{await pending;}finally{pending=null;}
 }};
}
