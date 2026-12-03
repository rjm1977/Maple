import assert from "node:assert/strict";
import {test} from "node:test";
import {commercialLoop} from "../src/commercial-loop.js";
import {radar} from "../src/radar.js";
const today="2026-12-03";
const fresh=()=>({companies:[{id:"c",name:"Fictional Engineering",type:"customer"}],contacts:[],sites:[{id:"a",companyId:"c"},{id:"b",companyId:"c"}],equipment:[],opportunities:[],tasks:[],activities:[],settings:{}});
const quote=(id,extra={})=>({id,companyId:"c",stage:"Quoted",quotedAt:"2026-11-01",title:"Forklift "+id,value:20000,...extra});
const all=r=>r.actions.flatMap(x=>[x,...x.supporting]);
test("stale quote with distant follow-up stays visible and points to existing task",()=>{
 const s=fresh();s.opportunities.push(quote("q"));s.tasks.push({id:"t",companyId:"c",opportunityId:"q",status:"open",dueDate:"2027-06-01"});
 const r=all(commercialLoop(s,today)).find(x=>x.id==="quote:q");assert.ok(r);assert.equal(r.linkedTaskId,"t");assert.equal(r.reviewTiming,true);
});
test("two distinct conversation clues are retained while the legacy radar remains account-level",()=>{
 const s=fresh();s.activities.push({id:"a",companyId:"c",commercialClue:"Training requirement",notes:"Training required",createdAt:"2026-12-01"},{id:"b",companyId:"c",commercialClue:"Fleet replacement",notes:"Two trucks for replacement",createdAt:"2026-12-01"});
 assert.equal(all(commercialLoop(s,today)).filter(x=>x.sourceActivityId).length,2);assert.equal(radar(s,today).length,1);
});
test("separate market signals remain visible despite unrelated existing task",()=>{
 const s=fresh();s.tasks.push({id:"t",companyId:"c",status:"open",dueDate:today});for(const id of ["a","b"])s.activities.push({id,companyId:"c",type:"market-signal",signalType:"Expansion / new site",sourceUrl:"https://example.com/"+id,description:"New warehouse",observedDate:"2026-12-01"});
 assert.equal(all(commercialLoop(s,today)).filter(x=>x.id.startsWith("signal:")).length,2);
});
test("future quotation issue date requires correction",()=>{
 const s=fresh();s.opportunities.push(quote("q",{quotedAt:"2027-01-01"}));assert.ok(all(commercialLoop(s,today)).some(x=>x.id==="quote-date:q"));assert.ok(!all(commercialLoop(s,today)).some(x=>x.id==="quote:q"));
});
test("different depot records remain independent",()=>{
 const s=fresh();s.equipment.push({id:"a1",companyId:"c",siteId:"a",contractEndDate:"2026-12-15"},{id:"b1",companyId:"c",siteId:"b",serviceDueDate:"2026-12-10"});
 assert.equal(all(commercialLoop(s,today)).filter(x=>x.equipmentId).length,2);
});
test("lost business recovery is not concealed by unrelated task",()=>{
 const s=fresh();s.opportunities.push(quote("q",{stage:"Lost",revisitDate:"2026-12-01"}));s.tasks.push({id:"t",companyId:"c",status:"open",dueDate:today});assert.ok(all(commercialLoop(s,today)).some(x=>x.opportunityId==="q"));
});
test("ticking completed without confirmed outcome does not hide renewal",()=>{
 const s=fresh();s.equipment.push({id:"e",companyId:"c",contractEndDate:"2026-12-10"});s.tasks.push({id:"t",companyId:"c",equipmentId:"e",evidenceKey:"contractEndDate:e",evidenceDate:"2026-12-10",status:"completed"});
 assert.ok(all(commercialLoop(s,today)).some(x=>x.id==="contractEndDate:e"));
});
test("completed review with specific dated evidence and recorded connected outcome suppresses only that event",()=>{
 const s=fresh();s.equipment.push({id:"e",companyId:"c",contractEndDate:"2026-12-10",serviceDueDate:"2026-12-11"});s.tasks.push({id:"t",companyId:"c",equipmentId:"e",evidenceKey:"contractEndDate:e",evidenceDate:"2026-12-10",status:"completed",outcomeActivityId:"call"});s.activities.push({id:"call",companyId:"c",completedTaskId:"t",notes:"Confirmed renewal review",outcome:"connected",createdAt:today});
 assert.ok(!all(commercialLoop(s,today)).some(x=>x.id==="contractEndDate:e"));assert.ok(all(commercialLoop(s,today)).some(x=>x.id==="serviceDueDate:e"));
 s.equipment[0].contractEndDate="2027-01-10";assert.ok(all(commercialLoop(s,today)).some(x=>x.id==="contractEndDate:e"));
});
test("50-account mixed portfolio retains every independent quote and fleet signal without writes",()=>{
 const s=fresh();s.companies=[];for(let i=0;i<50;i++){const id="c"+i;s.companies.push({id,type:"customer",name:"Fictional "+i});s.opportunities.push(quote("q"+i,{companyId:id}));s.equipment.push({id:"e"+i,companyId:id,contractEndDate:"2026-12-10",serviceDueDate:"2026-12-11"});s.tasks.push({id:"t"+i,companyId:id,status:"open",dueDate:today});}
 const before=JSON.stringify(s),result=commercialLoop(s,today);assert.equal(result.actions.length,50);assert.equal(all(result).length,150);assert.equal(JSON.stringify(s),before);
});
