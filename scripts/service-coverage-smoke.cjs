// Company 360 synthetic-data browser regression. No live data or writes.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../src");
const start = "http://fsi.test/?company=fictional";
let crm = {
 schemaVersion:6,
 companies:[
  {id:"fictional",name:"Cwm Valley Logistics [Example]",recordType:"customer",serviceCoverage:{care:{status:"supplied",note:"We service four trucks. LOLER not confirmed."},parts:{status:"external",note:"Pallet truck parts bought through another supplier."}}},
  {id:"second",name:"Second customer [Example]",recordType:"customer"}
 ],
 equipment:[{id:"unit",companyId:"fictional",model:"Reported forklift",supplierRelationship:"external",serviceDueDate:"2026-12-10"}],
 opportunities:[
  {id:"q",companyId:"fictional",stage:"Quoted",kind:"Casual hire",title:"Extra truck for peak season"},
  {id:"w",companyId:"fictional",stage:"Won",kind:"Used truck sale",title:"Used electric counterbalance",closedAt:"2025-01-15"},
  {id:"finance",companyId:"fictional",stage:"Prospecting",kind:"Contract hire",title:"Compare contract hire options"},
  {id:"lost",companyId:"fictional",stage:"Lost",kind:"Training",title:"Previous training quote"},
  {id:"elsewhere",companyId:"second",stage:"Quoted",commercialCategory:"Warehouse",title:"Someone else's quote"}
 ],
 contacts:[],sites:[],tasks:[],activities:[],settings:{}
};
(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 try {
  const page=await browser.newPage({viewport:{width:1366,height:950}});
  page.setDefaultTimeout(5000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  let writes=0, fail=false;
  await page.route("**/*", async route=>{
   const url=new URL(route.request().url());
   if(url.hostname!=="fsi.test") return route.abort();
   if(url.pathname==="/api/state"){
    if(route.request().method()==="PUT"){
     if(fail)return route.fulfill({status:503,json:{error:"Offline"}});
     crm=route.request().postDataJSON().state;
     writes++;
    }
    return route.fulfill({json:{state:crm,version:"v"+writes,exists:true}});
   }
   const f=path.join(root,url.pathname==="/"?"/index.html":url.pathname);
   if(!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,body:""});
   return route.fulfill({path:f,contentType:{".html":"text/html",".css":"text/css",".js":"text/javascript"}[path.extname(f)]||"text/plain"});
  });
  await page.goto(start);
  const panel=page.getByRole("region",{name:"What do we supply?"});
  await panel.waitFor();
  const arm=id=>panel.locator('[data-coverage-arm="'+id+'"]');
  assert.equal(await panel.getByRole("button").count(),7);
  for(const [id,label] of Object.entries({sales:"Won: check current",hire:"Quoted",care:"We supply",parts:"Other supplier",projects:"In discussion",training:"Not checked",specialist:"Not checked"}))assert.equal(await arm(id).locator("strong").innerText(),label);
  assert.match(await panel.innerText(),/1 of 7 confirmed supplied/);
  assert.equal(writes,0);
  if(process.env.COVERAGE_SCREENSHOT)await panel.screenshot({path:process.env.COVERAGE_SCREENSHOT});
  await arm("hire").click();
  await page.getByRole("heading",{name:"Hire",exact:true}).waitFor();
  assert.match(await page.locator(".modalbody").innerText(),/Extra truck for peak season/);
  await page.locator("#modal").getByRole("button",{name:"Close",exact:true}).click();
  await arm("training").click();
  await page.getByLabel("Confirm where we stand").selectOption("gap");
  await page.getByRole("button",{name:"Save coverage"}).click();
  assert.match(await page.locator("#coverage-message").innerText(),/Add a short note/);
  assert.equal(writes,0);
  await page.getByLabel("Evidence / exact service (required to confirm)").fill("Customer confirmed a refresher is needed for two operators.");
  fail=true;
  await page.getByRole("button",{name:"Save coverage"}).click();
  await page.getByText("Not saved. Your note is still here.",{exact:true}).waitFor();
  assert.equal(writes,0);
  assert.match(await page.locator("#coverage-note").inputValue(),/two operators/);
  fail=false;
  await page.getByRole("button",{name:"Save coverage"}).click();
  await page.locator("#coverage-note").waitFor({state:"detached"});
  assert.equal(writes,1);
  assert.equal(crm.tasks.length,0);
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await panel.waitFor();
  assert.equal(await arm("training").locator("strong").innerText(),"Confirmed gap");
  assert.equal(await arm("parts").locator("strong").innerText(),"Other supplier");
  const rect=await panel.boundingBox();
  assert.ok(rect.x>=0 && rect.x+rect.width<=391);
  assert.deepEqual(errors,[]);
  console.log("PASS 7 evidence-backed arms, deal drill-down, required note, failed-save retry and mobile reload");
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
