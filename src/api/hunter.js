import {scanHunter,territories} from "../hunter.js";
const cache=new Map(),inflight=new Map();
export function createHunterHandler(scan=scanHunter){return async(req,res)=>{
 const reply=(status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.end(JSON.stringify(data));};
 if(req.method!=="GET"){res.setHeader("Allow","GET");return reply(405,{error:"Method not allowed"});}
 const authority=req.query?.authority??new URL(req.url||"/","http://localhost").searchParams.get("authority");
 if(!territories.includes(authority))return reply(400,{error:"Choose a supported territory"});
 try{
  let data;const prior=cache.get(authority);
  if(prior&&Date.now()-prior.at<900000)data=prior.data;
  else{let pending=inflight.get(authority);if(!pending){pending=scan(authority).finally(()=>inflight.delete(authority));inflight.set(authority,pending);}data=await pending;if(data.complete||data.scanned>0)cache.set(authority,{at:Date.now(),data});}
  return reply(data.failures.length&&!data.scanned?503:200,data);
 }catch{return reply(503,{error:"Public register unavailable. No prospects inferred."});}
};}
export default createHunterHandler();
