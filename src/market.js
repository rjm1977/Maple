// Public procurement only. No CRM records, credentials or customer data sent upstream.
const str=v=>typeof v==="string"?v.trim():"";
const arr=v=>Array.isArray(v)?v:[];
const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?v:"";
const fit=/\b(fork[\s-]?lifts?|fork[\s-]?trucks?|teletruks?|telehandlers?|pallet[\s-]?trucks?|reach[\s-]?trucks?|material[s]?[\s-]handling equipment|forklift operator training|counterbalance trucks?)\b/i;
const areas=/\b(wales|cymru|swansea|neath|port talbot|bridgend|cardiff|newport|carmarthenshire|pembrokeshire|ceredigion|powys|rhondda|caerphilly|merthyr|blaenau gwent|monmouthshire|torfaen|bristol|south gloucestershire|herefordshire|hereford)\b/i;
const regions=/^(UKL|UKK1|UKG11)/i;
const cls=i=>[i?.classification,...arr(i?.additionalClassifications)].filter(Boolean);
const cpv=c=>/^(424151|424152|424153|424189|424195)/.test(str(c?.id));
const regionMatch=a=>areas.test([a?.locality,a?.region,a?.countryName].filter(Boolean).join(" "))||regions.test(str(a?.region));
const stamp=r=>Date.parse(r?.date)||0;
export function normaliseMarket(releases,now=new Date()){
 const latest=new Map();
 for(const r of arr(releases)){if(!str(r?.ocid)||!str(r?.id)||!date(r.date))continue;const k=r.ocid,prev=latest.get(k);if(!prev||stamp(r)>stamp(prev)||stamp(r)===stamp(prev)&&str(r.id)>str(prev.id))latest.set(k,r);}
 const rows=[];
 for(const r of latest.values()){
  const t=r.tender||{},items=[...arr(t.items),...arr(t.lots).flatMap(l=>arr(l.items))],classifications=items.flatMap(cls);
  const title=str(t.title||r.planning?.rationale),description=str(t.description),matching=title.match(fit)||description.match(fit)||items.map(i=>str(i.description).match(fit)).find(Boolean),code=classifications.find(cpv);
  if(!title||!matching&&!code)continue;
  const buyer=str(r.buyer?.name)||str(arr(r.parties).find(p=>arr(p.roles).includes("buyer"))?.name);if(!buyer)continue;
  const buyerParty=arr(r.parties).find(p=>p.id===r.buyer?.id)||arr(r.parties).find(p=>arr(p.roles).includes("buyer"));
  const deliver=[...items.flatMap(i=>arr(i.deliveryAddresses)),...arr(t.lots).flatMap(l=>arr(l.deliveryAddresses))];
  const deliveryRegions=[...items.flatMap(i=>arr(i.deliveryLocations)),...arr(t.lots).flatMap(l=>arr(l.deliveryLocations))];
  const delivery=deliver.some(regionMatch)||deliveryRegions.some(l=>regions.test(str(l?.gazetteer?.identifiers?.[0]||l?.id))||areas.test(str(l?.description)));
  const buyerLocal=regionMatch(buyerParty?.address)||areas.test(buyer);
  if(!delivery&&!buyerLocal)continue;
  const tags=arr(r.tag).map(x=>String(x).toLowerCase()),status=str(t.status).toLowerCase(),deadline=date(t.tenderPeriod?.endDate),closed=["cancelled","unsuccessful","withdrawn","complete"].includes(status)||tags.some(x=>x.includes("cancel"));
  const award=tags.some(x=>x.includes("award")||x.includes("contract"))||arr(r.awards).length>0||arr(r.contracts).length>0;
  const planning=tags.some(x=>x.includes("planning"));
  const suppliers=[...new Set(arr(r.awards).filter(a=>a.status==="active").flatMap(a=>arr(a.suppliers).map(s=>str(s.name))).filter(Boolean))];
  const ends=arr(r.contracts).filter(c=>c.status==="active").map(c=>date(c.period?.endDate)).filter(Boolean).sort();
  const stage=closed?"Historical / closed":award?"Award / contract intelligence":planning?"Early planning signal":deadline&&Date.parse(deadline)<=now.getTime()?"Deadline passed":status==="active"&&deadline?"Published tender · check deadline":"Published notice · verify status";
  const sourceUrl=/^\d{6}-\d{4}$/.test(r.id)?"https://www.find-tender.service.gov.uk/Notice/"+r.id:"https://www.find-tender.service.gov.uk/Search";
  rows.push({id:r.ocid,releaseId:r.id,title:title.slice(0,240),buyer:buyer.slice(0,180),published:r.date,deadline,stage,reason:matching?"Matched wording: "+matching[0]:"Relevant CPV: "+str(code.id),area:delivery?"Regional delivery evidence":"Regional buyer address/name; delivery unverified",locality:str(buyerParty?.address?.locality).slice(0,100),sourceUrl,suppliers:suppliers.slice(0,5),contractEnds:ends.slice(0,5),rank:stage==="Published tender · check deadline"?0:planning&&!closed?1:award&&!closed?2:3});
 }
 return rows.sort((a,b)=>a.rank-b.rank||(a.deadline||"9999").localeCompare(b.deadline||"9999")||b.published.localeCompare(a.published)).slice(0,30);
}
const endpoint="https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages";
let cached=null,inflight=null;
async function scan(){
 const started=Date.now(),now=new Date(),from=new Date(started-72*3600000).toISOString().slice(0,19),all=[];let next=endpoint+"?limit=100&updatedFrom="+encodeURIComponent(from),pages=0,error="",complete=false;
 while(next&&pages<4&&Date.now()-started<8500){
  try{
   const u=new URL(next);if(u.origin!=="https://www.find-tender.service.gov.uk"||u.pathname!=="/api/1.0/ocdsReleasePackages")throw Error("Invalid pagination");
   const remaining=Math.max(100,8500-(Date.now()-started));
   const res=await fetch(u,{signal:AbortSignal.timeout(remaining),redirect:"error",headers:{accept:"application/json"}});if(!res.ok)throw Error("Source HTTP "+res.status);
   const reader=res.body.getReader();let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8_000_000){await reader.cancel();throw Error("Response exceeds scan limit");}chunks.push(value);}
   const data=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(!Array.isArray(data.releases))throw Error("Unexpected source format");
   all.push(...data.releases);pages++;next=typeof data.links?.next==="string"?data.links.next:"";complete=!next;
  }catch(e){error="Public feed unavailable or scan interrupted";break;}
 }
 return {source:"Find a Tender",checkedAt:now.toISOString(),windowHours:72,scanned:all.length,pages,complete,error,signals:normaliseMarket(all,now),scope:"Wales, Bristol/South Gloucestershire and Herefordshire; regional buyer or delivery evidence. Limited scan, not exhaustive. Verify latest notice before acting.",wales:"Sell2Wales direct search available; API connection not verified."};
}
export async function marketScan(){
 if(cached&&Date.now()-cached.at<15*60000)return cached.result;
 if(inflight)return inflight;
 inflight=scan().then(result=>{if(result.pages)cached={at:Date.now(),result};return result;}).finally(()=>{inflight=null;});return inflight;
}
