// Workshop-only compatibility adapter. Never served by a deployed API.
import {object,normalise,validateStateIntegrity} from "../src/api/state-contract.js";
const versionTag=n=>'"sql-'+n+'"';
export function relationalHandler(lab,id){return async(req,res)=>{
 const reply=(status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","private, no-store");return res.end(JSON.stringify(data));};
 if(!["GET","PUT"].includes(req.method))return reply(405,{error:"Method not allowed"});
 if(req.method==="PUT"&&req.headers?.["sec-fetch-site"]==="cross-site")return reply(403,{error:"Invalid request origin"});
 try{
  if(req.method==="GET"){const r=await lab.read(id);return reply(200,{state:r.state,version:versionTag(r.version),exists:true});}
  let b=req.body;try{if(typeof b==="string")b=JSON.parse(b);}catch{return reply(400,{error:"Invalid JSON"});}
  if(!object(b)||!object(b.state)||!Object.hasOwn(b,"version"))return reply(400,{error:"State and version required"});
  const m=typeof b.version==="string"&&b.version.match(/^"sql-(\d+)"$/);if(!m)return reply(409,{error:"Stale workspace version"});
  let next;try{next=normalise(b.state);validateStateIntegrity(next);}catch(e){return reply(400,{error:e.message});}
  const r=await lab.saveSnapshot(id,Number(m[1]),next);return reply(200,{state:r.state,version:versionTag(r.version),exists:true});
 }catch(e){if(e.message==="Stale workspace version")return reply(409,{error:e.message});if(/^Invalid opportunity |^Booked value/.test(e.message))return reply(400,{error:e.message});console.error("Maple Workshop SQL operation failed",e.code||e.name);return reply(500,{error:"Relational operation could not be confirmed"});}
};}
