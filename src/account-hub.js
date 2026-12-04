// Derived account relationship map. One canonical CRM, no invented sale or extra copy.
import {commercialCortex} from "./commercial-cortex.js";
import {validRecordScope,validDate,closedDeal,wonDeal,dealLifecycle,quotedAmount,quotationBasis,financialMeaning,portfolioFinance,closedTask,activeEquipment,historyDate} from "./intelligence.js";
import {addressOf,directionsUrl,hasPin} from "./account-locations.js";
export const arms=[
 ["sales","Truck sales",["new truck sale","used truck sale"]],
 ["hire","Hire & finance",["hire","short term hire","short-term hire","contract hire","long term hire","finance","lease"]],
 ["service","Service",["service","servicing","service contract","maintenance"]],
 ["loler","LOLER",["loler","thorough examination"]],
 ["training","Training",["training","operator training"]],
 ["parts","Parts",["parts","spare parts"]]
];
const str=x=>typeof x==="string"?x.trim().slice(0,400):"";
const norm=x=>str(x).toLowerCase().replace(/\s+/g," ");
const title=r=>str(r.title||r.name||[r.make,r.model].filter(Boolean).join(" "))||"Recorded item";
const deal=r=>({id:r.id,title:title(r),kind:str(r.kind),stage:str(r.stage||r.status),quote:quotedAmount(r),basis:quotationBasis(r),quotedAt:str(r.quotedAt),booked:financialMeaning(r).bookedTotal,closedAt:str(r.closedAt),nextAction:str(r.nextAction)});
export function accountHub(state,id,today){
 const c=state.companies.find(r=>r.id===id);if(!c||!validDate(today))return null;
 const own=k=>state[k].filter(r=>r.companyId===id&&validRecordScope(state,r));
 const allDeals=own("opportunities").filter(r=>!dealLifecycle(r).conflict);
 const open=allDeals.filter(r=>!closedDeal(r)),won=allDeals.filter(wonDeal);
 const equipment=own("equipment").filter(activeEquipment).map(e=>({id:e.id,title:title(e),supplier:str(e.incumbentSupplier),relationship:str(e.supplierRelationship),serviceDue:str(e.serviceDueDate),contractEnd:str(e.contractEndDate),siteId:str(e.siteId)}));
 const coverage=arms.map(([key,label,kinds])=>{
  const history=won.filter(r=>kinds.includes(norm(r.kind))),pipeline=open.filter(r=>kinds.includes(norm(r.kind)));
  // Explicit, dated scope-specific evidence only. A won deal is historical, not proof of a current agreement.
  const entries=own("activities").filter(a=>a.type==="relationship-evidence"&&a.relationshipArm===key&&["active","not-supplied","unknown"].includes(a.relationshipStatus)&&historyDate(a.createdAt)&&historyDate(a.createdAt)<=today&&str(a.notes)).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))||a.id.localeCompare(b.id));
  const latest=entries[0],ambiguous=entries.some(a=>a.createdAt===latest?.createdAt&&a.relationshipStatus!==latest?.relationshipStatus);
  // Account-wide explicit statement only. A single depot is not evidence for every site.
  const explicit=entries.find(a=>!a.siteId);
  const conflict=ambiguous||!!explicit&&entries.some(a=>a.siteId&&a.relationshipStatus!==explicit.relationshipStatus&&String(a.createdAt)>=String(explicit.createdAt));
  const status=conflict?"review":explicit?.relationshipStatus==="active"?"active":pipeline.length?"opportunity":explicit?.relationshipStatus==="not-supplied"?"not-supplied":history.length?"historical":"unknown";
  return {key,label,status,openCount:pipeline.length,wonCount:history.length,summary:status==="active"?"Recorded supply":status==="opportunity"?pipeline.length+" live "+(pipeline.length===1?"opportunity":"opportunities"):status==="historical"?"Previous sale":status==="not-supplied"?"Confirmed not supplied":status==="review"?"Check evidence":"Not established",open:pipeline.map(deal),history:history.map(deal),evidence:entries.slice(0,5).map(a=>({date:historyDate(a.createdAt),notes:str(a.notes),siteId:str(a.siteId),status:a.relationshipStatus}))};
 });
 const cortex=commercialCortex(state,today);
 const next=cortex.account(id).find(a=>!a.scopeIssue);
 const fallback=coverage.find(a=>a.status==="not-supplied");
 const action=next?{title:next.title,reason:next.reason,preparation:next.preparation,evidence:next.evidence.map(e=>({collection:e.collection,facts:e.facts.slice(0,5)})),kind:next.decisionType}:fallback?{title:"Explore "+fallback.label.toLowerCase(),reason:"Recorded non-supply; establish whether the customer has a requirement.",preparation:["Ask who currently supplies this service and when it is reviewed."],kind:"suggestion",evidence:[]}:null;
 const sites=own("sites").map(s=>({id:s.id,name:str(s.name)||"Recorded site",address:addressOf(s).slice(0,400),postcode:str(s.postcode),pin:hasPin(s)?{lat:Number(s.lat),lng:Number(s.lng)}:null,directions:directionsUrl(s),verification:"Recorded CRM site; confirm before travel"}));
 const contacts=own("contacts").map(r=>({id:r.id,name:str(r.name)||"Unnamed contact",role:str(r.jobTitle||r.buyingRole),phone:str(r.phone),email:str(r.email),siteId:str(r.siteId)}));
 return {id,name:str(c.name||c.companyName)||"Unnamed account",industry:str(c.industry||c.sector),type:str(c.recordType||c.type)||"Account",district:str(c.registeredOfficeDistrict),coverage,action,contacts,sites,equipment,quotes:open.filter(o=>["quoted","negotiation"].includes(norm(o.stage||o.status))).map(deal),opportunities:open.map(deal),finance:portfolioFinance(open.filter(o=>["quoted","negotiation"].includes(norm(o.stage||o.status)))),tasks:own("tasks").filter(t=>!closedTask(t)).map(t=>({title:title(t),due:str(t.dueDate),notes:str(t.notes)})),unclassified:open.filter(o=>!arms.some(a=>a[2].includes(norm(o.kind)))).length};
}
