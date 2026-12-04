// Public industrial knowledge only. Reuse exact territory filtering and validated packed rows.
// No D1, secrets, customer state, full registered addresses or personal contact information.
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {pack} from "./atlas_cloud_pack.mjs";
import {atlasCommercialBrief} from "../src/atlas-commercial.js";
const digest=s=>createHash("sha256").update(s).digest("hex");
const districtPattern=/^(SA|CF|NP|BS|HR|LD)[0-9]{1,2}[A-Z]?$/;
export const MAX_DISTRICT_BYTES=1048576,MAX_TOTAL_BYTES=35000000;
export function writeStaticCatalogue(input,territoryVersion,directory){
 const packed=pack(input,territoryVersion),groups=new Map();
 for(const p of packed.pages){
  if(!districtPattern.test(p.district)||digest(p.payload)!==p.digest)throw Error("Invalid page");
  const rows=groups.get(p.district)||[];
  for(const r of JSON.parse(p.payload)){
   const b=atlasCommercialBrief(r.sicCodes);
   rows.push({id:"ch-"+r.companyNumber,companyNumber:r.companyNumber,name:r.name,district:r.registeredOfficeDistrict,sicCodes:r.sicCodes,priority:b.weight,sourceUrl:"https://find-and-update.company-information.service.gov.uk/company/"+r.companyNumber,guidance:{reason:b.reason,product:b.products.join(", "),question:b.question}});
  }groups.set(p.district,rows);
 }
 const manifest={format:"maple-public-knowledge-v1",snapshot:packed.snapshot,sourceDate:packed.sourceDate,territoryVersion:packed.territoryVersion,recordCount:packed.recordCount,districts:{},source:"Companies House Basic Company Data",attribution:"Contains public sector information licensed under the Open Government Licence v3.0. ONS postcode directory used for territory filtering.",scope:"Registered office district only; not verified trading premises or buying intent."};
 mkdirSync(directory,{recursive:true});if(readdirSync(directory).length)throw Error("Public asset output must be empty");
 const version=join(directory,packed.snapshot);mkdirSync(version);
 let total=0,count=0;
 for(const [d,rows] of groups){
  const raw=JSON.stringify({format:"maple-public-district-v1",snapshot:packed.snapshot,district:d,records:rows});
  const bytes=Buffer.byteLength(raw);
  if(bytes>MAX_DISTRICT_BYTES)throw Error("District exceeds 1 MiB limit: "+d);
  total+=bytes;count+=rows.length;
  if(total>MAX_TOTAL_BYTES)throw Error("Public assets exceed total bound");
  writeFileSync(join(version,d+".json"),raw,{mode:0o644});
  manifest.districts[d]={count:rows.length,bytes,sha256:digest(raw)};
 }
 if(count!==packed.recordCount||groups.size>300)throw Error("Public asset totals mismatch");
 for(const [d,meta] of Object.entries(manifest.districts)){
  const raw=readFileSync(join(version,d+".json"),"utf8"),page=JSON.parse(raw);
  if(digest(raw)!==meta.sha256||Buffer.byteLength(raw)!==meta.bytes||page.records.length!==meta.count)throw Error("Readback mismatch");
 }
 writeFileSync(join(directory,"manifest.json"),JSON.stringify(manifest),{mode:0o644});
 console.log("ATLAS_STATIC_READY "+JSON.stringify({snapshot:manifest.snapshot,records:count,districts:groups.size,bytes:total,sa11:manifest.districts.SA11?.count||0,sourceDate:manifest.sourceDate}));
 return manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [input,territoryVersion,out]=process.argv.slice(2);
 writeStaticCatalogue(JSON.parse(readFileSync(input,"utf8")),territoryVersion,out);
}
