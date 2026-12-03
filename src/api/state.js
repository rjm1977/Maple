import {integratedFixture} from "./integrated-fixture.js";
import {moneyAmount,decimalNumber,wonDeal} from "../intelligence.js";
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";

export const integratedPreviewPath = "fsi-connected-memory-v1/fictional-crm.json";
const COLLECTIONS = ["companies", "contacts", "sites", "equipment", "opportunities", "tasks", "activities"];
const MAX_RECORDS = 1000;
const recordCount = state => COLLECTIONS.reduce((count, key) => count + state[key].length, 0);
const EMPTY = {
  schemaVersion: 6, companies: [], contacts: [], sites: [], equipment: [],
  opportunities: [], tasks: [], activities: [],
  settings: { territory: "South Wales, West Wales, South Gloucestershire, Bristol and Herefordshire" }
};
const object = x => !!x && typeof x === "object" && !Array.isArray(x);
function normalise(source) {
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
function respond(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.end(JSON.stringify(payload));
}
const statusOf = e => Number(e?.status || e?.statusCode || 0);
const notFound = e => e instanceof BlobNotFoundError || e?.name === "BlobNotFoundError" || statusOf(e) === 404;
const conflict = e => e instanceof BlobPreconditionFailedError || e?.name === "BlobPreconditionFailedError" || statusOf(e) === 412 || statusOf(e) === 409;
const strong = tag => typeof tag === "string" ? tag.replace(/^W\//, "") : "";
const validTag = tag => typeof tag === "string" && /^"[^"]+"$/.test(strong(tag));
const sameTag = (a,b) => validTag(a) && validTag(b) && strong(a) === strong(b);
class StateConflict extends Error {}

// Read content without CDN cache. Obtain the write precondition from the
// Blob metadata API, not the HTTP representation's possibly weak ETag.
export function createHandler(storage = { get, head, put }, pathname = integratedPreviewPath, initialState = () => structuredClone(EMPTY)) {
  async function metadata() {
    try { return await storage.head(pathname); }
    catch (e) { if (notFound(e)) return null; throw e; }
  }
  async function read() {
    for (let attempt = 0; attempt < 2; attempt++) {
      const before = await metadata();
      if (!before) {
        const after = await metadata();
        if (!after) return { state: initialState(), version: null, exists: false };
        continue;
      }
      if (!validTag(before.etag)) throw new Error("Storage did not supply a valid version");
      const item = await storage.get(pathname, { access: "private", useCache: false });
      if (!item || item.statusCode !== 200 || !item.stream) continue;
      const raw = await new Response(item.stream).text();
      const after = await metadata();
      if (!after || !sameTag(before.etag, after.etag)) continue;
      // If the representation tag is present, require the same content version.
      const representation = item.blob?.etag;
      if (representation && !sameTag(representation, after.etag)) continue;
      const state=normalise(JSON.parse(raw));validateStateIntegrity(state);
      return { state, version: strong(after.etag), exists: true };
    }
    throw new StateConflict("CRM changed during read. Reload before saving.");
  }

  return async function handler(req, res) {
    if (req.method !== "GET" && req.method !== "PUT") {
      res.setHeader("Allow", "GET, PUT");
      return respond(res, 405, { error: "Method not allowed." });
    }
    try {
      if (req.method === "GET") return respond(res, 200, await read());
      let body = req.body;
      try { if (typeof body === "string" || Buffer.isBuffer(body)) body = JSON.parse(String(body)); }
      catch { return respond(res, 400, { error: "Invalid JSON." }); }
      if (!object(body) || !object(body.state) || !Object.hasOwn(body, "version")) return respond(res, 400, { error: "State and version are required." });
      let next;
      try { next = normalise(body.state); validateStateIntegrity(next); }
      catch (e) { return respond(res, 400, { error: "Invalid CRM state: " + (e?.message || "validation failed") + ". No records were changed." }); }
      const current = await read();
      if (current.exists ? !sameTag(body.version, current.version) : body.version !== null) {
        return respond(res, 409, { error: "The CRM has changed since it was loaded. Reload before saving again." });
      }
      // Permit edits and reductions in older oversized workspaces without discarding their records.
      const previousCount = current.exists ? recordCount(current.state) : 0;
      if (recordCount(next) > Math.max(MAX_RECORDS, previousCount)) {
        return respond(res, 400, { error: "CRM limit: 1,000 total records. This save would exceed the limit. No changes were saved." });
      }
      try { validateFinancialChanges(next,current.state); } catch(e){return respond(res,400,{error:"Invalid financial change: "+e.message+". No records were changed."});}
      const options = {
        access: "private", addRandomSuffix: false,
        contentType: "application/json", cacheControlMaxAge: 60,
        allowOverwrite: current.exists,
        ...(current.exists ? { ifMatch: current.version } : {})
      };
      const saved = await storage.put(pathname, JSON.stringify(next), options);
      if (!validTag(saved?.etag)) throw new Error("Storage did not confirm a valid saved version");
      return respond(res, 200, { state: next, version: strong(saved.etag), exists: true });
    } catch (e) {
      if (e instanceof StateConflict || conflict(e) || /already exists/i.test(e?.message || "")) {
        return respond(res, 409, { error: "The CRM changed in another session. Reload before saving again." });
      }
      console.error("FSI state operation failed:", e?.name, e?.message);
      return respond(res, 500, { error: req.method === "PUT" ? "CRM save could not be confirmed. Reload to check the saved records before retrying." : "CRM storage could not be read. No records were changed." });
    }
  };
}
const preview = createHandler(undefined, integratedPreviewPath, () => integratedFixture(EMPTY));
export default function stateHandler(req,res){
  if(process.env.VERCEL_ENV!=="preview")return respond(res,404,{error:"This integrated CRM build is available only in Preview."});
  if(req.method==="PUT"&&req.headers?.["sec-fetch-site"]==="cross-site")return respond(res,403,{error:"Invalid request origin."});
  return preview(req,res);
}
