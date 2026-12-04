// Bounded, independently researched public-business sample; NOT the Companies House bulk import.
import {atlasCommercialBrief} from "../../src/atlas-commercial.js";
export const checkedDate="2026-12-04";
export const evidence=Object.freeze([
  {
    "id": "pearce-glynneath",
    "name": "John Pearce (Glynneath)",
    "postcode": "SA11 5ER",
    "address": "Willowfield, Chain Walk, Glynneath, SA11 5ER",
    "phone": "01639 720910",
    "url": "https://www.pearcetransport.com/contact/",
    "activityUrl": "https://www.pearcetransport.com/services/",
    "legalUrl": "https://find-and-update.company-information.service.gov.uk/company/02666622",
    "activity": "Pallet distribution, transport and warehousing",
    "profile": "52101",
    "signal": "The company describes warehouse storage, palletised transport and stock control.",
    "question": "How do you load vehicles and move pallets in the warehouse, and when are your warehouse trucks or Moffett units next reviewed?",
    "role": "Warehouse or transport manager",
    "equipment": "Counterbalance, reach trucks, pallet trucks or fleet servicing",
    "priority": 10
  },
  {
    "id": "mollart-resolven",
    "name": "Mollart Engineering (Resolven)",
    "postcode": "SA11 4SR",
    "address": "Neath Vale Supplier Park, Resolven, SA11 4SR",
    "phone": "01639 711144",
    "url": "https://mollart.com/contact-mollart-resolven",
    "activityUrl": "https://mollart.com/contact-mollart-resolven",
    "legalUrl": "https://find-and-update.company-information.service.gov.uk/company/14431011",
    "activity": "Precision machining, fabrication and assembly",
    "profile": "25620",
    "signal": "Its own site identifies the Resolven engineering operation; its legal registered office is in Surrey.",
    "question": "How are machined components, raw stock and assemblies moved between goods-in and the machine shops? Who manages lifting equipment?",
    "role": "Production or engineering manager",
    "equipment": "Electric counterbalance, handling attachments or servicing",
    "priority": 9
  },
  {
    "id": "safety-letterbox",
    "name": "The Safety Letterbox Company",
    "postcode": "SA11 1NJ",
    "address": "Unit 1B, Milland Road Industrial Estate, Neath, SA11 1NJ",
    "phone": "01639 633525",
    "url": "https://www.homeowner.safetyletterbox.com/customer-support",
    "activityUrl": "https://www.homeowner.safetyletterbox.com/",
    "legalUrl": "https://find-and-update.company-information.service.gov.uk/company/01978795",
    "activity": "Mail and parcel box manufacturing",
    "profile": "25990",
    "signal": "The business publishes a Neath industrial address and describes UK-manufactured mailboxes.",
    "question": "Do you handle sheet metal, bought-in components and finished boxed products at Milland Road, and what equipment is used to load dispatch vehicles?",
    "role": "Production or operations manager",
    "equipment": "Compact electric counterbalance or pallet trucks",
    "priority": 8
  },
  {
    "id": "future-alloys",
    "name": "Future Alloys",
    "postcode": "SA11 1NJ",
    "address": "Unit 10, Milland Road Industrial Estate, Neath, SA11 1NJ",
    "phone": "01792 816777",
    "url": "https://futurealloys.co.uk/contact-us/",
    "activityUrl": "https://futurealloys.co.uk/contact-us/",
    "legalUrl": "https://find-and-update.company-information.service.gov.uk/company/04573242",
    "activity": "Specialist metal supply",
    "profile": "46120",
    "signal": "The website lists specialist alloy products and a Neath unit. Its published company number resolves to Formagrind Limited; confirm the legal trading identity.",
    "question": "Is metal stock held and dispatched at Unit 10, and do you use forklifts for incoming stock or rely on other handling equipment?",
    "role": "Stores or operations manager",
    "equipment": "Counterbalance or long-load equipment if the physical stock warrants it",
    "priority": 5,
    "identityHold": true
  },
  {
    "id": "menter",
    "name": "Menter",
    "postcode": "SA11 1NJ",
    "address": "Milland Road Industrial Estate, Neath, SA11 1NJ",
    "phone": "01639 646026",
    "url": "https://menter.net/contact.php",
    "activityUrl": "https://www.menter.net/",
    "activity": "Business forms printing and manufacture",
    "profile": "18120",
    "signal": "The business describes manufacturing bespoke printed forms and lists its Neath industrial address.",
    "question": "Are paper deliveries handled on pallets or reels, and how do you move finished print orders through dispatch?",
    "role": "Production or dispatch manager",
    "equipment": "Pallet trucks or compact electric counterbalance; check paper reel handling requirements",
    "priority": 6
  }
]);
export function shortlist(raw){
 const clean=String(raw||"").trim().toUpperCase().replace(/\s+/g,"");
 const district=clean.match(/^([A-Z]{1,2}\d{1,2}[A-Z]?)(?:\d[A-Z]{2})?$/)?.[1];
 if(district!=="SA11")return [];
 return evidence.map(r=>{
 const b=atlasCommercialBrief([r.profile]);const exact=clean===r.postcode.replace(/\s/g,"");
 return {...r,checkedDate,district,exact,buyingIntent:"Unknown",score:r.priority+(exact?20:0),guidance:{reason:b.reason,product:r.equipment,question:r.question},action:r.identityHold?"Confirm trading identity before CRM entry":"Call published business number; confirm current site and responsible role"};
 }).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
}
