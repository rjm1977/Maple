// Private, isolated interactive trial. No deployed API, no production CRM.
import {createServer} from "node:http";
import {readFile,stat,mkdir} from "node:fs/promises";
import {join,extname,resolve} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {createLab} from "./relational-store.mjs";
import {relationalHandler} from "./relational-handler.mjs";
import {EMPTY} from "../src/api/state-contract.js";
import {createAtlasCatalogueHandler} from "./atlas-catalogue-handler.mjs";
import {createFusionHandler} from "./atlas-fusion-handler.mjs";
import {createAtlasIntelligenceHandler} from "./atlas-intelligence-handler.mjs";
const root=fileURLToPath(new URL("../src/",import.meta.url)),workspace="lab-atlas-private-trial";
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".json":"application/json"};
async function loadJSON(file,max){if((await stat(file)).size>max)throw Error("Catalogue exceeds size limit");return JSON.parse(await readFile(file,"utf8"));}
export async function createDemo({driver,catalogue,fusion,aiKey=()=>undefined}){
 const lab=createLab(driver);await lab.initialize();
 try{await lab.read(workspace);}catch(e){if(e.message!=="Workspace missing")throw e;await lab.importSnapshot(workspace,structuredClone(EMPTY));}
 const routes=new Map([["/api/state",relationalHandler(lab,workspace)],["/api/atlas-catalogue",createAtlasCatalogueHandler(catalogue)],["/api/atlas-fusion",createFusionHandler(fusion)],["/api/atlas-intelligence",createAtlasIntelligenceHandler({configured:aiKey})]]);
 const server=createServer(async(req,res)=>{
  res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","no-referrer");
  const reply=(status,body)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(body));};
  try{
   const requestUrl=new URL(req.url,"http://localhost"),path=requestUrl.pathname;
   if(req.method==="GET"&&path==="/"&&!requestUrl.search){res.writeHead(302,{Location:"/?start=atlas"});return res.end();}
   if(routes.has(path)){
    if(!["GET","HEAD"].includes(req.method)&&req.headers["sec-fetch-site"]==="cross-site")return reply(403,{error:"Invalid origin"});
    if(!["GET","HEAD"].includes(req.method)&&req.headers.origin){
     const origin=new URL(req.headers.origin);
     // GitHub's private HTTPS port proxy may supply the external host in X-Forwarded-Host.
     const host=req.headers["x-forwarded-host"]||req.headers.host;
     if(origin.host!==host)return reply(403,{error:"Invalid origin"});
    }
    let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>12_000_000)return reply(413,{error:"Request too large"});chunks.push(chunk);}
    const body=chunks.length?Buffer.concat(chunks).toString("utf8"):undefined;
    return await routes.get(path)({method:req.method,headers:req.headers,body},res);
   }
   if(path.startsWith("/api/"))return reply(503,{configured:false,error:"Not connected in Atlas trial"});
   if(req.method!=="GET"||!/^\/[a-z0-9./_-]*$/i.test(path)||path.includes(".."))return reply(404,{error:"Not found"});
   const file=path==="/"?"index.html":path.slice(1),type=mime[extname(file)];
   if(!type)return reply(404,{error:"Not found"});
   const content=await readFile(join(root,file));res.writeHead(200,{"Content-Type":type});res.end(content);
  }catch{if(!res.headersSent)reply(503,{error:"Trial source unavailable"});else res.end();}
 });
 return {server,lab,workspace};
}
async function main(){
 const home=process.env.ATLAS_DEMO_HOME;if(!home)throw Error("Use bash scripts/start-atlas-demo.sh");
 await mkdir(home,{recursive:true,mode:0o700});
 const {PGlite}=await import(pathToFileURL(join(home,"node_modules/@electric-sql/pglite/dist/index.js")).href);
 const db=new PGlite(join(home,"database"));
 const {server}=await createDemo({driver:db,catalogue:()=>loadJSON(join(home,"atlas-real.json"),35_000_000),fusion:()=>loadJSON(join(home,"atlas-fusion.json"),15_000_000),aiKey:()=>process.env.GROQ_API_KEY});
 const shutdown=()=>server.close(()=>db.close().finally(()=>process.exit(0)));
 process.once("SIGINT",shutdown);process.once("SIGTERM",shutdown);
 server.listen(8787,"127.0.0.1",()=>console.log("Atlas private trial: http://127.0.0.1:8787 | Groq "+(process.env.GROQ_API_KEY?"configured":"not configured; sector guidance only")));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
