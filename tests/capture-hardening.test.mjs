import test from "node:test";
import assert from "node:assert/strict";
import {captureProposals,captureId,planCapture} from "../src/capture-plan.js";
const now="2026-12-03T10:00:00Z";
const fresh=(notes="Needs a stacker quote. Call on 2026-12-08.")=>({companies:[{id:"c",name:"Fictional"},{id:"other",name:"Other"}],sites:[{id:"a",companyId:"c"},{id:"b",companyId:"c"},{id:"x",companyId:"other"}],contacts:[],equipment:[],opportunities:[],tasks:[],activities:[{id:"note",companyId:"c",siteId:"a",notes}]});
const quote={kind:"opportunity",title:"Stacker quote",evidence:"Needs a stacker quote",dueDate:""},task={kind:"task",title:"Call customer",evidence:"Call on 2026-12-08",dueDate:"2026-12-08"};
const get=(s,raw=[quote,task])=>captureProposals(raw,s.activities[0]);
const choose=(p,extra={})=>({key:p.key,title:p.title,dueDate:p.dueDate,...extra});
const apply=(s,plan)=>{for(const {collection,record} of plan.records)s[collection].push(record);Object.assign(s.activities[0],plan.activityPatch);};
test("negated requirements, including a clipped excerpt, do not become proposals",()=>{
 for(const notes of ["Customer does not need a new forklift.","Customer doesn't need a new forklift.","No new forklift required.","New forklift rejected.","New forklift cancelled."]){
  const s=fresh(notes);assert.equal(get(s,[{kind:"opportunity",title:"New forklift",evidence:"new forklift"}]).length,0,notes);
 }
});
test("uncertainty and hypothetical requirements do not become proposals",()=>{
 for(const notes of ["Maybe a new forklift.","Might need a new forklift.","If required, a new forklift.","Hypothetical new forklift."]){
  const s=fresh(notes);assert.equal(get(s,[{kind:"opportunity",title:"New forklift",evidence:"new forklift"}]).length,0,notes);
 }
});
test("unrelated evidence cannot support invented quantities, pricing or specifications",()=>{
 const s=fresh();for(const title of ["Purchase 10 reach trucks for £100000","Stacker quote £25000","Electric stacker quote","Stacker quote 1000kg"])assert.equal(get(s,[{...quote,title}]).length,0,title);
});
test("word fragments cannot be passed as verbatim evidence",()=>{
 const s=fresh("No stackerquote needed. Other forklift enquiry.");assert.equal(get(s,[{...quote,evidence:"stackerquote",title:"Stacker"}]).length,0);
});
test("currency cannot be introduced into an otherwise identical quantity",()=>{
 const s=fresh("Needs 2500 kg capacity.");assert.equal(get(s,[{kind:"opportunity",title:"£2500",evidence:"Needs 2500 kg capacity"}]).length,0);
});
test("same evidence paraphrases collapse and identity survives title change",()=>{
 const s=fresh();const p=get(s,[quote,{...quote,title:"Quote for a stacker"}]);assert.equal(p.length,1);assert.equal(p[0].key,get(s,[{...quote,title:"Quote for a stacker"}])[0].key);
});
test("unrelated negative sentence does not conceal genuine positive requirement",()=>{
 const s=fresh("No new forklift required. Needs a stacker quote. Call on 2026-12-08.");assert.equal(get(s).length,2);
});
test("depot is inherited from a valid existing deal, never a foreign site",()=>{
 const s=fresh();s.activities[0].siteId="";s.opportunities.push({id:"good",companyId:"c",siteId:"b",stage:"Quoted"},{id:"bad",companyId:"c",siteId:"x",stage:"Quoted"},{id:"gone",companyId:"c",siteId:"missing",stage:"Quoted"});
 const p=get(s)[1];assert.equal(planCapture(s,"note",[p],[choose(p,{link:"good"})],now).records[0].record.siteId,"b");
 for(const link of ["bad","gone"])assert.throws(()=>planCapture(s,"note",[p],[choose(p,{link})],now),/company and depot/);
});
test("same title with different deals or dates is distinct, exact duplicate blocked",()=>{
 const s=fresh();s.opportunities.push({id:"d1",companyId:"c",siteId:"a",stage:"Quoted"},{id:"d2",companyId:"c",siteId:"a",stage:"Quoted"});s.tasks.push({id:"t",companyId:"c",siteId:"a",title:"Call customer",opportunityId:"d1",status:"open",dueDate:"2026-12-08"});
 const p=get(s)[1];assert.throws(()=>planCapture(s,"note",[p],[choose(p,{link:"d1"})],now),/matching record/);assert.equal(planCapture(s,"note",[p],[choose(p,{link:"d2"})],now).records.length,1);assert.equal(planCapture(s,"note",[p],[choose(p,{link:"d1",dueDate:"2026-12-09"})],now).records.length,1);
});
test("partial approval survives JSON reload and can finish without losing record history",()=>{
 let s=fresh(),p=get(s),first=planCapture(s,"note",p,[choose(p[0])],now);assert.equal(first.activityPatch.aiReviewedAt,"");assert.equal(first.activityPatch.aiPendingProposals.length,1);apply(s,first);s=JSON.parse(JSON.stringify(s));const a=s.activities[0];const pending=a.aiPendingProposals;const second=planCapture(s,"note",pending,[choose(pending[0],{link:s.opportunities[0].id})],now);apply(s,second);assert.equal(s.tasks[0].opportunityId,s.opportunities[0].id);assert.equal(a.aiApprovedIds.length,2);assert.equal(a.aiPendingProposals.length,0);assert.equal(a.aiReviewedAt,now);assert.throws(()=>planCapture(s,"note",p,[choose(p[0])],now),/no longer available/);
});
test("partial approval cannot recreate a previously accepted record even after AI rephrases",()=>{
 const s=fresh(),p=get(s);apply(s,planCapture(s,"note",p,[choose(p[0])],now));const renamed=get(s,[{...quote,title:"Quote for a stacker"}])[0];assert.throws(()=>planCapture(s,"note",[renamed],[choose(renamed)],now),/matching record/);
});
test("untrusted additional fields are stripped, invalid calendar dates cleared",()=>{
 const s=fresh("Call on 2027-02-30.");const p=get(s,[{...task,evidence:"Call on 2027-02-30",dueDate:"2027-02-30",value:99999,stage:"Won",companyId:"other"}])[0];assert.equal(p.dueDate,"");for(const field of ["value","stage","companyId"])assert.ok(!(field in p));
});
test("failed validation leaves state unchanged even when a valid choice precedes it",()=>{
 const s=fresh(),p=get(s),before=JSON.stringify(s);assert.throws(()=>planCapture(s,"note",p,[choose(p[0]),choose(p[1],{link:"missing"})],now),/company and depot/);assert.equal(JSON.stringify(s),before);
});
test("malformed proposal flood is limited to eight and three per category",()=>{
 const s=fresh(Array.from({length:20},(_,i)=>"Needs truck "+i+".").join(" "));const rows=Array.from({length:20},(_,i)=>({kind:"opportunity",title:"Truck "+i,evidence:"Needs truck "+i}));assert.equal(get(s,[null,{kind:"task",title:5,evidence:"Needs truck 1"},...rows]).length,3);
});
test("200 independent mixed-company conversations: no lost history, duplicate IDs or cross-depot links",()=>{
 const s=fresh();s.companies=[];s.sites=[];s.activities=[];
 for(let i=0;i<200;i++){const cid="c"+i,sid="d"+i,aid="n"+i;s.companies.push({id:cid,name:"Fictional "+i});s.sites.push({id:sid,companyId:cid});s.activities.push({id:aid,companyId:cid,siteId:sid,notes:"Needs a stacker quote. Call on 2026-12-08. No new forklift required."});}
 for(const a of s.activities){const p=captureProposals([quote,task,{kind:"opportunity",title:"New forklift",evidence:"new forklift required"}],a);assert.equal(p.length,2);const first=planCapture(s,a.id,p,[choose(p[0])],now);for(const {collection,record} of first.records)s[collection].push(record);Object.assign(a,first.activityPatch);const next=planCapture(s,a.id,a.aiPendingProposals,[choose(a.aiPendingProposals[0],{link:captureId(a.id,p[0].key)})],now);for(const {collection,record} of next.records)s[collection].push(record);Object.assign(a,next.activityPatch);assert.equal(a.aiApprovedIds.length,2);}
 assert.equal(s.opportunities.length,200);assert.equal(s.tasks.length,200);assert.equal(new Set([...s.opportunities,...s.tasks].map(r=>r.id)).size,400);
 for(const t of s.tasks){const o=s.opportunities.find(o=>o.id===t.opportunityId);assert.equal(o.companyId,t.companyId);assert.equal(o.siteId,t.siteId);}
});
