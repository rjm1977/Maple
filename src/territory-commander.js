import {identityIndex,reviewName,contactReviewIndex} from "./maple-identity.js";
// Territory Commander: evidence-first, read-only planning. Never schedules appointments or infers revenue.
import {validDate,closedTask} from "./intelligence.js";
import {hasPin} from "./account-locations.js";
import {distanceKm,geoSectors} from "./atlas-geo.js";
const text=v=>typeof v==="string"?v.trim():"";
const scope=(t,sites,deals)=>{if(t.siteId&&sites.get(t.siteId)?.companyId!==t.companyId)return false;if(!t.opportunityId)return true;const d=deals.get(t.opportunityId);return !!d&&d.companyId===t.companyId&&(!t.siteId||!d.siteId||t.siteId===d.siteId);};
const label=c=>text(c?.name||c?.companyName)||"Unnamed account";
const visitKinds=new Set(["site-survey","customer-visit","part-ex-valuation","prospecting-day","site-visit"]);
const clock=v=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)?v:"";
const validPoint=p=>p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180;
const coordinate=s=>({latitude:Number(s.lat),longitude:Number(s.lng)});
const guides={
 manufacturing:{hypotheses:["Counterbalance or production handling equipment","Attachments for unusual or long loads"],questions:["What materials move between goods-in, production and dispatch?","What are the maximum load weight, dimensions, lift height and operating environment?","What equipment is already installed, and when are replacement, service or hire decisions due?"]},
 logistics:{hypotheses:["Warehouse reach trucks, pallet trucks or stackers"],questions:["What pallet throughput, racking height and aisle widths are typical?","What shifts, travel distances and charging arrangements are involved?","Who manages the fleet, service and upcoming contract renewals?"]},
 wholesale:{hypotheses:["Goods-in and dispatch handling equipment"],questions:["What goods are handled, and how are vehicles loaded and unloaded?","Are loads unusually long, heavy or irregular?","What existing equipment and contract arrangements are in place?"]},
 waste:{hypotheses:["Heavy-duty handling equipment or specialist attachments"],questions:["What waste streams and loads are handled, and where?","What ground conditions, debris, visibility and operating hazards apply?","What current fleet and maintenance arrangements are in place?"]}
};
export function qualificationGuide(sector){
 const g=guides[sector];
 return {hypotheses:g?[...g.hypotheses]:[],questions:["Confirm the current business, trading premises and appropriate business contact.",...(g?g.questions:["Establish whether materials handling is relevant before discussing equipment."])],disclaimer:"Industry-based questions only. No confirmed equipment need, specification, suitability or buying intent."};
}
export function territoryAnchors(state,geo){
 const companies=new Map(state.companies.map(c=>[c.id,c]));
 const sites=state.sites.filter(s=>companies.has(s.companyId)&&hasPin(s)).map(s=>({id:"site:"+s.id,name:label(companies.get(s.companyId))+" · "+(text(s.name)||"Recorded depot"),kind:"crm-site",companyId:s.companyId,...coordinate(s)}));
 // Mapped locations are reference anchors, never appointments or verified destinations.
 const mapped=(geo?.records||[]).filter(validPoint).map(s=>({id:"geo:"+s.id,name:s.name+" · mapped research location",kind:"research-location",latitude:s.latitude,longitude:s.longitude}));
 return [...sites,...mapped];
}
export function prepareTerritory(state,geo,{date,anchorId="",radius=3,minutes=60,objective="balanced"}={}){
 if(!validDate(date)||![1,3,5,10].includes(radius)||![15,30,60,90,120].includes(minutes)||!["balanced","hunter","revenue"].includes(objective))throw Error("Choose a valid day, research budget, radius and objective.");
 const companies=new Map(state.companies.map(c=>[c.id,c])),sites=new Map(state.sites.map(s=>[s.id,s])),deals=new Map(state.opportunities.map(o=>[o.id,o])),identity=identityIndex(state.companies),contactReview=contactReviewIndex(state),sourceSeen=new Set(),tasksByAccount=new Map();
 for(const a of state.activities)if(typeof a.overturePlaceId==="string")sourceSeen.add(a.overturePlaceId);
 const commitments=[],needsReview=[];
 for(const t of state.tasks){
  if(closedTask(t))continue;
  const c=companies.get(t.companyId),kind=text(t.eventType||t.category||t.type).toLowerCase(),dated=validDate(t.dueDate),appointment=visitKinds.has(kind)||Boolean(t.calendarEvent);
  const row={taskId:t.id,companyId:t.companyId||"",companyName:label(c),title:text(t.title)||"Follow-up",due:dated?t.dueDate:"",time:t.allDay?"":clock(t.startTime||t.time),appointment,kind,hold:!c||!!contactReview(c.id)||!scope(t,sites,deals),source:t.leadIntakeSource||""};
  if(!dated){needsReview.push({...row,reason:"Choose or correct due date"});continue;}
  if(t.dueDate>date)continue;
  if(!c||!scope(t,sites,deals)){needsReview.push({...row,reason:"Check company/depot/opportunity association"});continue;}
  row.status=t.dueDate<date?"Overdue": "Due on selected day";
  if(row.hold)row.reason="Check contact restrictions before action";
  commitments.push(row);
  const a=tasksByAccount.get(c.id)||[];a.push(row);tasksByAccount.set(c.id,a);
 }
 commitments.sort((a,b)=>(a.due===date&&a.appointment&&a.time?0:a.due<date?1:a.appointment?2:3)-(b.due===date&&b.appointment&&b.time?0:b.due<date?1:b.appointment?2:3)||a.due.localeCompare(b.due)||a.time.localeCompare(b.time)||a.taskId.localeCompare(b.taskId));
 const anchors=territoryAnchors(state,geo),anchor=anchors.find(a=>a.id===anchorId)||null;
 if(anchorId&&!anchor)throw Error("Selected reference point is no longer available.");
 const candidates=[],existing=[],held=[];let excluded=0;
 if(anchor&&geo){
  for(const r of geo.records){
   if(!validPoint(r)||r.premisesVerified!==false||r.legalIdentityVerified!==false||r.buyingIntent!=="Unknown"||!Object.hasOwn(geoSectors,r.sector))continue;
   if(anchor.id==="geo:"+r.id)continue;
   const distance=distanceKm(anchor,r);if(distance>radius)continue;
   const ids=identity.lookup(r.name,r.suggestedCompanyNumber).all.map(c=>c.id);
   const entry={id:r.id,name:r.name,sector:r.sector,distance,source:"Overture Maps Places",researchStatus:r.researchStatus,possibleAccountIds:ids,guide:qualificationGuide(r.sector),verified:false,estimatedPreparationMinutes:15};
   if(sourceSeen.has(r.id)||ids.some(id=>contactReview(id))){excluded++;continue;}
   if(ids.length){existing.push({...entry,reason:"Possible existing account; review identity before contact",dueTasks:ids.flatMap(id=>tasksByAccount.get(id)||[]).length});continue;}
   if(r.operatingStatus!=="open"){held.push({...entry,reason:"Operating status unknown; verify before planning"});continue;}
   candidates.push({...entry,reason:"Mapped industrial location; independent qualification required"});
  }
 }
 const order=(a,b)=>a.distance-b.distance||a.name.localeCompare(b.name)||a.id.localeCompare(b.id);
 candidates.sort(order);existing.sort((a,b)=>b.dueTasks-a.dueTasks||order(a,b));held.sort(order);
 // Only allocate explicitly declared preparation time, never travel or appointment time.
 const capacity=Math.floor(minutes/15),pool=objective==="revenue"?existing:objective==="hunter"?candidates:[...existing.slice(0,Math.ceil(capacity/2)),...candidates,...existing.slice(Math.ceil(capacity/2))];
 const selected=[],groups=new Set(),ids=new Set();for(const r of pool){const group=r.possibleAccountIds.length?"account:"+[...r.possibleAccountIds].sort().join(","):"name:"+reviewName(r.name);if(groups.has(group)||ids.has(r.id))continue;groups.add(group);ids.add(r.id);selected.push(r);if(selected.length>=capacity)break;}
 return {date,anchor,objective,minutes,radius,commitments,needsReview,selected,available:{newResearch:candidates.length,possibleExisting:existing.length,operatingStatusUnknown:held.length,excluded},unusedMinutes:minutes-selected.length*15,geoAvailable:!!geo,limitations:["Preparation time is a planning assumption of 15 minutes per candidate; not measured.","Distances are straight-line estimates, not driving times.","No appointment is booked, no route promised and no sales requirement inferred.","Check existing contact restrictions and independently verify business identity and premises before outreach."]};
}
