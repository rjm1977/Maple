import {sectorOf,atlasSectors} from "./industrial-atlas.js";
import {atlasCommercialBrief} from "./atlas-commercial.js";
import {identityIndex,contactReviewIndex} from "./maple-identity.js";
import {atlasCheck,atlasReadiness,atlasQuestion} from "./atlas-quick-check.js";
const clean=x=>String(x??"").trim().slice(0,120);
const district=/\b(?:SA|CF|NP|BS|HR|LD)(?:\d{1,2}[A-Z]?)?\b/i;
const sectors={manufacturing:/\b(manufactur(?:ing|ers?|e)|factories|factory|engineering|fabrication)\b/i,logistics:/\b(warehouse(?:s|ing)?|logistics|distribution|transport)\b/i,wholesale:/\b(wholesale|wholesalers?)\b/i,waste:/\b(waste|recycling)\b/i};
// Pilot postal districts, approximate registered-office search only (not trading-site geocoding).
const towns={"neath":["SA10","SA11"],"port talbot":["SA12","SA13"],"swansea":["SA1","SA2","SA3","SA4","SA5","SA6","SA7"]};
export function atlasOneQuery(raw){
 const q=clean(raw),base={districtPrefix:"",sector:"all",query:q,page:0};
 if(!q)return base;
 // A bare postcode is deterministic, with or without spaces. Preserve the unit
 // for mapped-site prioritisation; the legal register remains district-only.
 const full=q.match(/^([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})$/i);
 const outward=q.match(/^([A-Z]{1,2}\d[A-Z\d]?)$/i);
 const code=(full?.[1]||outward?.[1]||"").toUpperCase();
 if(code){
  if(!/^(?:SA|CF|NP|BS|HR|LD)\d[A-Z0-9]?$/.test(code))return {...base,query:"",outsideArea:true};
  return {...base,districtPrefix:code,query:"",...(full?{postcode:code+" "+full[2].toUpperCase()}:{})};
 }
 if(/^(?:near|around)\s+me$/i.test(q))return {...base,query:"",needsArea:true};
 const direct=q.toLowerCase().replace(/\s+/g," ");
 const match=q.match(district),town=Object.keys(towns).find(t=>direct===t||new RegExp("(?:\\b(?:in|near|around)\\s+)"+t+"$","i").test(direct));
 if(town&&!match&&direct===town)return {...base,query:"",districts:towns[town],areaLabel:town};
 if(!match&&!/^(find|show|discover)\b/i.test(q)&&!town&&!Object.values(sectors).some(re=>re.test(q)&&/\b(in|near|around)\b/i.test(q)))return base;
 let rest=q,sector="all";
 // Full postcodes are deliberately reduced to the outward district; the source has no full address.
 if(match){const at=match.index||0,tail=q.slice(at+match[0].length);rest=q.slice(0,at)+" "+tail.replace(/^\s*\d[A-Z]{2}\b/i," ");}
 else if(town)rest=rest.slice(0,rest.toLowerCase().lastIndexOf(town));
 for(const [k,re] of Object.entries(sectors))if(re.test(rest)){sector=k;rest=rest.replace(re," ");break;}
 const nearMe=/\b(?:near|around)\s+me\b/i.test(rest);
 rest=rest.replace(/\b(find|show|discover|me|businesses|companies|prospects|around|near|in|the|industrial|forklift|for|and|local)\b/gi," ").replace(/\s+/g," ").trim();
 if(nearMe&&!match&&!town)return {...base,query:"",needsArea:true};
 const result={districtPrefix:match?match[0].toUpperCase():"",sector,query:rest,page:0};
 if(town&&!match)return {...result,districts:towns[town],areaLabel:town};
 return result;
}
// Rank evidence and readiness, never a probability of purchase.
export function atlasOneResults(atlas,state,filter={},size=10){
 const empty={total:0,rows:[],page:0,pages:1};
 if(!atlas||filter.needsArea||filter.outsideArea||!Object.hasOwn(atlasSectors,filter.sector||"all"))return empty;
 const p=clean(filter.districtPrefix).toUpperCase(),q=clean(filter.query).toLowerCase(),sector=filter.sector||"all";
 if(p&&!/^(?:SA|CF|NP|BS|HR|LD)(?:\d{1,2}[A-Z]?)?$/.test(p))return empty;
 const index=identityIndex(state.companies),held=contactReviewIndex(state),recorded=new Set((state.activities||[]).map(a=>a.atlasCompanyNumber).filter(Boolean)),rows=[];
 for(const r of atlas.records){
  if(p&&(/\d/.test(p)?r.registeredOfficeDistrict!==p:!r.registeredOfficeDistrict.startsWith(p)))continue;
  if(Array.isArray(filter.districts)&&!filter.districts.includes(r.registeredOfficeDistrict))continue;
  if(sector!=="all"&&!r.sicCodes.some(c=>sectorOf(c)===sector))continue;
  if(q&&!r.name.toLowerCase().includes(q)&&!r.companyNumber.toLowerCase().includes(q))continue;
  const m=index.lookup(r.name,r.companyNumber),check=atlasCheck(state,r.companyNumber),ready=atlasReadiness(check);
  const hold=m.conflicts.length||m.eligible.length>1?"Identity needs review":m.all.map(c=>held(c.id)).find(Boolean)||"";
  const status=recorded.has(r.companyNumber)?"recorded":hold?"identity or contact review":m.eligible.length?"possible existing account":m.reviewRequired?"identity conflict - review CRM":"new research";
  const eligible=status==="new research"||status==="possible existing account",kind=sectorOf(r.sicCodes[0]);
  const commercial=atlasCommercialBrief(r.sicCodes);
  const score=(eligible?100:0)+(status==="new research"?20:0)+(ready.call&&!hold?12:0)+(ready.visit&&!hold?8:0)+commercial.weight;
  rows.push({...r,status,hold,eligible,ready,check,sectorLabel:atlasSectors[kind]||"Industrial",reason:commercial.reason,commercial,score});
 }
 rows.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)||a.companyNumber.localeCompare(b.companyNumber));
 const pages=Math.max(1,Math.ceil(rows.length/size)),page=Math.max(0,Math.min(pages-1,Number.isInteger(filter.page)?filter.page:0));
 return {total:rows.length,rows:rows.slice(page*size,(page+1)*size),page,pages};
}
