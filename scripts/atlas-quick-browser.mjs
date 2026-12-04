// npm install --no-save --package-lock=false playwright-core@1.50.1 @sparticuz/chromium@133.0.0
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import browserRuntime from "@sparticuz/chromium";
import {readFile} from "node:fs/promises";
import {createHandler,integratedPreviewPath} from "../src/api/state.js";
import {createAtlasCatalogueHandler} from "./atlas-catalogue-handler.mjs";
import {createFusionHandler} from "./atlas-fusion-handler.mjs";
const browser=await chromium.launch({executablePath:await browserRuntime.executablePath(),args:["--no-sandbox"],headless:true});
const home="http://atlas.test",paths=new Set();let raw=null,version=0,fail=false,requests=0,shared=null,fusionData=null;
const error=(message,status)=>Object.assign(Error(message),{status});
const store={
 async head(p){paths.add(p);if(!raw)throw error("not found",404);return {etag:'"v'+version+'"'};},
 async get(p){paths.add(p);return {statusCode:200,stream:new Response(raw).body,blob:{etag:'"v'+version+'"'}};},
 async put(p,body,opts){paths.add(p);assert.equal(opts.access,"private");if(fail)throw error("Test storage outage",503);raw=body;return {etag:'"v'+(++version)+'"'};}
};
const handle=createHandler(store),atlasHandle=createAtlasCatalogueHandler(async()=>shared),fusionHandle=createFusionHandler(async()=>fusionData);
const create=async()=>{
 const c=await browser.newContext({viewport:{width:390,height:844}});
 await c.route("**/*",async r=>{
  const u=new URL(r.request().url());if(u.origin!==home){requests++;return r.abort();}
  if(u.pathname==="/api/state"){
   let data,status;await handle({method:r.request().method(),body:r.request().postData()},{statusCode:200,setHeader(){},end(x){data=x;status=this.statusCode;}});
   return r.fulfill({status,body:data,contentType:"application/json"});
  }
  if(u.pathname==="/api/atlas-fusion"){let data,status;await fusionHandle({method:r.request().method()},{statusCode:200,setHeader(){},end(x){data=x;status=this.statusCode;}});return r.fulfill({status,body:data,contentType:"application/json"});}
  if(u.pathname==="/api/atlas-catalogue"){let data,status;await atlasHandle({method:r.request().method()},{statusCode:200,setHeader(){},end(x){data=x;status=this.statusCode;}});return r.fulfill({status,body:data,contentType:"application/json"});}
  if(u.pathname.startsWith("/api/"))return r.fulfill({status:200,json:{configured:false}});
  try{return r.fulfill({body:await readFile(new URL("../dist"+(u.pathname==="/"?"/index.html":u.pathname),import.meta.url)),contentType:u.pathname.endsWith(".js")?"text/javascript":u.pathname.endsWith(".css")?"text/css":"text/html"});}catch{return r.fulfill({status:404});}
 });
 const p=await c.newPage();p.setDefaultTimeout(7000);const errors=[];p.on("pageerror",e=>errors.push(e.message));return {p,errors};
};
const today=new Date().toISOString().slice(0,10),row={companyNumber:"00001234",name:"Fictional Atlas Fabricators Ltd",registeredOfficeDistrict:"SA11",sicCodes:["25110"],premisesVerified:false,buyingIntent:"Unknown"};
const atlas=async p=>{await p.goto(home);if(await p.locator("#mobile-menu").isVisible())await p.locator("#mobile-menu").click();await p.locator('#sidebar [data-view="atlas"]').click();await p.locator("#atlas-file").waitFor({state:"attached"});};
const select=async p=>p.locator("[data-atlas-check]").first().click();
const save=async p=>p.locator("[data-atlas-check-save]").click();
try{
 const {p,errors}=await create();await atlas(p);
 await p.locator("#atlas-file").setInputFiles({name:"atlas-fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({format:"fsi-atlas-v1",sourceDate:today,count:1,malformedRows:0,records:[row]}))});
 await p.locator("[data-atlas-check]").first().waitFor();assert.equal(await p.locator("#atlas-one-query").count(),1);assert.equal(await p.locator("#modal.open").count(),0);
 await p.locator("#atlas-one-query").fill("manufacturers in Neath");await p.locator("#atlas-one-query").press("Enter");assert.match(await p.locator("#atlas-body").innerText(),/1 matches/);assert.equal(await p.locator(".atlas-admin[open]").count(),0);await p.locator("#atlas-one-query").fill("SA11 1AA");await p.locator("#atlas-one-query").press("Enter");assert.match(await p.locator("#atlas-body").innerText(),/1 matches/);
 await p.locator("#atlas-one-query").fill("find manufacturers in SA11");await p.locator("#atlas-one-form button").click();await p.locator("[data-atlas-check]").first().waitFor();assert.match(await p.locator("#atlas-body").innerText(),/1 matches/);await p.locator(".atlas-evidence summary").first().click();const link=await p.getByRole("link",{name:"Maps ↗",exact:true}).getAttribute("href");
 assert.equal(new URL(link).searchParams.get("query"),row.name+" SA11");assert.equal(version,0);
 await select(p);
 await p.locator("#atlas-check-phone").fill("01632 960444");
 await p.locator("#atlas-check-site").fill("Fictional depot, SA11 1AA");
 await save(p);await p.getByText("Phone & site check saved.",{exact:true}).waitFor();
 assert.equal(await p.locator("#modal a[href^='tel:']").count(),0);
 assert.equal(await p.getByRole("link",{name:"Directions ↗"}).count(),0);
 await p.locator("#atlas-check-status").selectOption("confirmed");await save(p);
 await p.getByText("Add the business website you checked",{exact:false}).waitFor();
 assert.equal(version,1);
 await p.locator("#atlas-check-source").fill("https://example.com/contact");
 fail=true;await save(p);await p.getByText("Save not confirmed.",{exact:false}).waitFor();
 assert.equal(await p.locator("#atlas-check-source").inputValue(),"https://example.com/contact");
 assert.equal(JSON.parse(raw).settings.atlasQuickChecks[row.companyNumber].status,"listed");
 fail=false;await save(p);await p.locator("#modal a[href^='tel:']").waitFor();
 assert.equal(await p.locator("#modal a[href^='tel:']").getAttribute("href"),"tel:01632960444");
 assert.equal(new URL(await p.locator("#modal").getByRole("link",{name:"Directions ↗"}).getAttribute("href")).searchParams.get("destination"),"Fictional depot, SA11 1AA");
 const {p:other,errors:otherErrors}=await create();await atlas(other);
 assert.equal(await other.locator("#atlas-district").count(),0);
 await other.getByRole("button",{name:"Open check",exact:true}).click();
 await other.locator("#modal a[href^='tel:']").waitFor();
 shared={format:"fsi-atlas-v1",sourceDate:today,count:1,malformedRows:0,records:[row]};
 const {p:fresh,errors:freshErrors}=await create();await atlas(fresh);await fresh.locator("#atlas-one-query").waitFor();assert.match(await fresh.locator("#atlas-body").innerText(),/Shared Companies House catalogue/);assert.equal(await fresh.locator("article.atlas-card").count(),1);assert.equal(await fresh.locator("article.atlas-card a[href^=\"tel:\"]").count(),1);assert.equal(version,2);
 shared=null;await atlas(fresh);await fresh.locator("#atlas-one-query").waitFor();assert.match(await fresh.locator("#atlas-body").innerText(),/using saved copy/);assert.deepEqual(freshErrors,[]);
 const data=JSON.parse(raw);
 for(const k of ["companies","sites","contacts","activities","tasks","opportunities"])assert.equal(data[k].length,0);
 assert.deepEqual([...paths],[integratedPreviewPath]);assert.equal(version,2);assert.deepEqual([...errors,...otherErrors],[]);
 const noOverflow=await other.locator("#modal .modal").evaluate(el=>el.getBoundingClientRect().right<=innerWidth+2);
 assert.ok(noOverflow);
 // Independent fresh browser with no registered-company catalogue, no AI and a mapped site.
 const site={id:"stress-fictional-site",name:"Fictional Independent Works",category:"metal_fabrication",sector:"manufacturing",longitude:-3.8,latitude:51.65,sourceConfidence:.9,operatingStatus:"open",premisesVerified:false,buyingIntent:"Unknown",legalIdentityVerified:false,requiresHumanReview:true,researchStatus:"no_exact_name",suggestedCompanyNumber:null,district:"SA11",phone:"01632960445",domain:"example.com",website:"",site:"Fictional Works, SA11 1AA"};
 fusionData={format:"atlas-fusion-v1",source:"Overture Maps Places",retrievedDate:today,companySnapshotDate:today,bounds:[-4.06,51.55,-3.64,51.72],count:1,records:[site]};
 const {p:fusionPage,errors:fusionErrors}=await create();await atlas(fusionPage);
 await fusionPage.locator("[data-fusion-site]").waitFor();assert.equal(await fusionPage.locator("#atlas-one-query").inputValue(),"");assert.match(await fusionPage.locator("#atlas-fusion").innerText(),/Suggested businesses/);
 assert.equal(await fusionPage.locator("[data-fusion-site] a[href^=tel]").count(),0);
 await fusionPage.locator("#atlas-one-query").fill("sa111aa");await fusionPage.locator("#atlas-one-query").press("Enter");await fusionPage.locator("[data-fusion-site]").getByText("Same listed postcode",{exact:false}).waitFor();assert.equal(await fusionPage.locator("#atlas-one-query").count(),1);assert.equal(await fusionPage.locator("#modal.open").count(),0);await fusionPage.locator("#atlas-one-query").fill("SW1A1AA");await fusionPage.locator("#atlas-one-query").press("Enter");assert.match(await fusionPage.locator("#atlas-fusion").innerText(),/outside the available Atlas postcode areas/);assert.equal(await fusionPage.locator("[data-fusion-site]").count(),0);console.log("ATLAS POSTCODE MOBILE PASSED: one input, compact postcode, exact listing priority, outside area blocked, no dialog.");
 await fusionPage.locator("#atlas-one-query").fill("manufacturers in Neath");await fusionPage.locator("#atlas-one-query").press("Enter");
 await fusionPage.locator("[data-fusion-site]").waitFor();assert.equal(await fusionPage.locator(".atlas-admin[open]").count(),0);
 assert.equal(await fusionPage.locator("#modal.open").count(),0);
 fail=true;await fusionPage.locator("[data-fusion-save]").click();await fusionPage.getByText("Save failed:",{exact:false}).first().waitFor();
 await fusionPage.locator("[data-fusion-save]").waitFor();assert.equal(version,2);assert.equal(JSON.parse(raw).settings.atlasSiteSaved,undefined);
 fail=false;await fusionPage.locator("[data-fusion-save]").click();await fusionPage.locator("[data-fusion-site]").filter({hasText:"Saved for research"}).waitFor();assert.equal(version,3);
 assert.equal(Object.keys(JSON.parse(raw).settings.atlasSiteSaved).length,1);
 for(const k of ["companies","sites","contacts","activities","tasks","opportunities"])assert.equal(JSON.parse(raw)[k].length,0);
 fusionData=null;await atlas(fusionPage);await fusionPage.locator("#atlas-fusion").getByText("Using saved mapped sites",{exact:false}).waitFor();await fusionPage.getByText("Saved research sites · 1",{exact:true}).click();await fusionPage.locator("[data-fusion-reopen]").click();await fusionPage.locator("[data-fusion-site]").filter({hasText:"Saved for research"}).waitFor();
 assert.equal(await fusionPage.locator("[data-fusion-save]").count(),0);assert.equal(await fusionPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth+3),false);
 assert.deepEqual(fusionErrors,[]);assert.equal(version,3);
 // Distinct fictional site, auto recommendation skip, persistence, explicit recovery.
 fusionData={format:"atlas-fusion-v1",source:"Overture Maps Places",retrievedDate:today,companySnapshotDate:today,bounds:[-4.06,51.55,-3.64,51.72],count:2,records:[site,{...site,id:"stress-skip-site",name:"Fictional Skip Works",latitude:51.66}]};
 const {p:skipPage,errors:skipErrors}=await create();await atlas(skipPage);await skipPage.locator("[data-fusion-skip]").waitFor();assert.equal(await skipPage.locator("#atlas-one-query").inputValue(),"");assert.equal(await skipPage.locator("[data-fusion-site]").count(),1);await skipPage.locator("[data-fusion-skip]").click();await skipPage.locator("#atlas-fusion").getByText("No new mapped suggestions.",{exact:false}).waitFor();assert.equal(version,4);assert.equal(Object.keys(JSON.parse(raw).settings.atlasSiteDismissed).length,1);await atlas(skipPage);await skipPage.locator("#atlas-fusion").getByText("No new mapped suggestions.",{exact:false}).waitFor();await skipPage.getByText("Skipped businesses · 1",{exact:true}).click();await skipPage.locator("[data-fusion-restore]").click();await skipPage.locator("[data-fusion-site]").filter({hasText:"Fictional Skip Works"}).waitFor();assert.equal(version,5);assert.deepEqual(skipErrors,[]);console.log("ATLAS AUTOPILOT SKIP RESTORE PASSED: no typing, one skip, fresh reload, reversible decision.");
 // Test calendar-aware zero-input recommendation through actual mobile browser.
 const seeded=JSON.parse(raw);
 seeded.tasks.push({id:"calendar-autopilot-test",title:"Fictional prospecting day",calendarEvent:true,eventType:"prospecting-day",type:"appointment",category:"appointment",companyId:"",siteId:"",dueDate:today,status:"open",allDay:true,location:"Industrial estate, SA12 1AA"});
 raw=JSON.stringify(seeded);
 fusionData={format:"atlas-fusion-v1",source:"Overture Maps Places",retrievedDate:today,companySnapshotDate:today,bounds:[-4.06,51.55,-3.64,51.72],count:2,records:[{...site,id:"calendar-near-site",name:"Fictional SA12 Works",district:"SA12",site:"Fictional Works, SA12 1AA"},{...site,id:"calendar-other-site",name:"Fictional SA11 Works"}]};
 const {p:dayPage,errors:dayErrors}=await create();await atlas(dayPage);await dayPage.locator("[data-atlas-day-context]").waitFor();await dayPage.locator("[data-fusion-site]").waitFor();
 assert.equal(await dayPage.locator("#atlas-one-query").inputValue(),"");assert.equal(await dayPage.locator("[data-fusion-site]").count(),1);assert.match(await dayPage.locator("[data-fusion-site]").innerText(),/Fictional SA12 Works/);assert.equal(await dayPage.locator("#modal.open").count(),0);assert.equal(version,5);
 await dayPage.locator("#atlas-one-query").fill("SA11");await dayPage.locator("#atlas-one-query").press("Enter");await dayPage.locator("[data-fusion-site]").waitFor();assert.match(await dayPage.locator("[data-fusion-site]").innerText(),/Fictional SA11 Works/);await dayPage.getByRole("button",{name:"Back to Autopilot",exact:true}).click();await dayPage.locator("[data-fusion-site]").waitFor();assert.match(await dayPage.locator("[data-fusion-site]").innerText(),/Fictional SA12 Works/);assert.deepEqual(dayErrors,[]);assert.equal(version,5);
 console.log("ATLAS CALENDAR MOBILE PASSED: zero typed input, planned visit postal district, manual override, one-click return, no CRM writes.");
 console.log("ATLAS FUSION FAILURE BROWSER PASSED: no company catalogue, no AI, one query, one save, failed write rolled back, reopened saved site, no duplicate records, mobile width.");
 console.log("PASS on mobile: dedicated Atlas navigation, one search, Maps URL, no calls for listed-only, failed save retains input, confirmed call/directions, saved check in a fresh browser, no CRM records created.");
}finally{await browser.close();}
