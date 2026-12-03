import assert from "node:assert/strict";
import {test} from "node:test";
import {commercialLoop} from "../src/commercial-loop.js";
import {priorities} from "../src/revenue.js";
const today="2026-12-03";
const fresh=()=>({companies:[{id:"c",name:"Fictional Engineering",type:"customer"}],contacts:[],sites:[],equipment:[],opportunities:[],tasks:[],activities:[],settings:{}});
const all=loop=>loop.actions.flatMap(r=>[r,...r.supporting]);
const quote=(id,extra={})=>({id,companyId:"c",stage:"Quoted",quotedAt:"2026-11-01",title:"Forklift "+id,value:20000,...extra});
test("unrelated task must not hide an overdue quote",()=>{
 const s=fresh();s.opportunities.push(quote("q"));s.tasks.push({id:"t",companyId:"c",title:"Training call",status:"open",dueDate:today});
 const loop=commercialLoop(s,today);assert.ok(all(loop).some(r=>r.id==="quote:q"));assert.equal(loop.commitmentHints.t,undefined);
});
test("dated task for the same quote avoids a duplicate recommendation",()=>{
 const s=fresh();s.opportunities.push(quote("q"));s.tasks.push({id:"t",companyId:"c",opportunityId:"q",status:"open",dueDate:today});
 assert.ok(!all(commercialLoop(s,today)).some(r=>r.opportunityId==="q"));
});
test("undated task for a specific quote receives the relevant evidence",()=>{
 const s=fresh();s.opportunities.push(quote("q"));s.tasks.push({id:"t",companyId:"c",opportunityId:"q",status:"open"});
 const loop=commercialLoop(s,today);assert.ok(loop.commitmentHints.t.some(r=>r.id==="quote:q"));assert.ok(!all(loop).some(r=>r.opportunityId==="q"));
});
test("multiple independent machine events survive an unrelated task",()=>{
 const s=fresh();s.sites.push({id:"neath",companyId:"c"},{id:"cardiff",companyId:"c"});s.tasks.push({id:"t",companyId:"c",status:"open",dueDate:today});
 s.equipment.push({id:"e1",companyId:"c",siteId:"neath",make:"CAT",contractEndDate:"2026-12-20",serviceDueDate:"2026-12-05"},{id:"e2",companyId:"c",siteId:"cardiff",make:"Mitsubishi",contractEndDate:"2026-12-15"});
 const rows=all(commercialLoop(s,today));for(const id of ["contractEndDate:e1","serviceDueDate:e1","contractEndDate:e2"])assert.ok(rows.some(r=>r.id===id));
 assert.equal(rows.find(r=>r.id==="contractEndDate:e2").siteId,"cardiff");
});
test("an exact equipment evidence key routes to the corresponding reminder only",()=>{
 const s=fresh();s.equipment.push({id:"e",companyId:"c",contractEndDate:"2026-12-20",serviceDueDate:"2026-12-05"});
 s.tasks.push({id:"renew",companyId:"c",equipmentId:"e",evidenceKey:"contractEndDate:e",status:"open",dueDate:today});
 const loop=commercialLoop(s,today);assert.ok(loop.commitmentHints.renew.some(r=>r.id==="contractEndDate:e"));assert.ok(all(loop).some(r=>r.id==="serviceDueDate:e"));
});
test("unknown quote date is distinguished from a stale quotation",()=>{
 const s=fresh();s.opportunities.push(quote("q",{quotedAt:""}));const rows=priorities(s,today);assert.ok(rows.some(r=>r.id==="quote-date:q"));assert.ok(!rows.some(r=>r.id==="quote:q"));
});
test("closed opportunities and orphan records are excluded",()=>{
 const s=fresh();s.opportunities.push(quote("q",{stage:"Won"}),quote("bad",{companyId:"missing"}));assert.ok(!priorities(s,today).some(r=>r.opportunityId==="q"||r.opportunityId==="bad"));
});
test("read-only engine never mutates CRM records",()=>{
 const s=fresh();s.opportunities.push(quote("q"));const before=JSON.stringify(s);commercialLoop(s,today);assert.equal(JSON.stringify(s),before);
});
