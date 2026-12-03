import test from "node:test";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {normalise,validateStateIntegrity,validateFinancialChanges,recordCount,MAX_RECORDS} from "../src/api/state-contract.js";
import {memoryIndex,searchMemory,accountMemory} from "../src/commercial-memory.js";

// Synthetic, linked workload only. The live Blob limit is deliberately unchanged.
const fixture=()=>({
 schemaVersion:6,settings:{territory:"Test"},companies:Array.from({length:1000},(_,i)=>({id:"c"+i,name:"Fictional Account "+i})),
 sites:Array.from({length:1000},(_,i)=>({id:"s"+i,companyId:"c"+i,name:"Depot "+i})),
 opportunities:Array.from({length:1000},(_,i)=>({id:"o"+i,companyId:"c"+i,siteId:"s"+i,title:"Electric truck requirement",stage:"Quoted",value:15000})),
 contacts:[],equipment:[],tasks:[],
 activities:Array.from({length:10000},(_,i)=>({id:"a"+i,companyId:"c"+Math.floor(i/10),siteId:"s"+Math.floor(i/10),opportunityId:"o"+Math.floor(i/10),notes:"Lithium quotation evidence reference "+i}))
});
test("1,000 companies and 10,000 linked activities survive validation and JSON round trip",t=>{
 const s=fixture(),start=performance.now(),restored=normalise(JSON.parse(JSON.stringify(s)));
 validateStateIntegrity(restored);validateFinancialChanges(restored,s);
 assert.deepEqual(restored,s);assert.equal(recordCount(restored),13000);
 assert.equal(MAX_RECORDS,1000); // in-memory scale is not a promise of live persistence capacity
 t.diagnostic("13,000 records validated and round-tripped in "+Math.round(performance.now()-start)+" ms; JSON bytes "+Buffer.byteLength(JSON.stringify(s)));
});
test("scoped search at 13,000 records returns exactly the same results as the full index scope",t=>{
 const s=fixture(),before=JSON.stringify(s);
 let start=performance.now();const all=memoryIndex(s);const globalMs=performance.now()-start;
 start=performance.now();const scoped=memoryIndex(s,{companyId:"c417",collection:"activities"});const scopedMs=performance.now()-start;
 assert.equal(all.length,13000);assert.equal(scoped.length,10);
 assert.deepEqual(scoped,all.filter(r=>r.companyId==="c417"&&r.collection==="activities"));
 const global=searchMemory(s,"lithium quotation",{limit:50});assert.equal(global.total,10000);assert.equal(global.scanned,13000);assert.equal(global.results.length,50);
 const local=searchMemory(s,"lithium quotation",{companyId:"c417",collection:"activities"});assert.equal(local.total,10);assert.equal(local.scanned,10);
 assert.ok(local.results.every(r=>r.companyId==="c417"&&r.siteId==="s417"));
 assert.equal(searchMemory(s,"lithium quotation",{companyId:"c417",siteId:"s418"}).total,0);
 assert.equal(accountMemory(s,"c417").counts.activities,10);
 assert.equal(JSON.stringify(s),before);
 t.diagnostic("Full index "+Math.round(globalMs)+" ms; scoped 10-record index "+Math.round(scopedMs)+" ms (same workload; timings informational)");
});
test("indexed depot validation preserves scope flags, inherited depots and missing links",()=>{
 const s=fixture();s.activities[0].siteId="";s.activities[1].siteId="s1";s.activities[2].opportunityId="missing";
 const rows=memoryIndex(s,{companyId:"c0",collection:"activities"});
 assert.equal(rows[0].siteId,"s0");assert.equal(rows[0].scopeIssue,false);
 assert.equal(rows[1].siteId,"");assert.equal(rows[1].scopeIssue,true);
 assert.equal(rows[2].siteId,"");assert.equal(rows[2].scopeIssue,true);
 assert.equal(accountMemory(s,"c0").scopeIssues,2);
});
test("storage-independent contract rejects invalid relationships and new invalid financial values",()=>{
 const s=fixture();s.activities[9999].companyId="c0";assert.throws(()=>validateStateIntegrity(s),/Invalid depot link/);
 const before=fixture(),next=structuredClone(before);next.opportunities[999].value="1.001";
 assert.throws(()=>validateFinancialChanges(next,before),/Invalid opportunity value/);
});
