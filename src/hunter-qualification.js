// Local research priority, not a buying probability. No CRM data leaves the browser.
import {hunterMatch} from "./hunter.js";
const text=v=>typeof v==="string"?v.trim():"";
const direct=/\b(?:warehouse|factory|distribution centre|distribution center)\b/i,industrial=/\b(?:industrial estate|industrial park|trading estate|enterprise park|business park|industrial unit)\b/i;
const valid=p=>p&&/^fsa:[1-9]\d*$/.test(p.id)&&p.sourceUrl==="https://ratings.food.gov.uk/business/"+p.id.slice(4)&&["Manufacturers/packers","Distributors/Transporters"].includes(p.category)&&text(p.name)&&text(p.postcode)&&text(p.address);
export function prospectBrief(p){
 if(!valid(p))return null;
 const location=direct.test(p.address)?"Explicit factory, warehouse or distribution-centre wording":industrial.test(p.address)?"Industrial estate or business park wording":"Unit address wording only";
 const questions=p.category==="Distributors/Transporters"?["Is this an active goods-handling or distribution site?","Do you use forklift or pallet-handling equipment, and who looks after it?","Are there any planned replacement, hire, servicing or training requirements?"]:["Is this an active manufacturing or packing site?","How do you move incoming materials and finished goods, and who looks after handling equipment?","Are there any planned replacement, hire, servicing or training requirements?"];
 return {name:p.name,sourceUrl:p.sourceUrl,location,questions,qualification:[...questions,"Confirm the current occupier and the appropriate contact before outreach."],intent:"Unknown",subject:"Materials handling enquiry",draft:"Hello,\n\nI work with South Wales Fork Trucks and am researching businesses in the area to understand whether we can help with materials handling.\n\nWould you be able to point me towards the person responsible for forklift or pallet-handling equipment, if this is relevant to your site? We supply equipment, hire, servicing and training.\n\nKind regards",strength:direct.test(p.address)?2:industrial.test(p.address)?1:0};
}
export function hunterShortlist(state,prospects){
 const unique=new Set(),out=[];
 for(const [index,p] of (Array.isArray(prospects)?prospects:[]).entries()){
  const brief=prospectBrief(p);if(!brief||unique.has(p.id))continue;unique.add(p.id);
  const m=hunterMatch(state,p),status=m.captured?"recorded":m.matches.length?"existing":"new";
  out.push({index,prospect:p,brief,status,matches:m.matches});
 }
 const order={new:0,existing:1,recorded:2};
 return out.sort((a,b)=>order[a.status]-order[b.status]||b.brief.strength-a.brief.strength||a.prospect.name.localeCompare(b.prospect.name)||a.index-b.index);
}
