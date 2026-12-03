const {chromium}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const root=path.resolve(__dirname,"../dist");
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css"};
(async()=>{let b,srv;try{
 const core=await import("../src/api/state.js"),api=await import("../src/api/radar-ai360.js"),fixtures=await import("../src/sales-proof-state.js");
 let data=null,number=0,env="preview",fail=false;const paths=[];
 const etag=()=>'"test-'+number+'"';
 const store={
  async head(key){paths.push(key);if(!data)throw Object.assign(Error("Not found"),{status:404});return {etag:etag()};},
  async get(key){paths.push(key);return {statusCode:200,stream:new Response(data).body,blob:{etag:etag()}};},
  async put(key,body,opts){
   paths.push(key);assert.equal(opts.access,"private");assert.equal(opts.ifMatch,data?etag():undefined);
   if(fail)throw Error("Simulated private storage failure");
   data=body;number++;return {etag:etag()};
  }
 };
 const handle=api.create360ProofHandler(core.createHandler(store,api.proofPath),()=>env);
 srv=http.createServer(async(req,res)=>{
  if(req.url==="/api/radar-ai360"){
   let raw="";for await(const c of req)raw+=c;req.body=raw;return handle(req,res);
  }
  const f=path.join(root,path.basename(new URL(req.url,"http://localhost").pathname));
  try{res.setHeader("Content-Type",mime[path.extname(f)]||"text/plain");res.end(fs.readFileSync(f));}catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>srv.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+srv.address().port,app=base+"/sales-proof.html";
 b=await chromium.launch({headless:true,args:["--no-sandbox"]});
 const pc=await b.newContext({viewport:{width:1360,height:900}}),mobile=await b.newContext({viewport:{width:390,height:844}});
 const p=await pc.newPage(),m=await mobile.newPage();p.setDefaultTimeout(8000);m.setDefaultTimeout(8000);
 const errors=[],offsite=[];
 const leaflet=path.dirname(require.resolve("leaflet/dist/leaflet.js"));
 const pixel=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=","base64");
 for(const ctx of [pc,mobile])await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin===base)return r.continue();if(u.hostname==="unpkg.com"&&/\/leaflet\.(js|css)$/.test(u.pathname))return r.fulfill({path:path.join(leaflet,path.basename(u.pathname)),contentType:u.pathname.endsWith(".css")?"text/css":"text/javascript",headers:{"access-control-allow-origin":"*"}});if(u.hostname==="tile.openstreetmap.org")return r.fulfill({body:pixel,contentType:"image/png"});offsite.push(r.request().url());return r.abort();});
 for(const page of [p,m])page.on("pageerror",e=>errors.push(e.message));
 await p.goto(app);await p.getByText("Shared private cloud storage · fictional records only").waitFor();assert.equal(data,null);
 await m.goto(app);await m.getByText("Shared private cloud storage · fictional records only").waitFor();
 await p.getByRole("link",{name:"Prepare quote chase"}).click();
 assert.match(await p.locator(".call-brief").innerText(),/Beth Example[\s\S]*01632 960042[\s\S]*Beth confirmed/);
 await p.getByRole("link",{name:"Record outcome"}).click();
 await p.getByLabel("Call result").selectOption("no-answer");
 await p.getByLabel("What did Beth say?").fill("No answer; try tomorrow.");
 await p.getByLabel("Next agreed action").fill("Call Beth tomorrow");
 fail=true;await p.getByRole("button",{name:"Save & back to Quotes to chase"}).click();await p.getByText(/save wasn’t confirmed/i).waitFor();
 assert.equal(await p.getByLabel("What did Beth say?").inputValue(),"No answer; try tomorrow.");assert.equal(data,null);
 fail=false;await p.getByRole("button",{name:"Save & back to Quotes to chase"}).click();
 await p.getByText(/Next chase:.*The quote is still live/).waitFor();assert.match(await p.locator("#quote-rows").innerText(),/Nothing matches/);
 assert.equal(JSON.parse(data).activities.find(x=>x.type==="call"&&x.quoteId).outcome,"no-answer");
 await m.getByRole("link",{name:/^＋ New enquiry$/}).click();await m.getByLabel("What are they asking for?").fill("Short-term forklift cover");
 await m.getByLabel("Depot").selectOption("proof-neath");await m.getByLabel("What did the customer say?").fill("One week of forklift cover at Neath, fictional test.");
 await m.getByRole("button",{name:"Save enquiry",exact:true}).click();await m.getByText(/Another session updated/).waitFor();
 await m.reload();assert.equal(await m.getByLabel("What did the customer say?").inputValue(),"One week of forklift cover at Neath, fictional test.");
 await m.getByRole("button",{name:"Save enquiry",exact:true}).click();await m.getByRole("heading",{name:"Short-term forklift cover",level:1}).waitFor();
 let stored=JSON.parse(data);assert.equal(stored.companies.length,1);assert.equal(stored.opportunities.filter(o=>o.title==="Short-term forklift cover").length,1);
 assert.equal(stored.tasks.filter(t=>t.siteId==="proof-neath"&&t.title.startsWith("Review enquiry")).length,1);
 await p.goto(app+"#list/new-enquiries");await p.reload();await p.getByText("Short-term forklift cover",{exact:true}).waitFor();
 await m.getByRole("link",{name:"Open Company 360",exact:true}).click();
 await m.getByRole("link",{name:"Sites & directions",exact:true}).click();await m.getByRole("heading",{name:"Sites & directions",level:1}).waitFor();
 await m.locator(".coverage-map-live .leaflet-marker-icon").first().waitFor();assert.equal(await m.locator(".coverage-map-live .leaflet-marker-icon").count(),2);
 await m.locator('.coverage-map-live [title="Swansea warehouse"]').click();await m.getByRole("link",{name:"Open V2 quote"}).waitFor();
 assert.equal(await m.getByRole("navigation",{name:"Choose a site"}).getByRole("link",{name:"Swansea warehouse"}).getAttribute("aria-current"),"true");
 assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),390);
 if(process.env.FSI_NEXT_SHOT){await p.goto(app+"#quote/live-quotes/proof-swansea");await p.locator(".call-brief").waitFor();await p.screenshot({path:process.env.FSI_NEXT_SHOT,fullPage:true});}
 // Direct endpoint assertions: stale requests do not write, retried response is idempotent, production is disabled.
 const initial=await (await pc.request.get(base+"/api/radar-ai360")).json();
 const activity=initial.state.activities.find(a=>a.type==="enquiry");
 const retry=await pc.request.post(base+"/api/radar-ai360",{data:{kind:"enquiry",version:null,draft:{id:activity.id,siteId:activity.siteId}}});
 assert.equal(retry.status(),200);
 assert.equal(number,2);
 env="production";
 assert.equal((await pc.request.get(base+"/api/radar-ai360")).status(),404);
 assert.deepEqual([...new Set(paths)],[api.proofPath]);assert.deepEqual(errors,[]);assert.deepEqual(offsite,[]);
 console.log("PASS quote brief, real versioned handler with test storage, failed-save draft, cross-session enquiry, retry safety, depot map, mobile route and production lockout");
 }catch(e){console.error(e);process.exitCode=1;}finally{await b?.close();srv?.close();}})();
