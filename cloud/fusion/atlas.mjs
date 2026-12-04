import {atlasCommercialBrief} from "../../src/atlas-commercial.js";
const enc=new TextEncoder();
const clean=(x,n=180)=>typeof x==="string"?x.trim().slice(0,n):"";
const norm=x=>clean(x).toUpperCase().replace(/\s+/g,"");
const allowed=/^(?:SA|CF|NP|BS|HR|LD)\d{1,2}[A-Z]?$/;
const districts=/^([A-Z]{1,2}\d{1,2}[A-Z]?)(?:\d[A-Z]{2})?$/;
const authorities=new Set(["neath port talbot","swansea","bridgend","cardiff","carmarthenshire","newport","caerphilly","rhondda cynon taf","powys","pembrokeshire","blaenau gwent","merthyr tydfil","torfaen","monmouthshire","vale of glamorgan","bristol, city of","bristol","south gloucestershire","herefordshire, county of","herefordshire","ceredigion"]);
export function postcode(raw){const s=norm(raw);const m=s.match(districts);if(!m||!allowed.test(m[1]))return null;return {district:m[1],full:s!==m[1]?s.slice(0,-3)+" "+s.slice(-3):null};}
const districtOf=x=>postcode(x)?.district;
// The FSA publishes trading names, often without legal company suffixes.
const commercial=/\b(?:industrial estate|business park|trading estate|enterprise park|industrial park|distribution cent(?:re|er)|warehouse|factory|unit\s+[a-z0-9]+|industrial unit)\b/i;
const category=x=>/manufacturers\/packers/i.test(x)?"Food production":/distributors\/transporters/i.test(x)?"Distribution":"";
export function foodRows(rows,district){const out=new Map();for(const r of Array.isArray(rows)?rows:[]){
 const id=Number(r.FHRSID),name=clean(r.BusinessName),pc=clean(r.PostCode),cat=category(clean(r.BusinessType)),address=[r.AddressLine1,r.AddressLine2,r.AddressLine3,r.AddressLine4].map(x=>clean(x)).filter(Boolean).join(", ");
 if(!Number.isSafeInteger(id)||id<=0||!cat||!name||!commercial.test(address)||districtOf(pc)!==district||!authorities.has(clean(r.LocalAuthorityName).toLowerCase()))continue;
 out.set("fsa:"+id,{id:"fsa:"+id,name,address:address.slice(0,300),postcode:pc,category:cat,score:cat==="Distribution"?9:8,source:"FSA establishment register",sourceUrl:"https://ratings.food.gov.uk/business/"+id,reason:cat==="Distribution"?"Listed distributor at an industrial address; explore loading and pallet movement.":"Listed food producer at an industrial address; explore indoor materials handling.",next:"Who looks after your materials handling equipment, and when is the fleet next reviewed?",phone:"",premises:"Listed industrial establishment; legal identity and current occupier not independently verified"});
 }return [...out.values()];}
export function companyRows(rows,district){const out=new Map();for(const r of Array.isArray(rows)?rows:[]){
 const number=clean(r.company_number),name=clean(r.company_name),a=r.registered_office_address||{},pc=clean(a.postal_code),brief=atlasCommercialBrief(r.sic_codes);
 if(!/^[A-Z0-9]{8}$/.test(number)||!name||r.company_status!=="active"||districtOf(pc)!==district||brief.weight<5)continue;
 const address=[a.address_line_1,a.address_line_2,a.locality,a.region].map(x=>clean(x)).filter(Boolean).join(", ").slice(0,300);
 out.set("ch:"+number,{id:"ch:"+number,name,address,postcode:pc,category:"Registered industrial activity",score:brief.weight,source:"Companies House",sourceUrl:"https://find-and-update.company-information.service.gov.uk/company/"+number,reason:brief.reason,next:brief.question,phone:"",premises:"Registered office only; confirm trading site before visiting"});
 }return [...out.values()];}
function dedup(rows){const seen=new Set();return rows.sort((a,b)=>b.score-a.score||Number(b.id.startsWith("fsa:"))-Number(a.id.startsWith("fsa:"))||a.name.localeCompare(b.name)).filter(x=>{const k=x.name.toLowerCase().replace(/\b(limited|ltd|plc|llp)\b/g,"").replace(/[^a-z0-9]/g,"")+"|"+norm(x.postcode);if(seen.has(k))return false;seen.add(k);return true;}).slice(0,15);}
async function get(url,options={},fetcher=fetch){const r=await fetcher(url,{...options,redirect:"error",signal:AbortSignal.timeout(9000)});if(!r.ok)throw Error("Source HTTP "+r.status);const rd=r.body?.getReader();if(!rd)throw Error("Missing source body");let n=0,raw="";const dec=new TextDecoder();while(true){const {done,value}=await rd.read();if(done)break;n+=value.byteLength;if(n>750000){await rd.cancel();throw Error("Source response too large");}raw+=dec.decode(value,{stream:true});}return JSON.parse(raw+dec.decode());}
export async function discover(input,env,fetcher=fetch){
 const p=postcode(input);if(!p)throw Error("Enter a supported postcode such as SA11 or CF31. No nationwide searches.");
 const geo=await get("https://api.postcodes.io/"+(p.full?"postcodes/":"outcodes/")+encodeURIComponent(p.full||p.district),{},fetcher);
 const admins=Array.isArray(geo.result?.admin_district)?geo.result.admin_district:[geo.result?.admin_district];
 if(!admins.some(a=>authorities.has(clean(a).toLowerCase()))||(p.full&&norm(geo.result?.postcode)!==norm(p.full)))throw Error("Postcode is outside the supported territory or not verified.");
 const sources=[],rows=[];
 try{const headers={Accept:"application/json","x-api-version":"2","accept-language":"en-GB"};const catalogue=await get("https://api.ratings.food.gov.uk/BusinessTypes/basic",{headers},fetcher);
 const types=(catalogue.businessTypes||[]).filter(t=>category(t.BusinessTypeName)&&Number.isInteger(t.BusinessTypeId));if(types.length!==2)throw Error("Category catalogue incomplete");
 const results=await Promise.allSettled(types.map(async t=>{const q=new URLSearchParams({address:p.district,businessTypeId:String(t.BusinessTypeId),pageNumber:"1",pageSize:"100"});const d=await get("https://api.ratings.food.gov.uk/Establishments?"+q,{headers},fetcher);if(!Array.isArray(d.establishments))throw Error("Unexpected register response");return {rows:foodRows(d.establishments,p.district),scanned:d.establishments.length,partial:Number(d.meta?.totalPages)>1};}));
 for(const r of results)if(r.status==="fulfilled")rows.push(...r.value.rows);
 sources.push({name:"Food Standards Agency",status:results.every(r=>r.status==="fulfilled"&&!r.value.partial)?"live":results.some(r=>r.status==="fulfilled")?"partial":"unavailable",scanned:results.reduce((n,r)=>n+(r.status==="fulfilled"?r.value.scanned:0),0)});
 }catch(e){sources.push({name:"Food Standards Agency",status:"unavailable"});console.warn("Atlas FSA failed:",e?.name,e?.message); }
 if(env.COMPANIES_HOUSE_API_KEY){try{const q=new URLSearchParams({location:p.district,company_status:"active",sic_codes:"10110,10120,10390,10890,16100,16230,22290,25110,25620,25990,28220,31090,38320,49410,52103,52102,52290,46900",size:"100"});const d=await get("https://api.company-information.service.gov.uk/advanced-search/companies?"+q,{headers:{Authorization:"Basic "+btoa(env.COMPANIES_HOUSE_API_KEY+":")}},fetcher);if(!Array.isArray(d.items))throw Error("Unexpected company response");rows.push(...companyRows(d.items,p.district));sources.push({name:"Companies House",status:Number(d.hits)>100?"partial":"live"});}catch{sources.push({name:"Companies House",status:"unavailable"});}}else sources.push({name:"Companies House",status:"not connected"});
 return {district:p.district,requested:p.full||p.district,scope:"Postal district, not exact walking distance. Sector fit is not confirmed buying intent.",checkedAt:new Date().toISOString(),sources,prospects:dedup(rows),attribution:"FSA data: Open Government Licence v3.0. Companies House data: Open Government Licence."};
}
export async function atlasSearch(input,env,{fetcher=fetch,now=()=>new Date()}={}){
 const p=postcode(input);if(!p)return {status:400,error:"Enter a postcode in the supported sales territory, e.g. SA11."};
 const time=now(),day=time.toISOString().slice(0,10);
 const cached=await env.DB.prepare("SELECT payload,checked_at FROM fusion_atlas_cache WHERE district=?").bind(p.district).first();
 const age=cached?time.getTime()-Date.parse(cached.checked_at):Infinity;
 const fresh=cached&&age>=0&&age<86400000;
 // Exact postcodes are never silently authorised by a district cache.
 // A district-only lookup uses no upstream allowance if fresh data exists.
 if(fresh&&!p.full)return {status:200,...JSON.parse(cached.payload),requested:p.district,cached:true};
 const cap=await env.DB.prepare("INSERT INTO fusion_atlas_budget(day,calls) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET calls=calls+1 WHERE calls<15").bind(day).run();
 const fallback=()=>cached&&!p.full?{status:200,...JSON.parse(cached.payload),requested:p.district,cached:true,stale:true,warning:"Showing previously researched district data. Refresh unavailable; confirm current trading details."}:null;
 if(cap.meta?.changes!==1)return fallback()||{status:429,error:"Today's research allowance is used. Try a previously researched district without a full postcode."};
 if(fresh&&p.full){
  try{
   const geo=await get("https://api.postcodes.io/postcodes/"+encodeURIComponent(p.full),{},fetcher);
   const admin=geo.result?.admin_district;
   if(!authorities.has(clean(admin).toLowerCase())||norm(geo.result?.postcode)!==norm(p.full))return {status:400,error:"Full postcode is not verified in the supported territory."};
   return {status:200,...JSON.parse(cached.payload),requested:p.full,cached:true};
  }catch{return {status:503,error:"Full postcode could not be verified. Try a district search instead."};}
 }
 let data;try{data=await discover(p.full||p.district,env,fetcher);}catch(e){console.warn("Atlas discovery failed:",e?.name,e?.message);return fallback()||{status:503,error:"Postcode or data source could not be verified. No businesses were invented."};}
 if(!data.sources.some(s=>["live","partial"].includes(s.status)))return fallback()||{status:503,error:"No live business source responded. No businesses were invented."};
 await env.DB.prepare("INSERT INTO fusion_atlas_cache(district,payload,checked_at) VALUES(?,?,?) ON CONFLICT(district) DO UPDATE SET payload=excluded.payload,checked_at=excluded.checked_at").bind(p.district,JSON.stringify(data),data.checkedAt).run();
 return {status:200,...data,cached:false};
}
