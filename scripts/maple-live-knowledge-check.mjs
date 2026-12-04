// Read-only verification of the exact live uploaded public knowledge release.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const origin="https://maple-fusion-pilot.rjmaple.workers.dev";
const get=async path=>{const r=await fetch(origin+path,{signal:AbortSignal.timeout(15000)});assert.equal(r.status,200,path);return r.text()};
const release=JSON.parse(await get("/live"));assert.equal(release.release,"cloud-pilot-6");
const m=JSON.parse(await get("/atlas-knowledge/manifest.json"));assert.equal(m.format,"maple-public-knowledge-v1");assert.equal(m.snapshot,"01a6119582d0523bb30daa098b0e2d8ceff2296a0b7ac5be3cd22bb5c4b012dc");assert.equal(m.recordCount,17434);assert.equal(Object.keys(m.districts).length,144);
const results=[];
for(const d of ["SA11","CF31","NP44","BS1","HR1","LD3"]){
 const meta=m.districts[d];assert.ok(meta,d);
 const raw=await get("/atlas-knowledge/"+m.snapshot+"/"+d+".json");
 assert.equal(Buffer.byteLength(raw),meta.bytes);assert.equal(createHash("sha256").update(raw).digest("hex"),meta.sha256);
 const p=JSON.parse(raw);assert.equal(p.district,d);assert.equal(p.records.length,meta.count);assert.ok(p.records.every(r=>r.district===d&&!Object.hasOwn(r,"address")&&!Object.hasOwn(r,"phone")));
 results.push({district:d,count:p.records.length,verified:true});
}
const root=await get("/");assert.match(root,/REGIONAL KNOWLEDGE/);assert.match(root,/connect-src|loadDistrict/);
const unauth=await fetch(origin+"/workspace/api/session",{signal:AbortSignal.timeout(10000)});assert.ok([401,503].includes(unauth.status));console.log("LIVE_KNOWLEDGE "+JSON.stringify({pass:true,release:release.release,records:m.recordCount,districts:144,samples:results,privateUnauthenticatedStatus:unauth.status,writes:0}));
