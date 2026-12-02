// DEMO ONLY. Never expose employer or customer records here.
import {createServer} from "node:http";
import {randomBytes} from "node:crypto";
import {mkdirSync,readFileSync,statSync,readdirSync} from "node:fs";
import {resolve,dirname,extname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {openStore,FoundationError} from "./store.mjs";
import {demoState} from "./demo-seed.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../src");
const dir=resolve(process.env.FSI_DEMO_DIR||"./.fsi-demo-db");mkdirSync(dir,{recursive:true,mode:0o700});
const port=Number(process.env.PORT||8080),host=process.env.HOST||"127.0.0.1";
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml"};
const cookieName="fsi_foundation_demo";
function token(req){return (req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(cookieName+"="))?.slice(cookieName.length+1)||"";}
function existing(id){if(!/^[a-f0-9]{64}$/.test(id))return false;try{return statSync(join(dir,id+".sqlite")).isFile()}catch{return false;}}
function session(req,res,create=false){
 let id=token(req);
 if(!existing(id)){
  if(!create)throw new FoundationError(401,"Open the demo first.");
  if(readdirSync(dir).filter(x=>x.endsWith(".sqlite")).length>=128)throw new FoundationError(503,"Demo session capacity reached.");
  id=randomBytes(32).toString("hex");
  const s=openStore(join(dir,id+".sqlite"));try{s.write(demoState(),null);}finally{s.close();}
  res.setHeader("Set-Cookie",cookieName+"="+id+"; Path=/; HttpOnly; Secure; SameSite=Strict");
 }
 return openStore(join(dir,id+".sqlite"));
}
function reply(res,status,data,type="application/json; charset=utf-8"){res.statusCode=status;res.setHeader("Content-Type",type);res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.end(type.startsWith("application/json")?JSON.stringify(data):data);}
async function body(req){let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>2_000_000)throw new FoundationError(413,"Demo size limit");chunks.push(c);}try{return JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{throw new FoundationError(400,"Invalid JSON");}}
const srv=createServer(async(req,res)=>{
 res.setHeader("Referrer-Policy","no-referrer");res.setHeader("X-Frame-Options","DENY");
 let store;
 try{
  const path=new URL(req.url,"http://localhost").pathname;
  if(path==="/api/state"){
   if(req.method==="GET"){store=session(req,res,true);return reply(res,200,store.read());}
   if(req.method==="PUT"){
    if(req.headers["sec-fetch-site"]==="cross-site"||!String(req.headers["content-type"]).startsWith("application/json"))throw new FoundationError(403,"Invalid write origin or content type.");
    store=session(req,res);const b=await body(req);if(!b||typeof b!=="object"||!Object.hasOwn(b,"version"))throw new FoundationError(400,"Version required");
    return reply(res,200,store.write(b.state,b.version));
   }
   return reply(res,405,{error:"Method not allowed"});
  }
  if(path==="/api/foundation"&&req.method==="GET"){store=session(req,res);const a=store.audit();return reply(res,200,{engine:"SQLite",mode:"Fictional demo",transactions:a.length,lastChanges:a.at(-1)?.changes||null});}
  if(path==="/api/assistant"&&req.method==="GET")return reply(res,200,{configured:false,demoEnabled:false,model:"offline demo"});
  if(path==="/api/email-status"&&req.method==="GET")return reply(res,200,{emailConfigured:false});
  if(path==="/api/market"&&req.method==="GET")return reply(res,503,{signals:[],error:"External feed disabled in foundation demonstration",complete:false,scanned:0,source:"Find a Tender"});
  if(path.startsWith("/api/")||req.method!=="GET")return reply(res,403,{error:"Not enabled in demo"});
  const file=resolve(root,path==="/"?"index.html":path.slice(1));if(dirname(file)!==root||!types[extname(file)])return reply(res,404,{error:"Not found"});
  let data;try{data=readFileSync(file);}catch{return reply(res,404,{error:"Not found"});}
  if(extname(file)===".html")data=Buffer.from(data.toString().replace("<body>",'<body><div style="position:relative;background:#dceee8;color:#143e38;padding:8px 12px;text-align:center;font:600 12px system-ui">FSI FOUNDATION | SQLite database · fictional records only · temporary demonstration · no live AI, email or market feeds</div>'));
  return reply(res,200,data,types[extname(file)]);
 }catch(e){if(e instanceof FoundationError)return reply(res,e.status,{error:e.message});console.error("Foundation demo error",e.name);return reply(res,500,{error:"Save or read not confirmed; reload before retrying."});}
 finally{store?.close();}
});
srv.listen(port,host,()=>console.log("FSI Foundation demo listening on "+host+":"+port));
