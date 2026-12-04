// Genuine Companies House catalogue in actual FSI Chromium, isolated read-only CRM.
// No real company names, registration numbers, screenshots or raw records in logs/artifacts.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,extname} from "node:path";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {performance} from "node:perf_hooks";
import {EMPTY} from "../src/api/state-contract.js";
import {createAtlasCatalogueHandler} from "./atlas-catalogue-handler.mjs";
import {createFusionHandler} from "./atlas-fusion-handler.mjs";
if(process.env.GITHUB_ACTIONS!=="true"||!process.env.ATLAS_REAL_FILE)throw Error("Workshop live catalogue required");
const raw=await readFile(process.env.ATLAS_REAL_FILE),catalogue=JSON.parse(raw);
assert.ok(catalogue.count>10000&&catalogue.records.length===catalogue.count);
const fusion=process.env.ATLAS_FUSION_FILE?JSON.parse(await readFile(process.env.ATLAS_FUSION_FILE)):null,siteHandler=createFusionHandler(async()=>fusion);
const state=structuredClone(EMPTY),shared=createAtlasCatalogueHandler(async()=>catalogue);let sharedReads=0;
const sector=c=>Number(c.slice(0,2))>=10&&Number(c.slice(0,2))<=33?"manufacturing":c.startsWith("46")?"wholesale":c.startsWith("38")?"waste":"logistics";
const expected=(district,kind)=>catalogue.records.filter(r=>r.registeredOfficeDistrict===district&&(kind==="all"||r.sicCodes.some(c=>sector(c)===kind)));
const sample=expected("SA11","manufacturing")[0];assert.ok(sample,"No SA11 manufacturing sample");
// Deliberate fictional account label, matched by official number only. Never persisted or sent to AI.
state.companies.push({id:"lab-account",name:"Fictional identity check only",type:"customer",recordType:"customer",companiesHouseNumber:sample.companyNumber});
let writes=0,server,browser,context;
const temp=mkdtempSync(join(tmpdir(),"atlas-live-browser-"));
try{
 execFileSync("npm",["install","--prefix",temp,"--no-package-lock","--no-audit","--no-fund","playwright-core@1.50.1","@sparticuz/chromium@133.0.0"],{stdio:"inherit",timeout:120000});
 const require=createRequire(join(temp,"package.json")),pw=require("playwright-core"),chromium=require("@sparticuz/chromium");
 server=createServer(async(req,res)=>{try{
  const path=new URL(req.url,"http://localhost").pathname;
  if(path==="/api/atlas-fusion")return siteHandler(req,res);
  if(path==="/api/atlas-catalogue"){sharedReads++;return shared(req,res);}
  if(path==="/api/state"){
   if(req.method!=="GET"){writes++;res.writeHead(403);return res.end(JSON.stringify({error:"Read-only workshop"}));}
   res.writeHead(200,{"Content-Type":"application/json"});return res.end(JSON.stringify({exists:true,version:"atlas-real-readonly",state}));
  }
  if(!/^\/[a-z0-9./-]*$/i.test(path)||path.includes("..")||path.startsWith("/api/")){res.writeHead(404);return res.end();}
  const file=path==="/"?"index.html":path.slice(1),body=await readFile(new URL("../src/"+file,import.meta.url));
  res.writeHead(200,{"Content-Type":{".html":"text/html",".js":"text/javascript",".css":"text/css"}[extname(file)]||"application/octet-stream"});res.end(body);
 }catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const base="http://127.0.0.1:"+server.address().port;
 browser=await pw.chromium.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 context=await browser.newContext({viewport:{width:1360,height:900}});
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.name));page.setDefaultTimeout(15000);
 await page.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
 const open=async p=>{await p.goto(base);await p.locator(".daily-plan").waitFor();if(await p.locator("#mobile-menu").isVisible())await p.locator("#mobile-menu").click();await p.locator('#sidebar [data-view="atlas"]').click();await p.locator("#atlas-one-query").waitFor();};
 const t=performance.now();await open(page);assert.match(await page.locator("#atlas-body").innerText(),/Shared Companies House catalogue/);
 console.log("MAPLE ATLAS SHARED UI LOAD "+JSON.stringify({sourceDate:catalogue.sourceDate,records:catalogue.count,bytes:raw.length,elapsedMs:Math.round(performance.now()-t),manualUploads:0}));
 for(const [district,kind,words] of [["SA11","all",""],["SA11","manufacturing","manufacturers"],["SA1","all",""],["CF31","logistics","warehouses"],["NP20","wholesale","wholesale"]]){
  const started=performance.now();await page.locator("#atlas-one-query").fill(words?"find "+words+" in "+district:district);await page.locator("#atlas-one-form button").click();
  const exp=expected(district,kind),count=await page.locator("#atlas-body article.atlas-card").count();
  assert.equal(count,Math.min(exp.length,10));assert.ok((await page.locator("#atlas-body").innerText()).includes(exp.length.toLocaleString("en-GB")+" matches"));
  const links=await page.locator(".atlas-evidence a").evaluateAll(els=>els.map(e=>e.href).filter(h=>h.includes("company-information.service.gov.uk")));
  const allowed=new Set(exp.map(r=>"https://find-and-update.company-information.service.gov.uk/company/"+r.companyNumber));assert.equal(links.length,count);assert.ok(links.every(h=>allowed.has(h)));
  console.log("MAPLE ATLAS SHARED UI SEARCH "+JSON.stringify({district,sector:kind,matches:exp.length,rendered:count,elapsedMs:Math.round(performance.now()-started)}));
 }
 const journeyStart=performance.now();await page.locator("#atlas-one-query").fill("warehouses in Neath");await page.locator("#atlas-one-query").press("Enter");const neathExpected=expected("SA10","logistics").length+expected("SA11","logistics").length;assert.ok(neathExpected>0);assert.match(await page.locator("#atlas-body").innerText(),new RegExp(neathExpected.toLocaleString("en-GB")+" matches"));assert.equal(await page.locator("#modal.open").count(),0);assert.equal(await page.locator(".atlas-admin[open]").count(),0);assert.ok(performance.now()-journeyStart<30000);console.log("ATLAS FRICTION REAL "+JSON.stringify({task:"warehouses in Neath",inputs:1,submitActions:1,extraDialogs:0,manualUploads:0,matches:neathExpected,elapsedMs:Math.round(performance.now()-journeyStart)}));
 await page.locator("#atlas-one-query").fill("find manufacturers near me");await page.locator("#atlas-one-query").press("Enter");assert.match(await page.locator("#atlas-body").innerText(),/Atlas does not know your current location/);assert.equal(await page.locator("article.atlas-card").count(),0);
 if(fusion){const start=performance.now();await page.locator("#atlas-one-query").fill("");await page.locator("#atlas-one-query").press("Enter");await page.locator("[data-fusion-site]").first().waitFor();assert.equal(await page.locator("[data-fusion-site]").count(),5);assert.match(await page.locator("#atlas-fusion").innerText(),/Suggested businesses/);assert.equal(await page.locator("#atlas-one-query").inputValue(),"");assert.equal(await page.locator("#atlas-register-results").evaluate(e=>e.open),false);assert.equal(await page.locator("[data-fusion-site] a[href^=tel]").count(),0);assert.ok(await page.locator("[data-fusion-site]").filter({hasText:"Listed phone:"}).count()>0);assert.equal(await page.locator(".atlas-admin[open]").count(),0);console.log("ATLAS FUSION REAL BROWSER "+JSON.stringify({siteCards:5,elapsedMs:Math.round(performance.now()-start),crmWrites:writes,manualUploads:0}));}
 if(fusion){const site=fusion.records.find(r=>r.site&&/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(r.site));assert.ok(site);const pc=site.site.match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i)[0];const start=performance.now();await page.locator("#atlas-one-query").fill(pc.replace(/\s/g,"").toLowerCase());await page.locator("#atlas-one-query").press("Enter");await page.locator("[data-fusion-site]").first().getByText("Same listed postcode",{exact:false}).waitFor();assert.equal(await page.locator("#modal.open").count(),0);assert.equal(await page.locator(".atlas-admin[open]").count(),0);console.log("ATLAS POSTCODE REAL "+JSON.stringify({inputs:1,submitActions:1,exactListedPostcodeFirst:true,elapsedMs:Math.round(performance.now()-start),extraDialogs:0}));}
 await page.locator("#atlas-one-query").fill(sample.companyNumber);await page.locator("#atlas-one-form button").click();assert.equal(await page.locator("[data-atlas-pick]").count(),1);
 assert.match(await page.locator("#atlas-body").innerText(),/possible existing account/);await page.locator("[data-atlas-pick]").click();assert.equal(await page.locator("#atlas-account option[value=lab-account]").count(),1);assert.equal(await page.locator("#atlas-account option[value=new]").count(),0);
 await page.locator("#modal [data-close]").first().click();
 await context.close();context=null;await browser.close();browser=await pw.chromium.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const other=await browser.newContext({viewport:{width:390,height:844}});try{const p=await other.newPage();p.setDefaultTimeout(15000);p.on("pageerror",e=>errors.push(e.name));await p.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());await open(p);assert.match(await p.locator("#atlas-body").innerText(),/Shared Companies House catalogue/);await p.locator("#atlas-one-query").fill("find manufacturers in SA11");await p.locator("#atlas-one-form button").click();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+3),false);}finally{await other.close().catch(()=>{});}
 assert.equal(writes,0);assert.equal(errors.length,0);assert.ok(sharedReads>=2);
 console.log("MAPLE ATLAS SHARED REAL UI PASSED "+JSON.stringify({records:catalogue.count,filters:5,independentBrowsers:2,manualUploads:0,sharedReads,crmWrites:writes,browserErrors:errors.length}));
}catch(e){console.error("MAPLE ATLAS REAL UI FAILED",e.name,String(e.message).split("\n")[0].replace(/\b[A-Z0-9]{8}\b/g,"[redacted]").slice(0,180));process.exitCode=1;}
finally{if(context)await context.close().catch(()=>{});if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));rmSync(temp,{recursive:true,force:true});}
