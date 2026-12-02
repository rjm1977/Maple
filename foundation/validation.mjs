// Extracted unchanged validation rules from FSI v0.16.0 state API.
export const COLLECTIONS = ["companies", "contacts", "sites", "equipment", "opportunities", "tasks", "activities"];
export const EMPTY = {
  schemaVersion: 6, companies: [], contacts: [], sites: [], equipment: [],
  opportunities: [], tasks: [], activities: [],
  settings: { territory: "South Wales, West Wales, South Gloucestershire, Bristol and Herefordshire" }
};
const object = x => !!x && typeof x === "object" && !Array.isArray(x);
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
  const mustLink = new Set(["contacts","sites","equipment","opportunities"]);
  const primary = new Set();
  for (const key of COLLECTIONS) {
    const ids = new Set();
    for (const row of state[key]) {
      if (typeof row.id !== "string" || !row.id.trim() || ids.has(row.id)) throw new Error("Missing or duplicate ID in " + key);
      ids.add(row.id);
      if (key !== "companies") {
        const linked = row.companyId !== undefined && row.companyId !== null && row.companyId !== "";
        if ((linked || mustLink.has(key)) && !companyIds.has(row.companyId)) throw new Error("Missing company link in " + key);
      }
      if (key === "contacts" && row.isPrimary) {
        if (primary.has(row.companyId)) throw new Error("Multiple primary contacts for one company");
        primary.add(row.companyId);
      }
      if (key === "opportunities") {
        for (const field of ["value","quotedValue","grossProfit","probability","quantity","quoteValidity"]) {
          const v = row[field];
          if (v == null || v === "") continue;
          if ((typeof v !== "number" && typeof v !== "string") || !Number.isFinite(Number(v)) || Number(v) < 0) throw new Error("Invalid opportunity " + field);
          if (field === "probability" && Number(v) > 100) throw new Error("Invalid opportunity probability");
          if (["quantity","quoteValidity"].includes(field) && !Number.isInteger(Number(v))) throw new Error("Invalid opportunity " + field);
        }
      }
    }
  }
}
