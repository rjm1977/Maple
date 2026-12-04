import {identityName,identityIndex,protectResearchTask} from "./maple-identity.js";
// Browser research catalogue. Registered-office district is never a physical trading location.
import {validDate} from "./intelligence.js";
const safe=v=>typeof v==="string"?v.trim():"";
const district=/^(?:SA|CF|NP|BS|HR|LD)\d[A-Z0-9]?$/;
const code=c=>typeof c==="string"&&/^\d{5}$/.test(c);
const key=v=>identityName(v).replace(/[^\p{L}\p{N}]/gu,"");
export const atlasSectors={"all":"All industrial sectors","manufacturing":"Manufacturing & engineering","wholesale":"Wholesale","logistics":"Transport & storage","waste":"Waste & recycling"};
export function sectorOf(c){const p=Number(c.slice(0,2));return p>=10&&p<=33?"manufacturing":p===46?"wholesale":p===38?"waste":["49410","52101","52102","52103","52219","52241","52242","52243","52290"].includes(c)?"logistics":"";}
function validRecord(r){return !!r&&typeof r.companyNumber==="string"&&/^[A-Z0-9]{8}$/.test(r.companyNumber)&&!!key(r.name)&&r.name.length<=180&&typeof r.registeredOfficeDistrict==="string"&&district.test(r.registeredOfficeDistrict)&&Array.isArray(r.sicCodes)&&r.sicCodes.length>=1&&r.sicCodes.length<=4&&r.sicCodes.every(c=>code(c)&&sectorOf(c))&&r.premisesVerified===false&&r.buyingIntent==="Unknown";}
const official=n=>"https://find-and-update.company-information.service.gov.uk/company/"+n;
export function validateAtlas(raw){
 if(!raw||raw.format!=="fsi-atlas-v1"||!validDate(raw.sourceDate)||!Array.isArray(raw.records)||raw.records.length>100000||raw.count!==raw.records.length||!Number.isSafeInteger(raw.malformedRows)||raw.malformedRows<0)throw Error("Invalid or oversized Atlas catalogue");
 const seen=new Set(),records=[];
 for(const r of raw.records){
  if(!validRecord(r)||seen.has(r.companyNumber))throw Error("Invalid or duplicate company record in Atlas catalogue");
  seen.add(r.companyNumber);
  records.push({companyNumber:r.companyNumber,name:safe(r.name),registeredOfficeDistrict:r.registeredOfficeDistrict,sicCodes:[...new Set(r.sicCodes)],sourceUrl:official(r.companyNumber),premisesVerified:false,buyingIntent:"Unknown"});
 }
 return {format:"fsi-atlas-v1",sourceDate:raw.sourceDate,malformedRows:raw.malformedRows,count:records.length,records};
}
export function searchAtlas(atlas,state,{districtPrefix="",sector="all",query="",page=0}={}){
 if(!atlas||!Object.hasOwn(atlasSectors,sector))return {total:0,rows:[],page:0,pages:1};
 const p=safe(districtPrefix).toUpperCase(),q=safe(query).toLowerCase().slice(0,120);
 if(p&&!/^(?:SA|CF|NP|BS|HR|LD)(?:\d[A-Z0-9]?)?$/.test(p))return {total:0,rows:[],page:0,pages:1};
 const index=identityIndex(state.companies);
 const evidence=new Set(state.activities.map(a=>a.atlasCompanyNumber).filter(Boolean));
 const hits=atlas.records.filter(r=>(!p||(/\d/.test(p)?r.registeredOfficeDistrict===p:r.registeredOfficeDistrict.startsWith(p)))&&(sector==="all"||r.sicCodes.some(c=>sectorOf(c)===sector))&&(!q||r.name.toLowerCase().includes(q)||r.companyNumber.toLowerCase().includes(q)));
 const size=30,pages=Math.max(1,Math.ceil(hits.length/size)),n=Math.max(0,Math.min(pages-1,Number.isInteger(page)?page:0));
 return {total:hits.length,page:n,pages,rows:hits.slice(n*size,(n+1)*size).map(r=>{const m=index.lookup(r.name,r.companyNumber);return {...r,status:evidence.has(r.companyNumber)?"recorded":m.eligible.length?"possible existing account":m.reviewRequired?"identity conflict - review CRM":"new research"};})};
}
export function atlasMatches(state,r){return identityIndex(state.companies).lookup(r.name,r.companyNumber).eligible;}
export function planAtlasCapture(state,r,{choice,confirmed,due,today,now,makeId}){
 if(!validRecord(r)||r.sourceUrl!==official(r.companyNumber)||confirmed!==true||!validDate(due)||!validDate(today)||due<today)throw Error("Review the source and confirm a follow-up date.");
 if(state.activities.some(a=>a.atlasCompanyNumber===r.companyNumber))throw Error("Company research already recorded.");
 const match=identityIndex(state.companies).lookup(r.name,r.companyNumber),matches=match.eligible,records=[];let c;
 if(match.reviewRequired&&!matches.length)throw Error("Conflicting or similar company identity; review the CRM before capture.");
 if(choice==="new"){if(matches.length)throw Error("Choose an existing matching account.");c={id:makeId(),name:r.name,companyName:r.name,companiesHouseNumber:r.companyNumber,recordType:"prospect",type:"prospect",status:"prospect",source:"Companies House",originRole:"unknown",originConfirmed:false,createdAt:now,updatedAt:now};records.push(["companies",c]);}
 else{c=matches.find(c=>c.id===choice);if(!c)throw Error("Choose a matching account.");if(!c.companiesHouseNumber){c={...c,companiesHouseNumber:r.companyNumber};records.push(["companies",c]);}}
 const aid="atlas-evidence-"+r.companyNumber,tid="atlas-task-"+r.companyNumber;
 if(state.activities.some(a=>a.id===aid)||state.tasks.some(t=>t.id===tid))throw Error("Research already recorded.");
 const notes="Companies House · Registered office district "+r.registeredOfficeDistrict+" · SIC "+r.sicCodes.join(", ")+" · Trading premises and equipment requirements unverified.";
 records.push(["activities",{id:aid,companyId:c.id,type:"note",title:"Industrial Atlas research",description:notes,notes,source:"Companies House",sourceUrl:r.sourceUrl,atlasCompanyNumber:r.companyNumber,createdAt:now,observedDate:today}]);
 records.push(["tasks",protectResearchTask(state,{id:tid,companyId:c.id,sourceActivityId:aid,atlasCompanyNumber:r.companyNumber,title:"Verify trading premises and qualify business",type:"follow-up",status:"open",dueDate:due,createdAt:now})]);
 return {records,companyId:c.id};
}
