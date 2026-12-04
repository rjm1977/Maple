import {sectorOf,atlasSectors} from "./industrial-atlas.js";
import {atlasCommercialBrief} from "./atlas-commercial.js";
import {identityIndex,contactReviewIndex} from "./maple-identity.js";
import {atlasCheck,atlasReadiness,atlasQuestion} from "./atlas-quick-check.js";
const clean=x=>String(x??"").trim().slice(0,120);
const district=/\b(?:SA|CF|NP|BS|HR|LD)(?:\d{1,2}[A-Z]?)?\b/i;
const sectors={manufacturing:/\b(manufactur(?:ing|ers?|e)|factories|factory|engineering|fabrication)\b/i,logistics:/\b(warehouse(?:s|ing)?|logistics|distribution|transport)\b/i,wholesale:/\b(wholesale|wholesalers?)\b/i,waste:/\b(waste|recycling)\b/i};
export function atlasOneQuery(raw){
 const q=clean(raw),match=q.match(district);
 if(!q||!match&&!/^(find|show|discover)\b/i.test(q))return {districtPrefix:"",sector:"all",query:q,page:0};
 let rest=q.replace(district," "),sector="all";
 for(const [k,re] of Object.entries(sectors))if(re.test(rest)){sector=k;rest=rest.replace(re," ");break;}
 rest=rest.replace(/\b(find|show|discover|me|businesses|companies|prospects|around|near|in|the|industrial|forklift|for|and|local)\b/gi," ").replace(/\s+/g," ").trim();
 return {districtPrefix:match?match[0].toUpperCase():"",sector,query:rest,page:0};
}
// Rank evidence and readiness, never a probability of purchase.
export function atlasOneResults(atlas,state,filter={},size=10){
 const empty={total:0,rows:[],page:0,pages:1};
 if(!atlas||!Object.hasOwn(atlasSectors,filter.sector||"all"))return empty;
 const p=clean(filter.districtPrefix).toUpperCase(),q=clean(filter.query).toLowerCase(),sector=filter.sector||"all";
 if(p&&!/^(?:SA|CF|NP|BS|HR|LD)(?:\d{1,2}[A-Z]?)?$/.test(p))return empty;
 const index=identityIndex(state.companies),held=contactReviewIndex(state),recorded=new Set((state.activities||[]).map(a=>a.atlasCompanyNumber).filter(Boolean)),rows=[];
 for(const r of atlas.records){
  if(p&&(/\d/.test(p)?r.registeredOfficeDistrict!==p:!r.registeredOfficeDistrict.startsWith(p)))continue;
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
