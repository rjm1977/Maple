// Real local SQLite HTTP server and Chromium, no live CRM or email.
const {chromium}=require("playwright");
const {spawn}=require("node:child_process");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const assert=require("node:assert/strict");
const dir=mkdtempSync(join(tmpdir(),"fsi-audit-"));
const base="http://localhost:18765";
const server=spawn(process.execPath,["foundation/demo-server.mjs"],{env:{...process.env,PORT:"18765",HOST:"127.0.0.1",FSI_DEMO_DIR:dir},stdio:"inherit"});
(async()=>{let browser;
 try{
  for(let i=0;i<50;i++){try{if((await fetch(base+"/")).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
  browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
  const c=await browser.newContext({viewport:{width:1280,height:800}}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(10000);p.on("pageerror",e=>errors.push(e.message));
  await c.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  await p.goto(base+"/");await p.locator("#work-filter").waitFor();
  assert.match(await p.locator('[aria-label="Intelligence recommendations"]').innerText(),/Celtic/);
  console.log("PASS real My Work against SQLite");
  await p.goto(base+"/intelligence-lab.html?pane=memory");await p.locator("#memory-query").fill("unhappy supplier");await p.locator("#memory-form button").click();await p.waitForFunction(()=>document.querySelector("#memory-results").textContent.includes("Celtic"));
  console.log("PASS real FTS memory through browser");
  await p.locator('[data-pane="stock"]').click();await p.locator('[name="label"]').fill("Audit lithium");await p.locator('[name="capacityKg"]').fill("2500");await p.locator('[name="liftMm"]').fill("4700");await p.locator('[name="power"]').selectOption("lithium");await p.locator('[name="application"]').selectOption("indoor");await p.locator('[name="attachments"]').fill("fork positioner");await p.locator('[name="widthMm"]').fill("1400");await p.locator("#stock-form button").click();await p.waitForFunction(()=>document.querySelector("#stock-results").textContent.includes("6/6 matched"));
  await p.locator("#stock-focus-save").click();await p.waitForFunction(()=>document.querySelector("#stock-focus-status").textContent.includes("Stock focus saved"));
  await p.goto(base+"/");await p.locator("#work-filter").waitFor();assert.match(await p.locator('[aria-label="Intelligence recommendations"]').innerText(),/Audit lithium/);assert.match(await p.locator(".priority").first().innerText(),/6\/6/);
  console.log("PASS stock focus persisted and enriches actual commitment");
  await p.goto(base+"/intelligence-lab.html?pane=capture");await p.locator("#capture-account").selectOption("demo-celtic");await p.locator("#capture-text").fill("Audit note. Training required.");await p.locator("#capture-clue").selectOption("Training requirement");
  await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await c.setOffline(true);await p.locator("#capture-save").click();await p.waitForFunction(()=>document.querySelector("#capture-status").textContent.includes("Saved on this device"));await p.reload();await p.waitForFunction(()=>document.querySelector("#queue").textContent.includes("Audit note"));
  await c.setOffline(false);await p.locator("#capture-sync").click();await p.waitForFunction(()=>document.querySelector("#capture-status").textContent.includes("1 note(s) synced"));
  const state=await (await c.request.get(base+"/api/state")).json();assert.equal(state.state.activities.filter(x=>x.notes==="Audit note. Training required.").length,1);
  console.log("PASS offline reload and real SQLite sync");
  const v=state.version,info=await (await c.request.get(base+"/api/foundation")).json();
  const request={version:v,workspaceId:info.workspaceId,stock:null};assert.equal((await c.request.post(base+"/api/stock-focus",{data:request})).status(),200);assert.equal((await c.request.post(base+"/api/stock-focus",{data:request})).status(),409);
  console.log("PASS stale stock write rejected");
  assert.deepEqual(errors,[]);console.log("PASS no browser page errors");
 }finally{await browser?.close();server.kill();rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
