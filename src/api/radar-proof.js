import {createHandler} from "./state.js";
import {applyEnquiry,applyQuoteOutcome,makeExample,ids,todayKey} from "../sales-proof-state.js";
export const proofPath="fsi-radar-proof-v2/fictional-workspace.json";
const storageHandler=createHandler(undefined,proofPath);
function reply(res,status,data){
 res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","private, no-store, max-age=0");res.setHeader("X-Content-Type-Options","nosniff");
 return res.end(JSON.stringify(data));
}
async function call(handler,method,body){
 let payload;
 const res={statusCode:500,setHeader(){},end(value){payload=JSON.parse(value);}};
 await handler({method,body},res);return {status:res.statusCode,payload};
}
const goodState=s=>s?.companies?.length===1&&s.companies[0].id===ids.company&&Array.isArray(s.quoteVersions)&&s.quoteVersions.length===1&&s.quoteVersions[0].id===ids.quote;
export function createRadarProofHandler(handler=storageHandler,env=()=>process.env.VERCEL_ENV){
 return async function radarProof(req,res){
  if(env()!=="preview")return reply(res,404,{error:"Fictional workspace is available in Preview only."});
  if(req.method!=="GET"&&req.method!=="POST"){res.setHeader("Allow","GET, POST");return reply(res,405,{error:"Method not allowed."});}
  if(req.method==="POST"&&(req.headers?.["sec-fetch-site"]==="cross-site"||!String(req.headers?.["content-type"]||"").startsWith("application/json")))return reply(res,403,{error:"Invalid origin or content type."});
  try{
   const loaded=await call(handler,"GET");
   if(loaded.status!==200)return reply(res,loaded.status,{error:"The shared fictional workspace couldn’t load. Try again."});
   const {exists,version}=loaded.payload,today=todayKey(),state=exists?loaded.payload.state:makeExample(today);
   if(!goodState(state))return reply(res,409,{error:"This is not the expected fictional account. No data was changed."});
   if(req.method==="GET")return reply(res,200,{state,version});
   let b=req.body;
   try{if(typeof b==="string"||Buffer.isBuffer(b))b=JSON.parse(String(b));}catch{return reply(res,400,{error:"Invalid request."});}
   if(!b||typeof b!=="object"||!b.draft||!["outcome","enquiry"].includes(b.kind)||!Object.hasOwn(b,"version"))return reply(res,400,{error:"Invalid fictional workflow request."});
   // A retry after losing the response must not create another note or action.
   if(state.activities.some(a=>a.id===b.draft.id&&a.companyId===ids.company&&a.type===(b.kind==="enquiry"?"enquiry":"call")&&(b.kind!=="outcome"||a.quoteId===ids.quote)))return reply(res,200,{state,version});
   if(b.version!==version)return reply(res,409,{error:"Another session updated the example. Reload to see the latest records; your draft is still in this tab."});
   let next;
   try{next=b.kind==="outcome"?applyQuoteOutcome(state,ids.quote,b.draft,today):applyEnquiry(state,b.draft,today);}catch(e){return reply(res,400,{error:e.message});}
   const saved=await call(handler,"PUT",{state:next,version});
   if(saved.status!==200)return reply(res,saved.status,{error:saved.status===409?"The example changed. Reload before retrying; your draft was retained.":"The save wasn’t confirmed. Keep your draft and reload to check."});
   return reply(res,200,{state:saved.payload.state,version:saved.payload.version});
  }catch{return reply(res,503,{error:"The shared fictional workspace is unavailable. No save has been confirmed."});}
 };
}
export default createRadarProofHandler();
