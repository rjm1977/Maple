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
if(process.env.GITHUB_ACTIONS!=="true"||!process.env.ATLAS_REAL_FILE)throw Error("Workshop live catalogue required");
const raw=await readFile(process.env.ATLAS_REAL_FILE),catalogue=JSON.parse(raw);
assert.ok(catalogue.count>10000&&catalogue.records.length===catalogue.count);
const state=structuredClone(EMPTY);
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
 const open=async()=>{await page.goto(base);await page.locator(".daily-plan").waitFor();await page.locator('#sidebar [data-view="call"]').click();await page.locator("[data-research]").click();await page.locator("[data-atlas-open]").click();};
 await open();await page.locator("#atlas-file").waitFor();
 const t=performance.now();await page.locator("#atlas-file").setInputFiles({name:"official-atlas.json",mimeType:"application/json",buffer:raw});
 await page.locator("#atlas-district").waitFor();
 assert.ok((await page.locator("#atlas-body").innerText()).includes(catalogue.count.toLocaleString("en-GB")+" research candidates"));
 console.log("MAPLE ATLAS REAL UI LOAD "+JSON.stringify({sourceDate:catalogue.sourceDate,records:catalogue.count,bytes:raw.length,elapsedMs:Math.round(performance.now()-t),malformedExcluded:catalogue.malformedRows}));
 for(const [district,kind] of [["SA11","all"],["SA11","manufacturing"],["SA1","all"],["CF31","logistics"],["NP20","wholesale"]]){
  await page.locator("#atlas-district").fill(district);await page.locator("#atlas-sector").selectOption(kind);
  await page.locator("#atlas-query").fill("");const started=performance.now();await page.locator("[data-atlas-search]").click();
  const exp=expected(district,kind),count=await page.locator("[data-atlas-pick]").count();
  assert.equal(count,Math.min(exp.length,30));
  assert.ok((await page.locator("#atlas-body").innerText()).includes(exp.length.toLocaleString("en-GB")+" matches"));
  const links=await page.locator("#atlas-body article a").evaluateAll(els=>els.map(e=>e.href));
  assert.ok(links.every((href,i)=>href==="https://find-and-update.company-information.service.gov.uk/company/"+exp[i].companyNumber),"Official links do not match catalogue");
  console.log("MAPLE ATLAS REAL UI SEARCH "+JSON.stringify({district,sector:kind,matches:exp.length,rendered:count,elapsedMs:Math.round(performance.now()-started)}));
 }
 await page.locator("#atlas-district").fill("");await page.locator("#atlas-sector").selectOption("all");await page.locator("#atlas-query").fill(sample.companyNumber);await page.locator("[data-atlas-search]").click();
 assert.equal(await page.locator("[data-atlas-pick]").count(),1);
 assert.ok((await page.locator("#atlas-body").innerText()).includes("possible existing account"));
 await page.locator("[data-atlas-pick]").click();assert.equal(await page.locator("#atlas-account option[value=lab-account]").count(),1);
 assert.equal(await page.locator("#atlas-account option[value=new]").count(),0);
 assert.ok((await page.locator("#modal").innerText()).includes("Do not visit the registered office without checking"));
 // No approval or CRM mutation. Reload independently and verify persisted catalogue.
 await open();await page.locator("#atlas-district").waitFor();assert.ok((await page.locator("#atlas-body").innerText()).includes(catalogue.count.toLocaleString("en-GB")+" research candidates"));
 await page.setViewportSize({width:390,height:844});await page.locator("#atlas-district").fill("SA11");await page.locator("#atlas-sector").selectOption("manufacturing");await page.locator("[data-atlas-search]").click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+3),false);
 assert.equal(writes,0);assert.equal(errors.length,0);
 console.log("MAPLE ATLAS REAL UI PASSED "+JSON.stringify({records:catalogue.count,filters:5,officialLinks:true,existingIdentity:true,afterReload:true,mobileWidth:true,crmWrites:writes,browserErrors:errors.length}));
}catch(e){console.error("MAPLE ATLAS REAL UI FAILED",e.name,String(e.message).split("\n")[0].replace(/\b[A-Z0-9]{8}\b/g,"[redacted]").slice(0,180));process.exitCode=1;}
finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));rmSync(temp,{recursive:true,force:true});}
