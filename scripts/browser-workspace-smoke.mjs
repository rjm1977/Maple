// Actual Chromium interactions against the exact source assets, isolated in-memory HTTP state.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join,extname} from "node:path";
import {tmpdir} from "node:os";
import {mkdtempSync,rmSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {validateStateIntegrity} from "../src/api/state.js";
import {createBusinessHandler} from "../src/api/business.js";
const temp=mkdtempSync(join(tmpdir(),"fsi-browser-"));
let server,browser;
try{
 execFileSync("npm",["install","--prefix",temp,"--no-package-lock","--no-audit","--no-fund","playwright-core@1.50.1","@sparticuz/chromium@133.0.0"],{stdio:"inherit",timeout:120000});
 const require=createRequire(join(temp,"package.json")),playwright=require("playwright-core"),chromium=require("@sparticuz/chromium");
 const today=new Date().toISOString().slice(0,10);
 let state={schemaVersion:6,companies:[{id:"a",name:"Fictional Engineering",recordType:"customer",type:"customer"}],contacts:[],sites:[{id:"s",companyId:"a",name:"Fictional depot"}],equipment:[],opportunities:[{id:"stockdeal",companyId:"a",siteId:"s",title:"Existing warehouse requirement",stage:"Prospecting",requirementSpec:{capacityKg:2500,liftMm:4500,power:"lithium",application:"indoor",attachments:"sideshift",maxWidthMm:1300}}],tasks:[],activities:[],settings:{}},version='"v1"',writes=0,aiCalls=0;
 const response=(res,status,data)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(data));};
 server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;if(path==="/api/state"){if(req.method==="GET")return response(res,200,{state,version,exists:true});let raw="";for await(const chunk of req)raw+=chunk;const b=JSON.parse(raw);if(b.version!==version)return response(res,409,{error:"stale"});validateStateIntegrity(b.state);state=b.state;version='"v'+(++writes+1)+'"';return response(res,200,{state,version,exists:true});}
 if(path==="/api/business"){let raw="";for await(const chunk of req)raw+=chunk;const h=createBusinessHandler(async()=>({status:200,body:{state,version,exists:true}}),async()=>{throw Error("Unexpected AI request");});return h({method:"POST",body:JSON.parse(raw)},{statusCode:200,setHeader(){},end(data){response(res,this.statusCode,JSON.parse(data));}});}
 if(path==="/api/assistant"){let raw="";for await(const chunk of req)raw+=chunk;const b=JSON.parse(raw);aiCalls++;const n=state.activities.find(x=>x.id===b.activityId&&x.companyId===b.companyId);assert.ok(n);return response(res,200,{activityId:n.id,sourceVersion:version,result:{summary:"Fictional test proposals",questions:[],proposals:[{kind:"opportunity",title:"Lithium contract hire",evidence:"Needs lithium contract hire",dueDate:""},{kind:"task",title:"Call customer",evidence:"Call on "+today,dueDate:today}]}});}
 if(!/^\/[a-z0-9./-]*$/i.test(path)||path.includes(".."))return response(res,404,{error:"not found"});const file=path==="/"?"index.html":path.slice(1);const type={".html":"text/html",".js":"text/javascript",".css":"text/css"}[extname(file)]||"application/octet-stream";res.writeHead(200,{"Content-Type":type});res.end(await readFile(new URL("../src/"+file,import.meta.url)));}catch(e){if(!res.headersSent)response(res,500,{error:e.message});else res.end();}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 browser=await playwright.chromium.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage({viewport:{width:1360,height:900}}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const base="http://127.0.0.1:"+server.address().port;await page.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await page.goto(base);await page.locator("[data-capture-account]").first().waitFor();await page.locator("[data-capture-account]").first().click();
 await page.locator("#capture-account-choice").selectOption("a");await page.locator("[data-capture-account-start]").click();
 await page.locator("#interaction-siteId").selectOption("s");await page.locator("#interaction-notes").fill("Needs lithium contract hire. Call on "+today+".");await page.locator("[data-save-and-capture]").click();
 await page.locator("#cap-check-0").waitFor({timeout:15000});await page.locator("#cap-check-0").check();await page.locator("#cap-check-1").check();
 const link=await page.locator("#cap-link-1 option").evaluateAll(xs=>xs.find(x=>x.value.startsWith("new:")).value);await page.locator("#cap-link-1").selectOption(link);await page.locator("[data-capture-approve]").click();await page.locator("#cap-check-0").waitFor({state:"detached"});
 assert.equal(aiCalls,1);assert.equal(writes,2);assert.equal(state.activities.length,1);const deal=state.opportunities.find(x=>x.title==="Lithium contract hire"),task=state.tasks.find(x=>x.opportunityId===deal.id);assert.ok(task);
 await page.reload();await page.locator('[data-task-outcome="'+task.id+'"]').waitFor();
 await page.locator("#search").fill("lithium contract hire");await page.locator("#global-search-results [data-memory-record]").first().click();await page.locator("[data-memory-back]").waitFor();await page.locator("[data-memory-back]").click();await page.locator("#memory-results").getByText("matching records",{exact:false}).waitFor();await page.locator("#modal [data-close]").last().click();
 await page.locator("[data-stock-open]").first().click();for(const [k,v] of Object.entries({label:"Fictional stock",capacityKg:"2500",liftMm:"4500",widthMm:"1250",attachments:"sideshift"}))await page.locator("#stock-"+k).fill(v);await page.locator("#stock-power").selectOption("lithium");await page.locator("#stock-application").selectOption("indoor");await page.locator("[data-stock-screen]").click();await page.locator("#stock-results").getByText("6/6 matched",{exact:false}).waitFor();await page.locator("[data-stock-save]").click();await page.locator("#stock-label").waitFor({state:"detached"});assert.equal(state.settings.stockFocus.label,"Fictional stock");assert.equal(writes,3);
 await page.reload();await page.locator("[data-daily-filter=signals]").click();await page.getByText("Review stock fit: Fictional stock",{exact:true}).first().waitFor();
 await page.locator("[data-stock-open]").first().click();await page.locator("[data-stock-clear]").click();await page.locator("#stock-label").waitFor({state:"detached"});assert.equal(state.settings.stockFocus,undefined);assert.equal(writes,4);
 await page.locator("[data-business-open]").click();await page.locator("#business-question").fill("What is my open pipeline worth?");await page.locator("#business-submit").click();await page.locator("#business-results").getByRole("heading",{name:"Open pipeline"}).waitFor();await page.locator("#business-results [data-business-evidence]").first().click();await page.locator("[data-business-back]").click();await page.locator("#business-results").getByRole("heading",{name:"Open pipeline"}).waitFor();await page.locator("#business-question").fill("Show open pipeline for Fictional Engineering");await page.locator("#business-submit").click();await page.locator("#business-results").getByText("Account: Fictional Engineering",{exact:true}).waitFor();await page.locator("#business-question").fill("Show open pipeline in Nonexistent Town");await page.locator("#business-submit").click();await page.locator("#business-results").getByText("No exact recorded depot",{exact:false}).waitFor();await page.locator("#modal [data-close]").last().click();assert.equal(writes,4);console.log("FSI ASK YOUR BUSINESS CHROMIUM PASSED: question, calculated answer, original evidence, return, no writes.");
 await page.setViewportSize({width:390,height:844});await page.locator("[data-capture-account]").first().waitFor();assert.equal(await page.locator("body").evaluate(el=>el.scrollWidth>innerWidth+3),false,"Mobile page overflows horizontally");
 assert.deepEqual(errors,[]);console.log("FSI CHROMIUM WORKFLOW PASSED: My Work, conversation, simulated AI review, linked save, reload, global memory navigation, stock screening, saved focus, clear focus, mobile viewport.");
}finally{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));rmSync(temp,{recursive:true,force:true});}
