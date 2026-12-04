// Read only. Today's explicit physical bookings are not evidence of current location.
import {closedTask,validDate} from "./intelligence.js";
import {postcodeOf,hasPin} from "./account-locations.js";
import {atlasGeoBounds,distanceKm} from "./atlas-geo.js";
import {atlasOneQuery} from "./atlas-one.js";
const types=new Set(["site-survey","part-ex-valuation","customer-visit","prospecting-day","site-visit"]);
const text=x=>typeof x==="string"?x.trim():"";
const inPilot=p=>p.longitude>=atlasGeoBounds[0]&&p.longitude<=atlasGeoBounds[2]&&p.latitude>=atlasGeoBounds[1]&&p.latitude<=atlasGeoBounds[3];
export function atlasDayContext(state,date){
 const anchors=[],seen=new Set();let unresolved=0,visits=0;
 if(!validDate(date))return {anchors,visits,unresolved};
 const sites=state.sites||[],companies=new Map((state.companies||[]).map(c=>[c.id,c])),deals=new Map((state.opportunities||[]).map(o=>[o.id,o]));
 for(const t of state.tasks||[]){
  if(!t||t.dueDate!==date||closedTask(t)||!types.has(t.eventType)||!t.calendarEvent)continue;
  visits++;
  const c=companies.get(t.companyId),opp=t.opportunityId?deals.get(t.opportunityId):null;
  if((t.companyId&&!c)||(t.opportunityId&&(!opp||opp.companyId!==t.companyId))||(t.siteId&&opp?.siteId&&t.siteId!==opp.siteId)){unresolved++;continue;}
  const sid=t.siteId||opp?.siteId||"";
  const linked=sid?sites.find(s=>s.id===sid&&s.companyId===t.companyId):null;
  if(sid&&!linked){unresolved++;continue;}
  const loc=text(t.location),explicit=postcodeOf({location:loc}),recorded=postcodeOf(linked);
  // Explicit postcode overrides only when it does not contradict a selected site.
  if(explicit&&recorded&&explicit!==recorded){unresolved++;continue;}
  // Do not infer a depot from the registered office or an arbitrary multi-site account.
  const pc=explicit||recorded;
  const parsed=atlasOneQuery(pc||loc);
  if(parsed.outsideArea||parsed.needsArea||parsed.query||(!parsed.districtPrefix&&!parsed.districts)){unresolved++;continue;}
  const anchor={postcode:parsed.postcode||"",districts:parsed.districts||[parsed.districtPrefix],point:null};
  if(linked&&recorded&&recorded===anchor.postcode&&hasPin(linked)&&text(linked.geocodedPostcode).replace(/\s/g,"").toUpperCase()===recorded.replace(/\s/g,"")){
   const p={latitude:Number(linked.lat),longitude:Number(linked.lng)};
   if(inPilot(p))anchor.point=p;
  }
  const key=JSON.stringify(anchor);if(!seen.has(key)){seen.add(key);anchors.push(anchor);}
 }
 return {anchors,visits,unresolved};
}
export function atlasDayMatch(row,anchors){
 if(!Array.isArray(anchors)||!anchors.length)return null;
 let best=null;
 for(const a of anchors){
  const distance=a.point?distanceKm(a.point,row):null;
  const districtMatch=a.districts.some(d=>/\d/.test(d)?row.district===d:row.district.startsWith(d));
  if(distance!==null?distance>4.828032:!districtMatch)continue;
  const exact=!!a.postcode&&postcodeOf({address:row.site})===a.postcode;
  const candidate={exact,distance,weight:exact?300:distance!==null?200-Math.round(distance*10):100};
  if(!best||candidate.weight>best.weight)best=candidate;
 }
 return best;
}
