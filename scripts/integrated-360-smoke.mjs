// Run after npm ci and installing Playwright and its Chromium browser locally.
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import {createServer} from "node:http";
import assert from "node:assert/strict";
import {createHandler,integratedPreviewPath} from "../src/api/state.js";
import {integratedFixture} from "../src/api/integrated-fixture.js";
const empty={schemaVersion:6,companies:[],contacts:[],sites:[],equipment:[],tasks:[],activities:[],opportunities:[],settings:{}};
const site="fsi-example-neath",deal="fsi-example-sale",company="fsi-example-cwm", paths=new Set(),aiCalls=[];
let writes=0,raw=null;
const tag=()=>'"'+writes+'"';
const storage={
 async head(path){paths.add(path);if(!raw)throw Object.assign(Error("Absent"),{status:404});return {etag:tag()};},
 async get(path){paths.add(path);return {statusCode:200,stream:new Response(raw).body,blob:{etag:tag()}};},
 async put(path,state,o){paths.add(path);assert.equal(o.access,"private");if(raw)assert.equal(o.ifMatch,tag());raw=state;writes++;return {etag:tag()};}
};
const handler=createHandler(storage,integratedPreviewPath,()=>integratedFixture(empty));
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,"http://localhost"),p=url.pathname==="/"?"/index.html":url.pathname;
 try{
 if(p==="/api/state"){let s="";for await(const c of req)s+=c;req.body=s;return handler(req,res);}
 if(p==="/api/assistant"){
  const chunks=[];for await(const c of req)chunks.push(c);if(chunks.length)aiCalls.push(JSON.parse(Buffer.concat(chunks).toString()));
  res.setHeader("Content-Type","application/json");return res.end(JSON.stringify({configured:true,result:{nextAction:"Confirm the requirements before quoting",facts:["One planned replacement"]}}));
 }
 if(!/^\/[a-z0-9.-]+\.(html|js|css)$/.test(p)){res.writeHead(404);return res.end();}
 const body=await readFile(new URL("../dist"+p,import.meta.url));
 res.setHeader("Content-Type",p.endsWith(".js")?"text/javascript":p.endsWith(".css")?"text/css":"text/html");res.end(body);
 }catch{res.writeHead(500);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const a=await browser.newContext(),b=await browser.newContext({viewport:{width:390,height:844}}),p=await a.newPage(),mobile=await b.newPage(),errors=[];
for(const context of [a,b])await context.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
p.on("pageerror",e=>errors.push(e.message));mobile.on("pageerror",e=>errors.push(e.message));
p.setDefaultTimeout(8500);mobile.setDefaultTimeout(8500);
const state=()=>JSON.parse(raw);
const toast=async value=>p.locator("#toast").getByText(value,{exact:false}).waitFor();
const button=(n,scope=p)=>scope.getByRole("button",{name:n,exact:true});
const pane=n=>button(n,p.getByRole("navigation",{name:"Company 360 sections"})).click();
try{
 await p.goto(base+"/?start=360");
 await p.locator('[data-integrated-lane="calls"]').click();
 await button("Open Company 360").click();
 await p.locator(".integrated-title h1").getByText("Cwm Valley Logistics",{exact:false}).waitFor();
 assert.equal(await p.locator(".coverage-arm").count(),7);
 await button("Prepare with AI").click();
 await p.getByText("Confirm the requirements before quoting",{exact:true}).waitFor();
 assert.deepEqual(aiCalls[0],{action:"next",companyId:company,siteId:site});
 await p.locator(".integrated-next [data-task-outcome]").click();
 await p.locator("#interaction-notes").fill("Morgan confirmed a replacement electric forklift. Visit the Neath site.");
 await p.locator("#interaction-next").fill("Bring a tape measure to the survey");
 await p.locator('[data-save-interaction]').click();
 await p.getByText("Outcome saved",{exact:false}).waitFor();
 assert.equal(state().activities.filter(x=>x.type==="call").length,1);
 assert.equal(state().tasks.find(x=>x.id==="fsi-example-call").status,"completed");
 await pane("Enquiries & quotes");
 await button("Book survey").click();
 assert.equal(await p.locator("#cal-opportunity").inputValue(),deal);
 assert.equal(await p.locator("#cal-location").inputValue(),"Neath depot");
 await p.locator("[data-cal-save]").click();
 await p.getByText("Booking saved to the shared CRM calendar.",{exact:true}).waitFor();
 const booking=state().tasks.find(t=>t.eventType==="site-survey");
 assert.equal(booking.opportunityId,deal);assert.equal(booking.siteId,site);
 await pane("Actions & bookings");
 await button("Record survey").click();
 await p.locator("#sv-load").fill("2,000 kg");
 await p.locator("#sv-height").fill("4.7 metres");
 await p.locator("#sv-application").fill("Indoor pallet handling");
 await p.locator("[data-save-survey]").click();
 await p.locator("#modal").getByText("Survey saved",{exact:false}).waitFor();
 assert.equal(state().opportunities.length,1);
 assert.equal(state().opportunities[0].requirements.liftHeight,"4.7 metres");
 await p.locator("#modal [data-opp-edit]").click();
 await p.locator(".integrated-survey-notes").getByText("4.7 metres",{exact:false}).waitFor();
 await p.locator("#oe-quotedValue").fill("21950");
 await p.locator("#oe-value").fill("21950");
 await p.locator("#oe-stage").selectOption("Quoted");
 await p.locator("[data-opp-save]").click();
 await p.getByText("Opportunity and confirmed handover saved.",{exact:true}).waitFor();
 assert.equal(state().opportunities[0].quotedValue,21950);
 await pane("Enquiries & quotes");
 const [draft]=await Promise.all([p.waitForEvent("popup"),button("Draft quote").click()]);
 await draft.getByText("Draft quotation",{exact:false}).first().waitFor();
 await draft.close();
 await button("Edit",p.locator(".opportunity-line")).click();
 await p.locator("#oe-quotedValue").fill("21450");
 await p.locator("#oe-stage").selectOption("Won");
 await p.locator("#oe-aftersales").fill("Prepare delivery handover");
 await p.locator("[data-opp-save]").click();
 await p.locator("#modal").waitFor({state:"hidden"});
 assert.equal(state().opportunities[0].quotedValue,21450);
 assert.equal(state().opportunities[0].stage,"Won");
 assert.equal(state().companies.length,1);assert.equal(state().companies[0].recordType,"customer");
 assert.equal(state().tasks.filter(t=>t.title==="Prepare delivery handover"&&t.siteId===site&&t.opportunityId===deal).length,1);
 await mobile.goto(base+"/?company="+company+"&site="+site);
 await mobile.getByRole("navigation",{name:"Company 360 sections"}).getByRole("button",{name:"Actions & bookings"}).click();
 await mobile.getByText("Prepare delivery handover",{exact:true}).waitFor();
 assert.deepEqual(errors,[]);assert.deepEqual([...paths],[integratedPreviewPath]);assert.equal(writes,5);
 console.log("PASS: integrated Radar → 360 → original call, calendar, survey, editable quote and one won handover, shared across browsers. Scoped AI request; protected-host connectivity not tested.");
}finally{await browser.close();server.close();}
