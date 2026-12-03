import {industrialZones,scanIndustrial} from "../industrial-hunter.js";
export function createIndustrialHandler(scan=scanIndustrial){
 const cache=new Map(),pending=new Map();let last=0;
 return async(req,res)=>{
 const reply=(status,d)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.end(JSON.stringify(d));};
 if(req.method!=="GET")return reply(405,{error:"Method not allowed"});
 const zone=req.query?.zone??new URL(req.url||"/","http://localhost").searchParams.get("zone");
 if(typeof zone!=="string"||!Object.hasOwn(industrialZones,zone))return reply(400,{error:"Unsupported zone"});
 try{const hit=cache.get(zone);if(hit&&Date.now()-hit.at<3600000)return reply(200,hit.d);let job=pending.get(zone);if(!job){if(Date.now()-last<15000)return reply(429,{error:"Research source cooling down; try later"});last=Date.now();job=scan(zone).finally(()=>pending.delete(zone));pending.set(zone,job);}const d=await job;if(!d.error||d.scanned)cache.set(zone,{at:Date.now(),d});return reply(d.error&&!d.scanned?503:200,d);}catch{return reply(503,{error:"Map source unavailable"});}
 };}
export default createIndustrialHandler();
