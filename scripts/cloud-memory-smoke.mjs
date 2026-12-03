// One isolated, fictional round trip. Never targets the CRM or production path.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {head,del} from "@vercel/blob";
import {createHandler} from "../src/api/state.js";
import {searchMemory} from "../src/commercial-memory.js";
if(process.env.VERCEL_ENV!=="preview")throw Error("Cloud round-trip is preview only");
if(!process.env.BLOB_READ_WRITE_TOKEN)throw Error("Preview Blob credential unavailable; cloud test not run");
const path="fsi-connected-memory-smoke/"+randomUUID()+".json";
const invoke=async(handler,method,body)=>{let result;await handler({method,body},{statusCode:200,setHeader(){},end(raw){result={status:this.statusCode,body:JSON.parse(raw)}}});return result;};
const state={schemaVersion:6,companies:[{id:"smoke-company",name:"Fictional smoke test"}],contacts:[],sites:[{id:"smoke-depot",companyId:"smoke-company",name:"Fictional depot"}],equipment:[],opportunities:[{id:"smoke-deal",companyId:"smoke-company",siteId:"smoke-depot",title:"Stacker quotation",stage:"Quoted",value:12000}],tasks:[],activities:[{id:"smoke-note",companyId:"smoke-company",siteId:"smoke-depot",opportunityId:"smoke-deal",notes:"Fictional battery charging query"}],settings:{}};
let created=false;
try{
 const first=createHandler(undefined,path),initial=await invoke(first,"GET");assert.equal(initial.status,200);assert.equal(initial.body.exists,false);
 const saved=await invoke(first,"PUT",{state,version:null});assert.equal(saved.status,200,"First cloud save must succeed");created=true;
 const second=createHandler(undefined,path),read=await invoke(second,"GET");assert.equal(read.status,200);assert.equal(read.body.exists,true);assert.equal(read.body.version,saved.body.version);assert.equal(searchMemory(read.body.state,"battery charging").results[0].recordId,"smoke-note");
 const next=structuredClone(read.body.state);next.tasks.push({id:"smoke-task",companyId:"smoke-company",siteId:"smoke-depot",opportunityId:"smoke-deal",title:"Fictional follow-up",status:"open",dueDate:"2027-01-04"});
 const updated=await invoke(second,"PUT",{state:next,version:read.body.version});assert.equal(updated.status,200,"Conditional cloud update must succeed");assert.notEqual(updated.body.version,read.body.version);
 const stale=await invoke(first,"PUT",{state,version:read.body.version});assert.equal(stale.status,409);
 const final=await invoke(createHandler(undefined,path),"GET");assert.equal(final.status,200);assert.equal(final.body.state.tasks[0].opportunityId,"smoke-deal");
 console.log("FSI CLOUD ROUND TRIP PASSED: create, independent read, search, conditional update, stale-write rejection, final read.");
}finally{
 // Exact unique test path only, including possible ambiguous first-save responses.
 let item;
 try{item=await head(path);}catch(e){if(e?.name!=="BlobNotFoundError"&&Number(e?.status||e?.statusCode)!==404)throw e;}
 if(item){await del(item.url);console.log("FSI CLOUD TEST: temporary fictional object deleted.");}
 else if(created)console.log("FSI CLOUD TEST: temporary object already absent.");
}
