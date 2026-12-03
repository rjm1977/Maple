// npm install --no-save --package-lock=false @electric-sql/pglite@0.3.14 playwright@1.51.1
// npx playwright install chromium --only-shell
import {PGlite} from "@electric-sql/pglite";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {create360ProofHandler} from "../src/api/radar-ai360.js";
import {postgresStorage} from "../src/api/radar-postgres.js";
import {ids,todayKey} from "../src/sales-proof-state.js";
const db=new PGlite(), calls=[];
const provider=async (kind,data)=>{
 calls.push({kind,...data});
 if(JSON.stringify(data).includes("force test error"))throw Error("AI unavailable");
 return {changed:"Morgan asked about examinations.",blocker:"No certificates available",action:"Ask Morgan for the inspection reports",why:"The latest call identifies the missing documents.",dueDate:todayKey(),emailDraft:kind==="review"?"Hi Morgan, could you share the inspection reports?":"",sourceIds:[data.records[0].id,"foreign-site-record"]};
};
const api=create360ProofHandler(postgresStorage(db),()=>"preview",provider,"postgres");
const server=createServer(async(req,res)=>{
 try{
 const p=new URL(req.url,"http://test").pathname;
 if(p==="/api/radar-ai360"){
  if(req.method==="POST"){let s="";for await(const chunk of req)s+=chunk;req.body=s;}
  return await api(req,res);
 }
 if(!/^\/[a-z0-9.-]+\.(html|js|css)$/.test(p)){res.writeHead(404);return res.end();}
 const body=await readFile(new URL("../dist"+p,import.meta.url));
 res.setHeader("Content-Type",p.endsWith(".js")?"text/javascript":p.endsWith(".css")?"text/css":"text/html");res.end(body);
 }catch{res.writeHead(500);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({args:["--no-sandbox"]});
const a=await browser.newContext(), b=await browser.newContext({viewport:{width:390,height:844}});
const first=await a.newPage(),second=await b.newPage();
const status=async()=>await (await fetch(base+"/api/radar-ai360")).json();
const post=async body=>fetch(base+"/api/radar-ai360",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
try{
 const before=await status(); assert.equal(before.version,null); assert.equal(before.storage,"postgres");
 const p=base+"/sales-proof.html";
 await first.goto(p);await second.goto(p+"#company/prospect-calls/"+ids.neath);
 await first.getByRole("link",{name:/Prospects to call/}).click();
 await first.getByRole("link",{name:/Ask Morgan/}).click();
 await first.getByRole("button",{name:"Prepare with AI"}).click();
 await first.getByText("AI SUGGESTION", {exact:false}).waitFor();
 assert.ok(calls[0].records.length>0);assert.ok(!JSON.stringify(calls[0]).includes("Beth"));
 await first.getByRole("link",{name:"Log conversation"}).click();
 await first.getByLabel("Your rough note").fill("force test error");
 await first.getByRole("button",{name:"Suggest update with AI"}).click();
 await first.getByText("AI couldn’t produce a grounded suggestion.", {exact:false}).waitFor();
 await first.getByLabel("Your rough note").fill("Morgan confirmed the certificates are missing. Ask for inspection reports on "+todayKey()+".");
 await first.getByRole("button",{name:"Suggest update with AI"}).click();
 await first.getByText("Optional email draft",{exact:false}).waitFor();
 assert.equal(await first.getByLabel("Next action").inputValue(),"Ask Morgan for the inspection reports");
 assert.equal((await status()).version,null,"a draft cannot write");
 await first.getByRole("button",{name:"Approve & save once"}).click();
 await first.getByText("Saved one conversation and one next action.",{exact:false}).waitFor();
 const saved=await status();assert.equal(saved.version,"1");
 const latest=saved.state.activities.find(x=>x.type==="sales-conversation");
 assert.equal(latest.siteId,ids.neath);
 assert.deepEqual(saved.state.tasks.filter(t=>t.siteId===ids.swansea),before.state.tasks.filter(t=>t.siteId===ids.swansea));
 assert.deepEqual(saved.state.quoteVersions,before.state.quoteVersions);
 const replay=await post({kind:"conversation",version:null,draft:{id:latest.id,siteId:ids.neath}});
 assert.equal(replay.status,200);assert.equal((await status()).state.activities.filter(x=>x.type==="sales-conversation").length,1);
 await second.getByRole("link",{name:"Log conversation"}).click();
 await second.getByLabel("Your rough note").fill("Do not lose this draft");
 await second.getByLabel("Next action").fill("Manual follow-up");
 await second.getByLabel("Follow-up due").fill(todayKey());
 await second.getByRole("button",{name:"Approve & save once"}).click();
 await second.getByText("Another session updated the example.",{exact:false}).waitFor();
 assert.equal(await second.getByLabel("Your rough note").inputValue(),"Do not lose this draft");
 await second.getByRole("button",{name:"Refresh test records"}).click();
 await second.getByRole("link",{name:"Back to Company 360"}).click();
 await second.getByRole("heading",{name:"Ask Morgan for the inspection reports"}).waitFor();
 await second.getByRole("link",{name:"Radar",exact:true}).click();
 await second.getByRole("link",{name:/Prospects to call/}).click();
 await second.getByRole("link",{name:/Ask Morgan for the inspection reports/}).waitFor();
 assert.equal(await second.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 assert.equal((await status()).version,"1");
 // Verify optimistic writes at the storage layer: one version, one winner.
 const concurrent=await Promise.all([1,2].map(i=>post({kind:"conversation",version:"1",draft:{id:"concurrent-"+i,siteId:ids.neath,note:"Another call",action:"Make next call",date:todayKey()}})));
 assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);
 let production;await create360ProofHandler(null,()=>"production")({method:"GET"},{setHeader(){},set statusCode(v){production=v;},end(){}});
 assert.equal(production,404);
 console.log("PASS: two Chromium sessions, Postgres engine, approved save, real queue update, AI provider seam/failure, no cross-site leak, immutable quote, stale draft and replay protection.");
}finally{await browser.close();await db.close();server.close();}
