// Maple Workshop: real Chromium, Groq and disk-backed embedded PostgreSQL. No hosted database or Vercel.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join,extname} from "node:path";
import {tmpdir} from "node:os";
import {mkdtempSync,rmSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createLab,makeBackup} from "./relational-store.mjs";
import {relationalHandler} from "./relational-handler.mjs";
import {pathToFileURL} from "node:url";
import {createAssistantHandler} from "../src/api/assistant.js";
if(process.env.GITHUB_ACTIONS!=="true"||process.env.VERCEL_ENV!=="preview"||!process.env.GROQ_API_KEY)throw Error("Maple Workshop credential required");
const workspace="lab-connected";
const invoke=async(h,method,body)=>{let out;await h({method,body},{statusCode:200,setHeader(){},end(raw){out={status:this.statusCode,body:JSON.parse(raw)}}});return out;};
import {createBusinessHandler} from "../src/api/business.js";
import {createAtlasCatalogueHandler} from "./atlas-catalogue-handler.mjs";
import {createAtlasIntelligenceHandler} from "./atlas-intelligence-handler.mjs";
import {createAtlasResearchHandler} from "./atlas-research-handler.mjs";
import {createFusionHandler} from "./atlas-fusion-handler.mjs";
const temp=mkdtempSync(join(tmpdir(),"fsi-browser-"));
let server,browser,db,recoveryDb;
try{
 execFileSync("npm",["install","--prefix",temp,"--no-package-lock","--no-audit","--no-fund","playwright-core@1.50.1","@sparticuz/chromium@133.0.0","@electric-sql/pglite@0.3.14"],{stdio:"inherit",timeout:120000});
 const require=createRequire(join(temp,"package.json")),playwright=require("playwright-core"),chromium=require("@sparticuz/chromium");
 const today=new Date().toISOString().slice(0,10);
 const initial={schemaVersion:6,companies:[{id:"a",name:"Fictional Engineering",recordType:"customer",type:"customer"}],contacts:[],sites:[{id:"s",companyId:"a",name:"Fictional depot"}],equipment:[],opportunities:[{id:"stockdeal",companyId:"a",siteId:"s",title:"Existing warehouse requirement",stage:"Prospecting",requirementSpec:{capacityKg:2500,liftMm:4500,power:"lithium",application:"indoor",attachments:"sideshift",maxWidthMm:1300}}],tasks:[],activities:[],settings:{}};
 let writes=0,aiCalls=0,aiResult=null,businessAI=null;
 const {PGlite}=await import(pathToFileURL(join(temp,"node_modules/@electric-sql/pglite/dist/index.js")).href);
 const disk=join(temp,"database");db=new PGlite(disk);let lab=createLab(db);await lab.initialize();await lab.importSnapshot(workspace,initial);
 let cloud=relationalHandler(lab,workspace);
 const load=()=>invoke(cloud,"GET");
 const assistant=createAssistantHandler(load),business=createBusinessHandler(load),atlasIntelligence=createAtlasIntelligenceHandler();
 const atlasData={format:"fsi-atlas-v1",sourceDate:today,count:1,malformedRows:0,records:[{companyNumber:"00001234",name:"Fictional Metal Fabricator",registeredOfficeDistrict:"SA11",sicCodes:["25110"],premisesVerified:false,buyingIntent:"Unknown"}]};const atlasCatalogue=createAtlasCatalogueHandler(async()=>atlasData);const atlasResearch=createAtlasResearchHandler(async()=>({format:"atlas-research-v1",companySnapshotDate:today,retrievedDate:today,records:[{companyNumber:"00001234",name:"Fictional Metal Fabricator",district:"SA11",placeId:"fictional-site-1",phone:"01632960444",website:"https://example.com",site:"Fictional Works, SA11 1AA",status:"listed",source:"Overture Maps Places",premisesVerified:false}]}),async()=>atlasData);
 const fusion=createFusionHandler(async()=>({format:"atlas-fusion-v1",source:"Overture Maps Places",retrievedDate:today,companySnapshotDate:today,bounds:[-4.06,51.55,-3.64,51.72],count:1,records:[{id:"fusion-fictional-1",name:"Fictional Independent Works",category:"metal_fabrication",sector:"manufacturing",longitude:-3.8,latitude:51.65,sourceConfidence:.9,operatingStatus:"open",premisesVerified:false,buyingIntent:"Unknown",legalIdentityVerified:false,requiresHumanReview:true,researchStatus:"no_exact_name",suggestedCompanyNumber:null,district:"SA11",phone:"01632960445",domain:"example.com",website:"",site:"Fictional Works, SA11 1AA"}]}));
 const response=(res,status,data)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(data));};
 server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;
 if(["/api/state","/api/assistant","/api/business","/api/atlas-catalogue","/api/atlas-intelligence","/api/atlas-research","/api/atlas-fusion"].includes(path)){
 let raw="";for await(const chunk of req)raw+=chunk;const body=raw?JSON.parse(raw):undefined;
 const h=path==="/api/state"?cloud:path==="/api/assistant"?assistant:path==="/api/atlas-catalogue"?atlasCatalogue:path==="/api/atlas-intelligence"?atlasIntelligence:path==="/api/atlas-research"?atlasResearch:path==="/api/atlas-fusion"?fusion:business;
 const result=await invoke(h,req.method,body);
 if(path==="/api/state"&&req.method==="PUT"&&result.status===200)writes++;
 if(path==="/api/assistant"&&req.method==="POST"){aiCalls++;aiResult=result;console.log("FSI REAL AI RESPONSE status="+result.status+" accepted="+(result.body.result?.diagnostics?.providerAccepted??"unknown")+" provider opportunities="+(result.body.result?.diagnostics?.providerOpportunities??"unknown")+" explicit dated tasks="+(result.body.result?.diagnostics?.explicitDatedTasks??"unknown"));}
 if(path==="/api/business"&&result.body.ai){businessAI=result.body;console.log("FSI REAL REPORT AI DIAGNOSTIC "+JSON.stringify(result.body.ai));}
 return response(res,result.status,result.body);
 }
 if(!/^\/[a-z0-9./-]*$/i.test(path)||path.includes(".."))return response(res,404,{error:"not found"});const file=path==="/"?"index.html":path.slice(1);const type={".html":"text/html",".js":"text/javascript",".css":"text/css"}[extname(file)]||"application/octet-stream";res.writeHead(200,{"Content-Type":type});res.end(await readFile(new URL("../src/"+file,import.meta.url)));}catch(e){if(!res.headersSent)response(res,500,{error:e.message});else res.end();}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 browser=await playwright.chromium.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage({viewport:{width:1360,height:900}}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const base="http://127.0.0.1:"+server.address().port;await page.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await page.goto(base);await page.locator("[data-capture-account]").first().waitFor();await page.locator("[data-capture-account]").first().click();
 await page.locator("#capture-account-choice").selectOption("a");await page.locator("[data-capture-account-start]").click();
 await page.locator("#interaction-siteId").selectOption("s");await page.locator("#interaction-notes").fill("Needs lithium contract hire. Call on "+today+". No stacker required.");await page.locator("[data-save-and-capture]").click();

 await page.locator("#cap-check-0").waitFor({timeout:25000});
 assert.equal(aiCalls,1);assert.equal(aiResult.status,200);assert.equal(aiResult.body.provider,"groq");assert.ok(aiResult.body.result.diagnostics.providerOpportunities>=1,"Actual provider did not return supported opportunity");
 const proposals=aiResult.body.result.proposals;
 const oi=proposals.findIndex(p=>p.kind==="opportunity"&&/lithium/i.test(p.title)),ti=proposals.findIndex(p=>p.kind==="task"&&p.dueDate===today);
 assert.ok(oi>=0&&ti>=0,"Missing real opportunity or grounded date");assert.ok(!proposals.some(p=>/stacker/i.test(p.title)),"Negative requirement incorrectly proposed");
 const beforeApprove=await load();assert.equal(beforeApprove.body.state.activities.length,1);assert.equal(beforeApprove.body.state.opportunities.length,1);assert.equal(beforeApprove.body.state.tasks.length,0);assert.equal(writes,1);
 await page.locator("#cap-check-"+oi).check();await page.locator("#cap-check-"+ti).check();
 const key=proposals[oi].key;await page.locator("#cap-link-"+ti).selectOption("new:"+key);await page.locator("[data-capture-approve]").click();await page.locator("#cap-check-0").waitFor({state:"detached"});
 const persisted=await load(),state=persisted.body.state;assert.equal(writes,2);assert.equal(state.activities.length,1);
 const deal=state.opportunities.find(x=>x.aiCaptureKind==="opportunity"),task=state.tasks.find(x=>x.opportunityId===deal?.id);assert.ok(deal&&task);assert.equal(task.dueDate,today);assert.equal(task.sourceActivityId,state.activities[0].id);assert.equal(task.siteId,"s");assert.equal(state.activities[0].aiApprovedIds.length,2);
 const stale=await invoke(cloud,"PUT",{state:beforeApprove.body.state,version:beforeApprove.body.version});assert.equal(stale.status,409,"Real SQL stale-write protection");
 console.log("FSI REAL CONNECTED CAPTURE PASSED: browser saved note, Groq returned grounded opportunity, explicit dated reminder reconciled, browser approved linked records, independent SQL read and stale write rejected.");
 await page.reload();await page.locator('[data-task-outcome="'+task.id+'"]').waitFor();
 await page.locator("#search").fill("lithium contract hire");await page.locator("#global-search-results [data-memory-record]").first().click();await page.locator("[data-memory-back]").waitFor();await page.locator("[data-memory-back]").click();await page.locator("#memory-results").getByText("matching records",{exact:false}).waitFor();await page.locator("#modal [data-close]").last().click();
 await page.locator("[data-stock-open]").first().click();for(const [k,v] of Object.entries({label:"Fictional stock",capacityKg:"2500",liftMm:"4500",widthMm:"1250",attachments:"sideshift"}))await page.locator("#stock-"+k).fill(v);await page.locator("#stock-power").selectOption("lithium");await page.locator("#stock-application").selectOption("indoor");await page.locator("[data-stock-screen]").click();await page.locator("#stock-results").getByText("6/6 matched",{exact:false}).waitFor();await page.locator("[data-stock-save]").click();await page.locator("#stock-label").waitFor({state:"detached"});assert.equal((await load()).body.state.settings.stockFocus.label,"Fictional stock");assert.equal(writes,3);
 await page.reload();await page.locator("[data-daily-filter=signals]").click();await page.getByText("Review stock fit: Fictional stock",{exact:true}).first().waitFor();
 await page.locator("[data-stock-open]").first().click();await page.locator("[data-stock-clear]").click();await page.locator("#stock-label").waitFor({state:"detached"});assert.equal((await load()).body.state.settings.stockFocus,undefined);assert.equal(writes,4);
 await page.locator("[data-business-open]").click();await page.locator("#business-question").fill("What is my open pipeline worth?");await page.locator("#business-submit").click();await page.locator("#business-results").getByRole("heading",{name:"Open pipeline"}).waitFor();await page.locator("#business-results [data-business-evidence]").first().click();await page.locator("[data-business-back]").click();await page.locator("#business-results").getByRole("heading",{name:"Open pipeline"}).waitFor();await page.locator("#business-question").fill("Show open pipeline for Fictional Engineering");await page.locator("#business-submit").click();await page.locator("#business-results").getByText("Account: Fictional Engineering",{exact:true}).waitFor();await page.locator("#business-question").fill("Show open pipeline in Nonexistent Town");await page.locator("#business-submit").click();await page.locator("#business-results").getByText("No exact recorded depot",{exact:false}).waitFor();await page.locator("#business-question").fill("Anything promising?");await page.locator("#business-submit").click();await page.locator("#business-submit").waitFor({state:"visible"});await page.waitForFunction(()=>!document.querySelector("#business-submit")?.disabled,{},{timeout:25000});assert.equal(businessAI?.mode,"ai-suggestion","Live classifier did not suggest a report: "+JSON.stringify(businessAI?.ai||{}));assert.equal(businessAI.ai.status,"ok");assert.equal(businessAI.ai.httpStatus,200);assert.equal(businessAI.ai.model,"openai/gpt-oss-20b");await page.locator("#business-results [data-business-example]").click();await page.locator("#business-results h2").waitFor();console.log("FSI REAL GROQ REPORT SUGGESTION PASSED: live classifier, explicit confirmation and real SQL answer.");await page.locator("#modal [data-close]").last().click();assert.equal(writes,4);console.log("FSI REAL SQL BUSINESS REPORT PASSED: question, calculated answer, source evidence, account scope, invalid town, no writes.");
 await page.setViewportSize({width:390,height:844});await page.locator("[data-capture-account]").first().waitFor();assert.equal(await page.locator("body").evaluate(el=>el.scrollWidth>innerWidth+3),false,"Mobile page overflows horizontally");
 await page.setViewportSize({width:1360,height:900});await page.locator('#sidebar [data-view="atlas"]').click();await page.locator("#atlas-one-query").waitFor();await page.locator("[data-fusion-site]").first().waitFor();assert.equal(await page.locator("#atlas-one-query").inputValue(),"");assert.match(await page.locator("#atlas-fusion").innerText(),/Suggested businesses/);if(!(await page.locator("#atlas-register-results").evaluate(e=>e.open)))await page.locator("#atlas-register-results > summary").click();assert.equal(await page.locator("#atlas-register-results").evaluate(e=>e.open),true);await page.locator("[data-atlas-advice]").filter({hasText:"AI-assisted focus:"}).waitFor({timeout:25000});await page.locator("[data-atlas-research]").filter({hasText:"Listed phone: 01632960444"}).waitFor();assert.equal(await page.locator("article.atlas-card a[href^=tel]").count(),0);await page.locator("[data-atlas-check]").first().click();assert.equal(await page.locator("#atlas-check-phone").inputValue(),"01632960444");assert.equal(await page.locator("#atlas-check-status").inputValue(),"listed");await page.locator("#modal [data-close]").first().click();assert.equal(writes,4);assert.equal((await load()).body.state.companies.length,1);console.log("MAPLE ATLAS LIVE GROQ PASSED: automatic sector advice through actual Chromium, shared catalogue and zero CRM writes.");
 await page.locator("[data-fusion-site]").filter({hasText:"Fictional Independent Works"}).waitFor();assert.equal(await page.locator("[data-fusion-site] a[href^=tel]").count(),0);await page.locator("[data-fusion-save]").click();await page.locator("#atlas-fusion").getByText("No new mapped suggestions.",{exact:false}).waitFor();assert.equal(writes,5);const siteSaved=(await load()).body.state;assert.equal(siteSaved.settings.atlasSiteSaved["fusion-fictional-1"].name,"Fictional Independent Works");assert.equal(siteSaved.companies.length,1);assert.equal(siteSaved.tasks.length,state.tasks.length);await page.reload();await page.locator('#sidebar [data-view="atlas"]').click();await page.locator("#atlas-fusion").getByText("No new mapped suggestions.",{exact:false}).waitFor();await page.getByText("Saved research sites · 1",{exact:true}).click();await page.locator("[data-fusion-reopen]").click();await page.locator("[data-fusion-site]").filter({hasText:"Saved for research"}).waitFor();assert.equal(writes,5);console.log("ATLAS FUSION BOOKMARK PASSED: one click, PostgreSQL settings, reopened workspace, no company or task duplication.");
 assert.deepEqual(errors,[]);
 const final=await lab.read(workspace);assert.equal(final.version,6);const backup=await lab.exportBackup(workspace);
 await browser.close();browser=null;await new Promise(resolve=>server.close(resolve));server=null;
 await db.close();db=null;db=new PGlite(disk);lab=createLab(db);const reopened=await lab.read(workspace);assert.deepEqual(reopened,final);
 const account=await lab.account(workspace,"a");assert.equal(account.activities.length,1);assert.ok(account.tasks.some(t=>t.id===task.id&&t.opportunityId===deal.id));
 recoveryDb=new PGlite();const recovery=createLab(recoveryDb);await recovery.initialize();await recovery.restore("lab-restored",backup);assert.deepEqual((await recovery.read("lab-restored")).state,final.state);assert.equal(makeBackup(final.state).digest,backup.digest);
 console.log("MAPLE CONNECTED DATABASE PASSED: reopened disk database, approved records retained, independent backup restore, version 6.");
 console.log("MAPLE CONNECTED BROWSER PASSED: actual Chromium, Groq, PostgreSQL, memory, stock, business reports, mobile; zero browser errors.");
}finally{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));if(recoveryDb)await recoveryDb.close();if(db)await db.close();rmSync(temp,{recursive:true,force:true});}
