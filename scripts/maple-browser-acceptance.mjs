import {writeStaticCatalogue} from "./atlas-static-pack.mjs";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
// Public live page inspection and real Chromium interactions against disposable fixture data.
// No production credentials, login attempts, writes, provider calls or source imports.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {pathToFileURL} from "node:url";
import {fixture} from "../cloud/fusion/field-test-fixture.mjs";
import worker from "../cloud/fusion/worker.mjs";
import {readFileSync} from "node:fs";
const {chromium}=await import(pathToFileURL(process.env.MAPLE_PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({executablePath:process.env.MAPLE_CHROME,headless:true,args:["--no-sandbox"]});
const live="https://maple-fusion-pilot.rjmaple.workers.dev";
const output=(name,data)=>console.log("BROWSER_AUDIT "+JSON.stringify({name,...data}));
try{
 const liveContext=await browser.newContext({viewport:{width:1280,height:800}});
 const p=await liveContext.newPage();
 try{
  const res=await p.goto(live+"/live",{waitUntil:"domcontentloaded",timeout:15000});
  const body=await p.locator("body").innerText();
  output("live release",{http:res.status(),release:JSON.parse(body).release});
  const root=await p.goto(live+"/",{waitUntil:"domcontentloaded",timeout:15000});
  output("live landing",{http:root.status(),title:await p.title(),heading:await p.locator("h1").first().innerText(),loginFields:await p.locator("input[type=password]").count(),practice:await p.getByText("Five real businesses with public contact evidence.").count()});
  const priv=await p.goto(live+"/workspace",{waitUntil:"domcontentloaded",timeout:15000});
  output("live workspace",{http:priv.status(),loginLabel:await p.locator("label[for=code]").innerText(),status:await p.locator("#loginStatus").innerText()});
 }catch(e){output("live inspection unavailable",{reason:String(e.message).slice(0,250)})}
 finally{await liveContext.close()}
 const f=fixture(120);for(const name of ["0007_groq_proof.sql","0009_workspace_auth.sql"])f.sql.exec(readFileSync(new URL("../cloud/fusion/migrations/"+name,import.meta.url),"utf8"));
 const env={DB:f.db,MAPLE_WORKSPACE_PASSWORD:"ab".repeat(32)};
 const assetRoot=mkdtempSync(join(tmpdir(),"maple-browser-assets-"));const records=[...f.base.slice(0,12).map(x=>({...x,registeredOfficeDistrict:"CF31"})),...f.base.slice(12,24)];const manifest=writeStaticCatalogue({format:"fsi-atlas-v1",sourceDate:"2026-12-01",count:records.length,records},"onspd-2026-11-0123456789abcdef",assetRoot);
 const server=createServer(async(req,res)=>{
  try{if(req.url==="/atlas-knowledge/manifest.json"||new RegExp("^/atlas-knowledge/"+manifest.snapshot+"/(?:SA11|CF31)\\.json$").test(req.url)){const raw=readFileSync(join(assetRoot,req.url.slice("/atlas-knowledge/".length)));res.writeHead(200,{"Content-Type":"application/json"});res.end(raw);return}const chunks=[];for await(const c of req)chunks.push(c);const response=await worker.fetch(new Request("http://"+req.headers.host+req.url,{method:req.method,headers:req.headers,...(["GET","HEAD"].includes(req.method)?{}:{body:Buffer.concat(chunks)})}),env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}
  catch{res.writeHead(500);res.end("Fixture request failed")}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
 const context=await browser.newContext({viewport:{width:390,height:844}});
 // Keep the entire fixture journey local. Never open public company links.
 await context.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
 const p2=await context.newPage();const errors=[];p2.on("pageerror",e=>errors.push(e.message));p2.setDefaultTimeout(6000);
 const start=Date.now();
 try{
  await p2.goto(origin+"/");assert.equal(await p2.locator("input[type=password]").count(),0);await p2.getByRole("button",{name:"Find my next prospects"}).click();await p2.locator("#results article").first().waitFor();assert.equal(await p2.locator("#results article").count(),3);assert.equal(await p2.locator("#results article a[href^=tel]").count(),3);assert.equal(await p2.locator("#results article h3").first().innerText(),"John Pearce (Glynneath)");await p2.getByLabel("Postcode or district").fill("SA11 4SR");await p2.getByRole("button",{name:"Find my next prospects"}).click();await p2.getByRole("heading",{name:"Mollart Engineering (Resolven)",exact:true}).first().waitFor();await p2.waitForFunction(()=>document.querySelector("#results article h3")?.textContent==="Mollart Engineering (Resolven)");assert.equal(await p2.locator("#results article h3").first().innerText(),"Mollart Engineering (Resolven)");await p2.locator("#results article").first().getByRole("button",{name:"Save",exact:true}).click();await p2.getByRole("button",{name:"Saved",exact:true}).click();await p2.getByRole("button",{name:"Add to my sales"}).click();await p2.getByRole("heading",{name:"My follow-ups"}).waitFor();assert.equal(f.sql.prepare("SELECT count(*) n FROM fusion_state").get().n,0);assert.equal(f.sql.prepare("SELECT count(*) n FROM atlas_field_memory").get().n,0);output("public practice journey",{pass:true,passwordFields:0,cloudWrites:0,fictional:false});await p2.getByLabel("Postcode or district").fill("CF31");await p2.getByRole("button",{name:"Find my next prospects"}).click();await p2.getByText("Research only · trading site unknown",{exact:false}).first().waitFor();assert.equal(await p2.locator("#results article").count(),3);assert.equal(await p2.locator("#results article a[href^=tel]").count(),0);assert.equal(await p2.getByRole("button",{name:"More prospects"}).count(),0);assert.equal(f.sql.prepare("SELECT count(*) n FROM fusion_state").get().n,0);output("public static knowledge journey",{pass:true,district:"CF31",manifestRecords:manifest.recordCount,phoneFabrications:0,cloudWrites:0,fixture:true});
  await p2.goto(origin+"/account-preview");await p2.getByRole("heading",{name:"Example Engineering",exact:true}).waitFor();await p2.getByRole("button",{name:"Service: Confirmed not supplied"}).click();await p2.getByText("Illustrative customer confirms another service provider.",{exact:false}).waitFor();await p2.getByRole("button",{name:"Training: Not established"}).click();await p2.getByText("No evidence recorded.",{exact:false}).waitFor();await p2.getByRole("button",{name:"Prepare conversation"}).click();assert.equal(await p2.getByRole("button",{name:"Hide preparation"}).count(),1);assert.equal(await p2.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p2.setViewportSize({width:1280,height:800});assert.equal(await p2.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p2.setViewportSize({width:390,height:844});output("company hub browser",{pass:true,arms:6,viewport:"390 and 1280",unknownDistinct:true,interactive:true,fictional:true});
  await p2.goto(origin+"/workspace");await p2.getByLabel("Private access key").fill(env.MAPLE_WORKSPACE_PASSWORD);
  await p2.getByRole("button",{name:"Open Atlas"}).click();await p2.getByRole("heading",{name:"Where are you selling today?"}).waitFor();
  await p2.getByLabel("Postcode or district").fill("SA11");await p2.getByRole("button",{name:"Find my next prospects"}).click();
  await p2.locator("#results article").first().waitFor();assert.equal(await p2.locator("#results article").count(),5);
  const first=await p2.locator("#results article h3").first().innerText();
  await p2.locator("#results article").first().getByRole("button",{name:"Save",exact:true}).click();
  await p2.waitForFunction(name=>!Array.from(document.querySelectorAll("#results article h3")).some(x=>x.textContent===name),first);
  await p2.getByRole("button",{name:"Saved",exact:true}).click();await p2.getByRole("heading",{name:"Saved prospects"}).waitFor();
  await p2.getByRole("heading",{name:first,exact:true}).waitFor();
  await p2.getByRole("button",{name:"Add to my sales"}).click();
  await p2.getByRole("heading",{name:"My follow-ups"}).waitFor();
  await p2.getByRole("heading",{name:"Verify trading site and arrange first conversation"}).waitFor();
  const overflow=await p2.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  assert.equal(overflow,false);
  await p2.getByRole("button",{name:"Open company",exact:true}).click();await p2.getByRole("heading",{name:first,exact:true}).waitFor();await p2.getByRole("button",{name:"Training: Not established"}).click();await p2.getByText("No evidence recorded.",{exact:false}).waitFor();output("private company hub",{pass:true,canonicalCompany:true,unknownDistinct:true});await p2.getByRole("button",{name:"My day",exact:true}).click();await p2.getByRole("heading",{name:"My day",exact:true}).waitFor();await p2.getByRole("button",{name:"Upcoming",exact:true}).click();await p2.getByRole("heading",{name:"Verify trading site and arrange first conversation"}).waitFor();await p2.getByRole("button",{name:"Find a customer or record"}).click();await p2.getByLabel("Search your sales memory").fill(first);await p2.getByRole("button",{name:"Find records"}).click();await p2.getByRole("heading",{name:"Sales memory"}).waitFor();await p2.getByRole("heading",{name:first,exact:true}).waitFor();output("commercial brain browser",{pass:true,features:["day agenda","upcoming commitment","canonical customer memory"],noProviderCalls:true});
  await p2.reload();await p2.getByRole("heading",{name:"Where are you selling today?"}).waitFor();
  await p2.getByRole("button",{name:"My follow-ups"}).click();await p2.getByRole("heading",{name:"Verify trading site and arrange first conversation"}).waitFor();
  await p2.getByRole("button",{name:"Sign out"}).click();await p2.getByLabel("Private access key").waitFor();
  assert.equal(errors.length,0);
  const row=f.sql.prepare("SELECT payload FROM fusion_state WHERE id=1").get(),state=JSON.parse(row.payload);
  assert.equal(state.companies.length,1);assert.equal(state.tasks.length,1);
  output("synthetic browser journey",{pass:true,steps:["login","postcode search","five prospects","save","saved list","add to sales","follow-up","reload persistence","sign out"],viewport:"390x844",horizontalOverflow:overflow,jsErrors:errors.length,companies:state.companies.length,tasks:state.tasks.length,elapsedMs:Date.now()-start,limitations:["No verified telephone or trading site","Follow-up read only","No live AI"]});
 }catch(e){output("synthetic browser journey",{pass:false,reason:String(e.message).slice(0,400),jsErrors:errors});process.exitCode=1}
 finally{await context.close();await new Promise(r=>server.close(r));f.sql.close();rmSync(assetRoot,{recursive:true,force:true})}
}finally{await browser.close()}
