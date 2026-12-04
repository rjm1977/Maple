import {identityIndex,protectResearchTask} from "./maple-identity.js";
// Local research priority, not a buying probability. No CRM data leaves the browser.
import {hunterMatch,hunterIndex} from "./hunter.js";
import {validDate} from "./intelligence.js";
const text=v=>typeof v==="string"?v.trim():"";
const direct=/\b(?:warehouse|factory|distribution centre|distribution center)\b/i,industrial=/\b(?:industrial estate|industrial park|trading estate|enterprise park|business park|industrial unit)\b/i;
const valid=p=>p&&typeof p.id==="string"&&/^fsa:[1-9]\d*$/.test(p.id)&&p.sourceUrl==="https://ratings.food.gov.uk/business/"+p.id.slice(4)&&["Manufacturers/packers","Distributors/Transporters"].includes(p.category)&&text(p.name)&&/\b(?:limited|ltd|plc|llp)\.?$/i.test(text(p.name))&&/^[A-Z]{1,2}\d[A-Z0-9]?\s*\d[A-Z]{2}$/i.test(text(p.postcode))&&(direct.test(text(p.address))||industrial.test(text(p.address))||/\bunit\s+[a-z0-9]+\b/i.test(text(p.address)));
export function prospectBrief(p){
 if(!valid(p))return null;
 const location=direct.test(p.address)?"Explicit factory, warehouse or distribution-centre wording":industrial.test(p.address)?"Industrial estate or business park wording":"Unit address wording only";
 const questions=p.category==="Distributors/Transporters"?["Is this an active goods-handling or distribution site?","Do you use forklift or pallet-handling equipment, and who looks after it?","Are there any planned replacement, hire, servicing or training requirements?"]:["Is this an active manufacturing or packing site?","How do you move incoming materials and finished goods, and who looks after handling equipment?","Are there any planned replacement, hire, servicing or training requirements?"];
 return {name:p.name,sourceUrl:p.sourceUrl,location,questions,qualification:[...questions,"Confirm the current occupier and the appropriate contact before outreach."],intent:"Unknown",subject:"Materials handling enquiry",draft:"Hello,\n\nI work with South Wales Fork Trucks and am researching businesses in the area to understand whether we can help with materials handling.\n\nWould you be able to point me towards the person responsible for forklift or pallet-handling equipment, if this is relevant to your site? We supply equipment, hire, servicing and training.\n\nKind regards",strength:direct.test(p.address)?2:industrial.test(p.address)?1:0};
}
export function hunterShortlist(state,prospects){
 const unique=new Set(),out=[],match=hunterIndex(state),seen=new Map(),conflicts=new Set();for(const p of Array.isArray(prospects)?prospects:[]){if(!valid(p))continue;const sig=JSON.stringify([p.name,p.address,p.postcode,p.category,p.sourceUrl]);if(seen.has(p.id)&&seen.get(p.id)!==sig)conflicts.add(p.id);else seen.set(p.id,sig);}
 for(const [index,p] of (Array.isArray(prospects)?prospects:[]).entries()){
  const brief=prospectBrief(p);if(!brief||unique.has(p.id)||conflicts.has(p.id))continue;unique.add(p.id);
  const m=match(p),status=m.captured?"recorded":m.matches.length?"existing":"new";
  out.push({index,prospect:p,brief,status,matches:m.matches});
 }
 const order={new:0,existing:1,recorded:2};
 return out.sort((a,b)=>order[a.status]-order[b.status]||b.brief.strength-a.brief.strength||a.prospect.name.localeCompare(b.prospect.name)||a.index-b.index);
}

// Build a complete, read-only mutation plan before touching local or remote state.
export function planHunterCapture(state,p,{choice,due,confirmed,today,now,makeId}){
 const b=prospectBrief(p);if(!b||confirmed!==true||!validDate(due)||!validDate(today)||due<today)throw Error("Confirm the source, matching account and a current or future date.");
 const m=hunterMatch(state,p);if(m.captured)throw Error("This establishment is already recorded.");
 const records=[];let c;
 if(choice==="new"){
  if(m.matches.length)throw Error("Review the existing account.");
  c={id:makeId(),name:p.name,companyName:p.name,recordType:"prospect",type:"prospect",status:"prospect",source:"FSA public register",originRole:"unknown",originConfirmed:false,createdAt:now,updatedAt:now};records.push(["companies",c]);
 }else{if(!identityIndex(state.companies).lookup(p.name).eligible.some(c=>c.id===choice))throw Error("Choose a matching account. Similar names require independent identity review.");c=state.companies.find(x=>x.id===choice);}
 if(!c)throw Error("Choose an existing account.");
 const label=c.name||c.companyName,aid="hunter-evidence-"+p.id,tid="hunter-task-"+p.id,note=p.category+" · "+p.address+" · "+p.postcode+" · public register, need unconfirmed.";
 if(state.activities.some(a=>a.id===aid)||state.tasks.some(t=>t.id===tid))throw Error("Hunter record already exists; reload and review.");
 records.push(["activities",{id:aid,companyId:c.id,companyName:label,type:"market-signal",title:"Qualify registered food-sector business",signalType:"Other",description:note,notes:note,source:"Food Standards Agency FHRS",sourceUrl:p.sourceUrl,observedDate:today,hunterSourceId:p.id,createdAt:now}]);
 records.push(["tasks",protectResearchTask(state,{id:tid,companyId:c.id,companyName:label,sourceActivityId:aid,hunterSourceId:p.id,title:"Qualify premises · "+p.postcode,type:"follow-up",status:"open",dueDate:due,createdAt:now,notes:b.qualification.join(" ")})]);
 return {records,companyId:c.id};
}
