// Storage-independent CRM snapshot contract; used by the current Blob adapter and future database adapters.
import {moneyAmount,decimalNumber,wonDeal} from "../intelligence.js";
export const COLLECTIONS = ["companies", "contacts", "sites", "equipment", "opportunities", "tasks", "activities"];
export const MAX_RECORDS = 1000;
export const recordCount = state => COLLECTIONS.reduce((count, key) => count + state[key].length, 0);
export const EMPTY = {
  schemaVersion: 6, companies: [], contacts: [], sites: [], equipment: [],
  opportunities: [], tasks: [], activities: [],
  settings: { territory: "South Wales, West Wales, South Gloucestershire, Bristol and Herefordshire" }
};
export const object = x => !!x && typeof x === "object" && !Array.isArray(x);
export function normalise(source) {
  if (!object(source)) throw new Error("Invalid stored CRM state");
  const state = { ...EMPTY, ...source, schemaVersion: 6 };
  for (const key of COLLECTIONS) {
    if (!Array.isArray(source[key]) || !source[key].every(object)) throw new Error("Invalid CRM collection: " + key);
    state[key] = source[key];
  }
  state.settings = { ...EMPTY.settings, ...(object(source.settings) ? source.settings : {}) };
  return state;
}
// Reject corrupt snapshots before any cloud write. Existing stored records are never silently deleted.
export function validateStateIntegrity(state) {
  const companyIds = new Set(state.companies.map(x => x.id));
  const atlasNumbers=new Set(),atlasEvidence=new Set(),atlasTasks=new Set(),companyIndex=new Map(state.companies.map(c=>[c.id,c]));
  const mustLink = new Set(["contacts","sites","equipment","opportunities"]);
  const primary = new Set(), hunterSources=new Set(), hunterTasks=new Set(), activityIndex=new Map(state.activities.map(a=>[a.id,a]));
  const sites=new Map(state.sites.map(r=>[r.id,r])),deals=new Map(state.opportunities.map(r=>[r.id,r]));
  for (const key of COLLECTIONS) {
    const ids = new Set();
    for (const row of state[key]) {
      if (typeof row.id !== "string" || !row.id.trim() || ids.has(row.id)) throw new Error("Missing or duplicate ID in " + key);
      ids.add(row.id);
      if (key !== "companies") {
        const linked = row.companyId !== undefined && row.companyId !== null && row.companyId !== "";
        if ((linked || mustLink.has(key)) && !companyIds.has(row.companyId)) throw new Error("Missing company link in " + key);
      }
      if(key!=="companies"&&key!=="sites"&&row.siteId){
        if(!sites.has(row.siteId)||!row.companyId||sites.get(row.siteId).companyId!==row.companyId)throw new Error("Invalid depot link in "+key);
      }
      if((key==="tasks"||key==="activities")&&row.opportunityId){
        const deal=deals.get(row.opportunityId);
        if(!deal||deal.companyId!==row.companyId||(row.siteId&&deal.siteId&&row.siteId!==deal.siteId))throw new Error("Invalid opportunity link in "+key);
      }
      if(key==="companies"&&row.companiesHouseNumber){if(typeof row.companiesHouseNumber!=="string"||!/^[A-Z0-9]{8}$/.test(row.companiesHouseNumber)||atlasNumbers.has(row.companiesHouseNumber))throw Error("Invalid or duplicate Companies House number");atlasNumbers.add(row.companiesHouseNumber);}
      if(key==="activities"&&row.atlasCompanyNumber){const c=companyIndex.get(row.companyId);if(typeof row.atlasCompanyNumber!=="string"||!/^[A-Z0-9]{8}$/.test(row.atlasCompanyNumber)||row.sourceUrl!=="https://find-and-update.company-information.service.gov.uk/company/"+row.atlasCompanyNumber||!c||(c.companiesHouseNumber&&c.companiesHouseNumber!==row.atlasCompanyNumber)||atlasEvidence.has(row.atlasCompanyNumber))throw Error("Invalid or duplicate Atlas evidence");atlasEvidence.add(row.atlasCompanyNumber);}
      if(key==="tasks"&&row.atlasCompanyNumber){const a=activityIndex.get(row.sourceActivityId);if(!a||a.companyId!==row.companyId||a.atlasCompanyNumber!==row.atlasCompanyNumber||atlasTasks.has(row.atlasCompanyNumber))throw Error("Invalid or duplicate Atlas task");atlasTasks.add(row.atlasCompanyNumber);}
      if(key==="activities"&&row.hunterSourceId){
        if(typeof row.hunterSourceId!=="string"||!/^fsa:[1-9]\d*$/.test(row.hunterSourceId)||row.sourceUrl!=="https://ratings.food.gov.uk/business/"+row.hunterSourceId.slice(4)||!companyIds.has(row.companyId)||hunterSources.has(row.hunterSourceId))throw Error("Invalid or duplicate Hunter evidence");
        hunterSources.add(row.hunterSourceId);
      }
      if(key==="tasks"&&row.hunterSourceId){const source=activityIndex.get(row.sourceActivityId);if(!source||source.companyId!==row.companyId||source.hunterSourceId!==row.hunterSourceId||hunterTasks.has(row.hunterSourceId))throw Error("Invalid or duplicate Hunter task");hunterTasks.add(row.hunterSourceId);}
      if (key === "contacts" && row.isPrimary) {
        if (primary.has(row.companyId)) throw new Error("Multiple primary contacts for one company");
        primary.add(row.companyId);
      }
      if (key === "opportunities") {
        for (const field of ["value","quotedValue","grossProfit","probability","quantity","quoteValidity"]) {
          const v = row[field];
          if (v == null || v === "") continue;
          if ((typeof v !== "number" && typeof v !== "string") || !Number.isFinite(Number(v)) || (field!=="grossProfit"&&Number(v) < 0)) throw new Error("Invalid opportunity " + field);
          if (field === "probability" && Number(v) > 100) throw new Error("Invalid opportunity probability");
          if (["quantity","quoteValidity"].includes(field) && !Number.isInteger(Number(v))) throw new Error("Invalid opportunity " + field);
        }
      }
    }
  }
}
// Keep legacy values readable and permit unrelated saves, but never introduce new malformed amounts.
export function validateFinancialChanges(next,current){
 const old=new Map(current.opportunities.map(o=>[o.id,o]));
 for(const o of next.opportunities){
  const before=old.get(o.id);
  for(const field of ["value","quotedValue","grossProfit","bookedValue","realisedGp","probability","quantity","quoteValidity"]){
   const v=o[field];if(v==null||v==="")continue;
   if(before&&Object.is(v,before[field]))continue;
   const monetary=["value","quotedValue","grossProfit","bookedValue","realisedGp"].includes(field);
   const n=monetary?moneyAmount(v,{allowNegative:["grossProfit","realisedGp"].includes(field)}):decimalNumber(v);
   if(n===null||(!monetary&&n<0)||field==="probability"&&n>100||["quantity","quoteValidity"].includes(field)&&!Number.isInteger(n))throw Error("Invalid opportunity "+field);
  }
  if((o.bookedValue!=null&&o.bookedValue!==""||o.realisedGp!=null&&o.realisedGp!=="")&&!wonDeal(o)&&( !before||before.stage!==o.stage||before.status!==o.status||before.bookedValue!==o.bookedValue||before.realisedGp!==o.realisedGp))throw Error("Booked value and realised GP require a confirmed won opportunity");
 }
}
