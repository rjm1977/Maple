import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";

// Run with: node --test tests/commercial-integrity.test.mjs
// Exercise the actual saved CRM function, not a second implementation.
const source=readFileSync(new URL("../src/crm.js",import.meta.url),"utf8");
const begin=source.indexOf("function surveyMatchesSite(");
const finish=source.indexOf("\nfunction valuationModal(",begin);
assert.ok(begin>=0&&finish>begin,"Survey workflow must exist");
const code=source.slice(begin,finish);

function fixture({appointmentSite="neath",dealSite="neath",stage="Qualified",prior=false}={}){
 const company={id:"c",name:"Fictional Customer"};
 const task={id:"booking",companyId:"c",siteId:appointmentSite,dueDate:"2026-12-03",status:"open"};
 const deal={id:"deal",companyId:"c",siteId:dealSite,title:"Replacement forklift",stage,value:25000,quotedValue:25000,requirements:{load:"1000kg"}};
 const state={companies:[company],sites:[{id:"neath",companyId:"c"},{id:"cardiff",companyId:"c"}],tasks:[task],activities:[],opportunities:[deal]};
 if(prior)state.tasks.push({id:"quote",companyId:"c",opportunityId:"deal",type:"quotation",status:"open"});
 let writes=0,seq=0;const messages=[];
 const fields={"sv-opportunity":"deal","sv-notes":"Check charger capacity","sv-value":""};
 const deps={state,company:cid=>state.companies.find(x=>x.id===cid),
  $:sel=>({value:fields[sel.slice(1)]||""}),closedOpportunity:o=>["Won","Lost","Deferred"].includes(o.stage),
  siteFor:(sites,cid,sid)=>sites.find(x=>x.id===sid&&x.companyId===cid),
  toast:s=>messages.push(s),confirm:()=>true,id:()=>"generated-"+(++seq),name:c=>c.name,
  stageLabel:o=>o.stage,today:()=>"2026-12-03",doneTask:t=>t.status==="completed",
  calBusinessDay:()=>"2026-12-04",calParse:s=>new Date(s+"T12:00:00"),
  save:async()=>{writes++;return true},close:()=>{},render:()=>{},modal:()=>{},esc:s=>String(s)
 };
 const run=new Function(...Object.keys(deps),"let calendarMonth;\n"+code+"\nreturn saveSurvey;")(...Object.values(deps));
 return {state,task,deal,run,messages,get writes(){return writes}};
}
test("same-depot survey updates one deal and creates one linked quote task",async()=>{
 const f=fixture();await f.run("booking");
 assert.equal(f.writes,1);assert.equal(f.state.opportunities.length,1);assert.equal(f.state.activities.length,1);
 assert.equal(f.deal.value,25000);assert.equal(f.deal.quotedValue,25000);assert.equal(f.deal.requirements.load,"1000kg");
 assert.equal(f.state.activities[0].opportunityId,"deal");assert.equal(f.state.activities[0].siteId,"neath");
 assert.equal(f.state.tasks.filter(x=>x.type==="quotation").length,1);
});
test("a survey cannot modify an opportunity at a different named depot",async()=>{
 const f=fixture({dealSite:"cardiff"});await f.run("booking");
 assert.equal(f.writes,0);assert.equal(f.state.activities.length,0);assert.equal(f.task.status,"open");
 assert.match(f.messages[0],/different depots/);
});
test("orphaned depot reference blocks a save",async()=>{
 const f=fixture({appointmentSite:"deleted",dealSite:"deleted"});await f.run("booking");
 assert.equal(f.writes,0);assert.equal(f.state.activities.length,0);assert.match(f.messages[0],/no longer linked/);
});
test("unassigned opportunity inherits the survey depot",async()=>{
 const f=fixture({dealSite:""});await f.run("booking");assert.equal(f.writes,1);assert.equal(f.deal.siteId,"neath");
});
test("unassigned appointment inherits the opportunity depot",async()=>{
 const f=fixture({appointmentSite:""});await f.run("booking");assert.equal(f.writes,1);assert.equal(f.task.siteId,"neath");
});
test("existing quotation task is retained and repeated survey submission is rejected",async()=>{
 const f=fixture({prior:true});await f.run("booking");await f.run("booking");
 assert.equal(f.writes,1);assert.equal(f.state.activities.length,1);assert.equal(f.state.tasks.filter(x=>x.type==="quotation").length,1);
});
test("quoted opportunity keeps its stage and does not receive another quote task",async()=>{
 const f=fixture({stage:"Quoted"});await f.run("booking");assert.equal(f.writes,1);
 assert.equal(f.deal.stage,"Quoted");assert.equal(f.state.tasks.filter(x=>x.type==="quotation").length,0);
});
