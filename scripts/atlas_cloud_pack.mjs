// Offline cloud-runner packer. No upload, network or live app changes.
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {atlasCommercialBrief} from "../src/atlas-commercial.js";
const digest=s=>createHash("sha256").update(s).digest("hex");
const district=/^(SA|CF|NP|BS|HR|LD)[0-9]{1,2}[A-Z]?$/;
const number=/^[A-Z0-9]{8}$/;
export function pack(input,territoryVersion){
 if(input?.format!=="fsi-atlas-v1"||!/^\d{4}-\d{2}-\d{2}$/.test(input.sourceDate)||!Array.isArray(input.records)||input.count!==input.records.length||input.count<1||input.count>100000||typeof territoryVersion!=="string"||!/^onspd-\d{4}-\d{2}-[a-f0-9]{16}$/.test(territoryVersion))throw Error("Invalid source or territory manifest");
 const groups=new Map(),seen=new Set();
 for(const row of input.records){
  if(!number.test(row.companyNumber)||seen.has(row.companyNumber)||!district.test(row.registeredOfficeDistrict)||typeof row.name!=="string"||!row.name.trim()||row.name.length>180||!Array.isArray(row.sicCodes)||row.sicCodes.length<1||row.sicCodes.length>4||row.sicCodes.some(s=>typeof s!=="string"||!/^\d{5}$/.test(s))||row.premisesVerified!==false||row.buyingIntent!=="Unknown")throw Error("Untrusted or duplicate candidate");
  seen.add(row.companyNumber);
  const brief=atlasCommercialBrief(row.sicCodes);
  const score=Number(brief.weight??0);
  const d=row.registeredOfficeDistrict,group=groups.get(d)||[];
  group.push({companyNumber:row.companyNumber,name:row.name,registeredOfficeDistrict:d,sicCodes:[...new Set(row.sicCodes)].sort(),score:Number.isFinite(score)?score:0,premisesVerified:false,buyingIntent:"Unknown",sourceUrl:"https://find-and-update.company-information.service.gov.uk/company/"+row.companyNumber});
  groups.set(d,group);
 }
 const pages=[];
 for(const [d,rows] of [...groups].sort((a,b)=>a[0].localeCompare(b[0]))){
  rows.sort((a,b)=>b.score-a.score||a.companyNumber.localeCompare(b.companyNumber));
  for(let start=0;start<rows.length;start+=32){
   const items=rows.slice(start,start+32),payload=JSON.stringify(items);
   if(Buffer.byteLength(payload)>65536)throw Error("Page exceeds storage budget");
   pages.push({district:d,page:start/32,recordCount:items.length,digest:digest(payload),payload});
  }
 }
 const snapshot=digest(JSON.stringify([input.sourceDate,territoryVersion,pages.map(p=>[p.district,p.page,p.recordCount,p.digest])]));
 return {format:"atlas-cloud-v1",snapshot,sourceDate:input.sourceDate,territoryVersion,recordCount:seen.size,pageCount:pages.length,pages};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [input,territoryVersion,out]=process.argv.slice(2);
 const result=pack(JSON.parse(readFileSync(input,"utf8")),territoryVersion);
 writeFileSync(out,JSON.stringify(result),{mode:0o600});
 console.log(JSON.stringify({snapshot:result.snapshot,records:result.recordCount,pages:result.pageCount,estimatedPageWrites:result.pageCount,sa11:result.pages.filter(x=>x.district==="SA11").reduce((n,x)=>n+x.recordCount,0)}));
}
