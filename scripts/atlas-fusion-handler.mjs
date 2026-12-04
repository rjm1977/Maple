import {validateFusion} from "../src/atlas-fusion.js";
export function createFusionHandler(load){
 return async(req,res)=>{const reply=(status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","private, no-store");res.end(JSON.stringify(data));};if(req.method!=="GET")return reply(405,{error:"Read only"});try{const data=validateFusion(await load());if(Buffer.byteLength(JSON.stringify(data))>15_000_000)throw Error("Oversized catalogue");return reply(200,data);}catch{return reply(503,{error:"Site catalogue unavailable"});}};
}
