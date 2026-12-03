import test from "node:test";
import assert from "node:assert/strict";
import {searchMemory,accountMemory} from "../src/commercial-memory.js";
import {createHandler,validateStateIntegrity} from "../src/api/state.js";
const fresh=()=>({schemaVersion:6,companies:[{id:"a",name:"Fictional Engineering",type:"customer"},{id:"b",name:"Other Logistics",type:"customer"}],contacts:[{id:"c",companyId:"a",name:"Morgan Example",isPrimary:true}],sites:[{id:"s",companyId:"a",name:"Neath depot"},{id:"t",companyId:"b",name:"Cardiff depot"}],equipment:[{id:"e",companyId:"a",siteId:"s",make:"Mitsubishi",model:"Electric forklift",serial:"ABC123"}],opportunities:[{id:"o",companyId:"a",siteId:"s",title:"Lithium contract hire",stage:"Quoted",value:20000}],tasks:[{id:"k",companyId:"a",siteId:"s",opportunityId:"o",title:"Chase quotation",status:"open",dueDate:"2026-12-08"}],activities:[{id:"n",companyId:"a",siteId:"s",opportunityId:"o",notes:"Customer raised battery charging concerns and requested a stacker quote",type:"call"},{id:"n2",companyId:"b",siteId:"t",notes:"Customer discussed servicing and stacker",type:"call"}],settings:{}});
test("commercial memory retrieves conversation evidence with source identity",()=>{const r=searchMemory(fresh(),"battery charging");assert.equal(r.total,1);assert.equal(r.results[0].recordId,"n");assert.equal(r.results[0].companyId,"a");assert.match(r.results[0].extract,/battery charging/);});
test("all seven collections are searchable, including exact fleet serial",()=>{const s=fresh();for(const [q,k] of [["Fictional Engineering","companies"],["Morgan Example","contacts"],["Neath depot","sites"],["ABC123","equipment"],["lithium contract hire","opportunities"],["chase quotation","tasks"],["battery charging","activities"]])assert.ok(searchMemory(s,q).results.some(r=>r.collection===k),k);});
test("search combines linked company with recorded requirement, not another account",()=>{const r=searchMemory(fresh(),"Fictional Engineering stacker");assert.equal(r.total,1);assert.equal(r.results[0].companyId,"a");});
test("scoping by company and depot never crosses accounts",()=>{const s=fresh();assert.equal(searchMemory(s,"stacker",{companyId:"b",siteId:"t"}).total,1);assert.equal(searchMemory(s,"stacker",{companyId:"a",siteId:"t"}).total,0);assert.equal(accountMemory(s,"a","t"),null);});
test("company-only search does not fan out into every child record",()=>{const r=searchMemory(fresh(),"Fictional Engineering");assert.equal(r.total,1);assert.equal(r.results[0].collection,"companies");});
test("unknown estimate is not fabricated and closed records can be filtered",()=>{const s=fresh();s.opportunities[0].estimateKnown=false;s.tasks[0].status="completed";assert.equal(searchMemory(s,"20000").total,0);assert.equal(searchMemory(s,"chase quotation",{openOnly:true}).total,0);assert.equal(searchMemory(s,"chase quotation").total,1);});
test("memory remains read-only and excludes arbitrary fields",()=>{const s=fresh();s.activities[0].secret="private-secret-xyz";const before=JSON.stringify(s);assert.equal(searchMemory(s,"private-secret-xyz").total,0);assert.equal(JSON.stringify(s),before);});
test("identical descriptions at separate accounts retain distinct identities",()=>{const s=fresh();s.activities[1].notes=s.activities[0].notes;const r=searchMemory(s,"battery charging");assert.equal(r.total,2);assert.equal(new Set(r.results.map(x=>x.key)).size,2);});
test("1000 total rows support exact pagination without duplicate or missing records",()=>{const s=fresh();s.companies=[{id:"a",name:"Fictional Engineering"}];s.sites=[];s.contacts=[];s.equipment=[];s.opportunities=[];s.tasks=[];s.activities=Array.from({length:999},(_,i)=>({id:"n"+i,companyId:"a",notes:"Stacker quotation reference "+i}));const before=JSON.stringify(s),keys=[];for(let offset=0;offset<999;offset+=50){const r=searchMemory(s,"stacker quotation",{limit:50,offset});assert.equal(r.total,999);keys.push(...r.results.map(x=>x.key));}assert.equal(keys.length,999);assert.equal(new Set(keys).size,999);assert.equal(JSON.stringify(s),before);});
test("state integrity rejects foreign depot and opportunity links",()=>{const s=fresh();validateStateIntegrity(s);s.tasks[0].siteId="t";assert.throws(()=>validateStateIntegrity(s),/Invalid depot link/);s.tasks[0].siteId="s";s.activities[0].companyId="b";s.activities[0].siteId="t";assert.throws(()=>validateStateIntegrity(s),/Invalid opportunity link/);});
function fakeStorage(){
 let item=null,n=0,puts=0;
 const missing=()=>Object.assign(Error("missing"),{status:404});
 return {get puts(){return puts},async head(){if(!item)throw missing();return {etag:item.etag}},async get(){if(!item)throw missing();return {statusCode:200,stream:new Blob([item.raw]).stream(),blob:{etag:item.etag}}},async put(path,raw,opts){if(item&&(!opts.allowOverwrite||opts.ifMatch!==item.etag))throw Object.assign(Error("conflict"),{status:412});puts++;item={raw,etag:'"v'+(++n)+'"'};return {etag:item.etag};},corrupt(raw){item={raw,etag:'"v'+(++n)+'"'};}};
}
const req=async(handler,method,body)=>{let result;await handler({method,body},{statusCode:200,setHeader(){},end(raw){result={status:this.statusCode,body:JSON.parse(raw)}}});return result;};
test("state round trip across handlers retains linked source records and rejects stale write",async()=>{const storage=fakeStorage(),a=createHandler(storage,"test"),initial=await req(a,"GET");assert.equal(initial.body.exists,false);const saved=await req(a,"PUT",{state:fresh(),version:null});assert.equal(saved.status,200);const b=createHandler(storage,"test"),loaded=await req(b,"GET");assert.deepEqual(loaded.body.state.companies,fresh().companies);assert.equal(searchMemory(loaded.body.state,"battery charging").total,1);const stale=await req(b,"PUT",{state:fresh(),version:null});assert.equal(stale.status,409);assert.equal(storage.puts,1);});
test("invalid relationship never reaches cloud write",async()=>{const storage=fakeStorage(),handler=createHandler(storage,"test"),s=fresh();s.tasks[0].siteId="t";assert.equal((await req(handler,"PUT",{state:s,version:null})).status,400);assert.equal(storage.puts,0);});
test("corrupt existing snapshot fails closed, not a misleading empty workspace",async()=>{const storage=fakeStorage(),s=fresh();s.equipment[0].siteId="t";storage.corrupt(JSON.stringify(s));const handler=createHandler(storage,"test");assert.equal((await req(handler,"GET")).status,500);assert.equal(storage.puts,0);});
test("blank, stop-word and overlong queries bypass the index",()=>{
 const unreadable=new Proxy({}, {get(){throw Error("unexpected record scan")}});
 for(const q of ["", "  ", "the and", "x".repeat(161)]){
  const result=searchMemory(unreadable,q);
  assert.equal(result.scanned,0);
  assert.deepEqual(result.results,[]);
 }
});
test("capacity applies atomically to mixed collections and preserves oversized legacy records",async()=>{
 const storage=fakeStorage(), handler=createHandler(storage,"capacity"), state=fresh();
 const collections=["companies","contacts","sites","equipment","opportunities","tasks","activities"];
 const initial=collections.reduce((sum,key)=>sum+state[key].length,0);
 for(let i=initial;i<999;i++)state.activities.push({id:"fill-"+i,companyId:"a"});
 const save=version=>req(handler,"PUT",{state,version});
 let response=await save(null);
 assert.equal(response.status,200);
 state.tasks.push({id:"last",companyId:"a"});
 response=await save(response.body.version);
 assert.equal(response.status,200);
 state.contacts.push({id:"extra",companyId:"a"});
 assert.equal((await save(response.body.version)).status,400);
 assert.equal(storage.puts,2);
 storage.corrupt(JSON.stringify(state));
 response=await req(handler,"GET");
 assert.equal(response.status,200);
 state.contacts.at(-1).name="Editable legacy contact";
 response=await save(response.body.version);
 assert.equal(response.status,200);
 state.activities.push({id:"growth",companyId:"a"});
 assert.equal((await save(response.body.version)).status,400);
 state.activities.pop();
 state.contacts.pop();
 assert.equal((await save(response.body.version)).status,200);
});
