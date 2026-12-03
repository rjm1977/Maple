// Small, on-demand OpenStreetMap facility search. Read-only research shortlist.
export const industrialZones={"Neath and Port Talbot":[51.55,-3.91,51.72,-3.64],"Swansea":[51.59,-4.06,51.72,-3.86],"Bridgend":[51.47,-3.67,51.60,-3.47],"Cardiff and Newport":[51.43,-3.27,51.64,-2.90],"Llanelli":[51.64,-4.24,51.73,-4.05]};
const s=v=>typeof v==="string"?v.trim():"";
const clean=v=>s(v).slice(0,180);
const key=v=>s(v).toLowerCase().replace(/[^a-z0-9]/g,"");
export function normaliseIndustrial(elements,zone){
 const box=Object.hasOwn(industrialZones,zone)?industrialZones[zone]:null;if(!box)throw Error("Unknown search zone");
 const out=new Map();
 for(const e of Array.isArray(elements)?elements:[]){
  const t=e?.tags||{},type=e?.type,id=e?.id;
  if(!["node","way","relation"].includes(type)||!Number.isSafeInteger(id)||id<=0)continue;
  const lat=e.lat??e.center?.lat,lon=e.lon??e.center?.lon;
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<box[0]||lat>box[2]||lon<box[1]||lon>box[3])continue;
  if(t.disused==="yes"||t.abandoned==="yes"||t.demolished==="yes"||t["disused:man_made"]||t["abandoned:man_made"]||t.lifecycle==="disused")continue;
  const category=t.man_made==="works"?"Mapped production plant":t.man_made==="warehouse"||t.industrial==="warehouse"||t.building==="warehouse"?"Mapped warehouse":t.industrial==="logistics"?"Mapped logistics premises":"";
  const name=clean(t.operator||t.name);if(!category||!name||/^(unit\s*\d+|warehouse\s*\d*|factory|industrial estate|depot\s*\d*)$/i.test(name))continue;
  const sourceUrl="https://www.openstreetmap.org/"+type+"/"+id;
  out.set(type+":"+id,{name,category,operatorRecorded:!!s(t.operator),sourceUrl,lat,lon,qualification:["Verify current occupier and active trading from an independent source.","Confirm goods handling and lifting requirements before making an approach.","Identify the appropriate business contact."],intent:"Unknown"});
 }
 return [...out.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.sourceUrl.localeCompare(b.sourceUrl));
}
export async function scanIndustrial(zone,{fetcher=fetch,now=()=>new Date()}={}){
 const box=Object.hasOwn(industrialZones,zone)?industrialZones[zone]:null;if(!box)throw Error("Unknown search zone");
 const bbox=box.join(","),query='[out:json][timeout:8];(nwr["man_made"~"^(works|warehouse)$"]["name"]('+bbox+');nwr["man_made"~"^(works|warehouse)$"]["operator"]('+bbox+');nwr["industrial"~"^(warehouse|logistics)$"]["name"]('+bbox+');nwr["building"="warehouse"]["operator"]('+bbox+'););out center 201;';
 const result={source:"OpenStreetMap",zone,checkedAt:now().toISOString(),complete:false,scanned:0,facilities:[],error:"",scope:"Approximate search box, not a council boundary. Mapped facilities may be vacant, closed or mislabelled; occupier and buying intent unverified."};
 try{
  const response=await fetcher("https://overpass-api.de/api/interpreter",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json","User-Agent":"MapleWorkshop-FSI/1.0 (+https://github.com/rjm1977/Maple)"},body:new URLSearchParams({data:query}),redirect:"error",signal:AbortSignal.timeout(11000)});
  if(!response.ok)throw Error("HTTP "+response.status);
  const reader=response.body.getReader(),chunks=[];let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2_000_000){await reader.cancel();throw Error("Source response too large");}chunks.push(value);}
  const data=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(!Array.isArray(data.elements))throw Error("Invalid source");
  const rows=normaliseIndustrial(data.elements,zone);result.scanned=data.elements.length;result.facilities=rows.slice(0,100);result.complete=!data.remark&&data.elements.length<201&&rows.length<=100;if(data.remark)result.error="Source reported an incomplete query";
 }catch(e){result.error="Map source unavailable or request limited ("+(/HTTP \d+/.test(e.message)?e.message:e.name==="TimeoutError"||e.name==="AbortError"?"request deadline exceeded":e.cause?.code&&/^[A-Z0-9_]+$/.test(e.cause.code)?e.cause.code:"request failed")+"). No results inferred.";}
 return result;
}
export function industrialMatches(state,name){const k=key(name.replace(/\b(?:limited|ltd|plc|llp)\b/gi,""));return k?state.companies.filter(c=>key(s(c.name||c.companyName).replace(/\b(?:limited|ltd|plc|llp)\b/gi,""))===k).map(c=>c.id):[];}
