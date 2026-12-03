// FSA public establishment discovery. No CRM, rating scores, personal contacts or AI sent upstream.
const base="https://api.ratings.food.gov.uk";
const text=v=>typeof v==="string"?v.trim():"";
const key=v=>text(v).toLowerCase().replace(/[^a-z0-9]/g,"");
export const territories=["Neath Port Talbot","Swansea","Bridgend","Cardiff","Carmarthenshire","Newport","Caerphilly","Rhondda Cynon Taf","Powys","Pembrokeshire","Blaenau Gwent","Merthyr Tydfil","Torfaen","Monmouthshire","Vale of Glamorgan","Bristol","South Gloucestershire","Herefordshire"];
const categories=["Manufacturers/packers","Distributors/Transporters"];
const commercial=/\b(?:industrial estate|business park|trading estate|enterprise park|industrial park|distribution centre|warehouse|factory|unit\s+[a-z0-9]+|industrial unit)\b/i;
const legal=/\b(?:limited|ltd|plc|llp)\.?$/i;
export function normaliseHunter(rows,authority){
 const unique=new Map(),conflicts=new Set();
 for(const r of Array.isArray(rows)?rows:[]){
  const rawId=r?.FHRSID,id=typeof rawId==="number"?rawId:typeof rawId==="string"&&/^[1-9]\d*$/.test(rawId)?Number(rawId):NaN,name=text(r?.BusinessName),category=categories.find(x=>key(x)===key(r?.BusinessType));
  if(!Number.isSafeInteger(id)||id<=0||!name||!category||key(r?.LocalAuthorityName)!==key(authority))continue;
  const address=[r.AddressLine1,r.AddressLine2,r.AddressLine3,r.AddressLine4].map(text).filter(Boolean).join(", "),postcode=text(r.PostCode).toUpperCase();
  // Deliberately exclude residential/withheld/unknown premises and named sole traders; category is not fleet evidence.
  if(!commercial.test(address)||!legal.test(name)||!postcode||!/^\w{2,4}\s*\d[A-Z]{2}$/i.test(postcode))continue;
  const candidate={id:"fsa:"+id,sourceId:id,name:name.slice(0,180),category,authority,address:address.slice(0,300),postcode,sourceUrl:"https://ratings.food.gov.uk/business/"+id,reason:"Public register category and industrial premises",qualification:["Confirm the company is trading at this premises.","Confirm whether it handles pallets or operates lifting equipment.","Identify the responsible business contact and any genuine requirement."],intent:"Unknown"};
  const prior=unique.get(id);if(prior&&(prior.name!==candidate.name||prior.address!==candidate.address||prior.postcode!==candidate.postcode||prior.category!==candidate.category)){conflicts.add(id);unique.delete(id);}else if(!conflicts.has(id))unique.set(id,candidate);
 }
 return [...unique.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.sourceId-b.sourceId);
}
async function get(path,fetcher,signal){
 const url=new URL(path,base);if(url.origin!==base)throw Error("Invalid source");
 const res=await fetcher(url,{headers:{accept:"application/json","x-api-version":"2","accept-language":"en-GB"},redirect:"error",signal});
 if(!res.ok)throw Error("FSA HTTP "+res.status);
 const reader=res.body.getReader(),chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>3_000_000){await reader.cancel();throw Error("Response exceeds bound");}chunks.push(value);}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export async function scanHunter(authority,{fetcher=fetch,now=()=>new Date()}={}){
 if(!territories.includes(authority))throw Error("Unsupported territory");
 const signal=AbortSignal.timeout(11000),checkedAt=now().toISOString(),rows=[],failures=[];let scanned=0,complete=true;
 try{
  const [a,b]=await Promise.all([get("/Authorities/basic",fetcher,signal),get("/BusinessTypes/basic",fetcher,signal)]);
  const aid=a.authorities?.find(r=>key(r.Name)===key(authority))?.LocalAuthorityId;
  const types=categories.map(c=>({category:c,id:b.businessTypes?.find(r=>key(r.BusinessTypeName)===key(c))?.BusinessTypeId}));
  if(!Number.isInteger(aid)||types.some(x=>!Number.isInteger(x.id)))throw Error("Source catalogue changed");
  for(const {category,id} of types){
   try{
    for(let page=1;page<=2;page++){
     const q=new URLSearchParams({localAuthorityId:String(aid),businessTypeId:String(id),pageNumber:String(page),pageSize:"100",sortOptionKey:"alpha"});
     const d=await get("/Establishments?"+q,fetcher,signal);
     if(!Array.isArray(d.establishments)||!Number.isInteger(d.meta?.totalPages))throw Error("Unexpected source page");
     scanned+=d.establishments.length;rows.push(...d.establishments);
     if(page>=d.meta.totalPages)break;if(page===2)complete=false;
    }
   }catch{failures.push(category);complete=false;}
  }
 }catch{failures.push("Source catalogue");complete=false;}
 const matches=normaliseHunter(rows,authority);if(matches.length>100)complete=false;
 return {source:"Food Standards Agency FHRS",checkedAt,authority,scanned,complete,failures,prospects:matches.slice(0,100),scope:"Registered limited companies at explicitly industrial addresses in two food-sector categories. Not a full business directory; no forklift need or buying intent established.",attribution:"Contains public sector information licensed under the Open Government Licence v3.0."};
}
const companyKey=v=>key(text(v).replace(/\b(?:limited|ltd|plc|llp)\b/gi,""));
export function hunterIndex(state){
 const sources=new Set(state.activities.filter(a=>typeof a.hunterSourceId==="string").map(a=>a.hunterSourceId)),names=new Map();
 for(const c of state.companies){const k=companyKey(c.name||c.companyName);if(!k)continue;const ids=names.get(k)||[];ids.push(c.id);names.set(k,ids);}
 return p=>({captured:sources.has(p?.id),matches:[...(names.get(companyKey(p?.name))||[])]});
}
export function hunterMatch(state,p){return hunterIndex(state)(p);}
