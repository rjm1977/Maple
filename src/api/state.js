import {integratedFixture} from "./integrated-fixture.js";
import {EMPTY,MAX_RECORDS,recordCount,object,normalise,validateStateIntegrity,validateFinancialChanges} from "./state-contract.js";
export {validateStateIntegrity,validateFinancialChanges} from "./state-contract.js";
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from "@vercel/blob";

export const integratedPreviewPath = "fsi-maple-atlas-autopilot-evaluation-v1/fictional-crm.json";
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
