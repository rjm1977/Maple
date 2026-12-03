import {createHandler} from "./state.js";
import {applyEnquiry,applyQuoteOutcome,make360Example,ids,todayKey,applySalesConversation} from "../sales-proof-state.js";
import {configuredPostgres} from "./radar-postgres.js";
import {suggest} from "./radar-ai.js";
export const proofPath="fsi-360-ai-v3/fictional-workspace.json";
const pg=configuredPostgres();
const storageHandler=pg||createHandler(undefined,proofPath);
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
export function create360ProofHandler(handler=storageHandler,env=()=>process.env.VERCEL_ENV,provider,storage=pg?"postgres":"private-blob"){
 return async function radarProof(req,res){
  if(env()!=="preview")return reply(res,404,{error:"Fictional workspace is available in Preview only."});
  if(req.method!=="GET"&&req.method!=="POST"){res.setHeader("Allow","GET, POST");return reply(res,405,{error:"Method not allowed."});}
  if(req.method==="POST"&&(req.headers?.["sec-fetch-site"]==="cross-site"||!String(req.headers?.["content-type"]||"").startsWith("application/json")))return reply(res,403,{error:"Invalid origin or content type."});
  try{
   const loaded=await call(handler,"GET");
   if(loaded.status!==200)return reply(res,loaded.status,{error:"The shared fictional workspace couldn’t load. Try again."});
   const {exists,version}=loaded.payload,today=todayKey(),state=exists?loaded.payload.state:make360Example(today);
   if(!goodState(state))return reply(res,409,{error:"This is not the expected fictional account. No data was changed."});
   if(req.method==="GET")return reply(res,200,{state,version,storage});
   let b=req.body;
   try{if(typeof b==="string"||Buffer.isBuffer(b))b=JSON.parse(String(b));}catch{return reply(res,400,{error:"Invalid request."});}
   if(!b||typeof b!=="object"||!Object.hasOwn(b,"version"))return reply(res,400,{error:"Invalid fictional workflow request."});
   const ai=["brief","review"].includes(b.kind),draft=b.draft;
   if(!ai&&(!draft||!["outcome","enquiry","conversation"].includes(b.kind)))return reply(res,400,{error:"Invalid fictional workflow request."});
   const expectedType={outcome:"call",enquiry:"enquiry",conversation:"sales-conversation"}[b.kind];
   if(!ai&&state.activities.some(a=>a.id===draft.id&&a.companyId===ids.company&&a.type===expectedType&&
      (b.kind==="outcome"?a.quoteId===ids.quote:a.siteId===draft.siteId)))return reply(res,200,{state,version,storage});
   if(b.version!==version)return reply(res,409,{error:"Another session updated the example. Refresh the test records; your draft is still in this tab."});
   if(ai){
    if(![ids.swansea,ids.neath].includes(b.siteId)||(b.kind==="review"&&(typeof b.note!=="string"||!b.note.trim()||b.note.length>1000)))return reply(res,400,{error:"Choose one fictional depot and enter a short fictional note."});
    try{return reply(res,200,{suggestion:await suggest(state,b,today,provider)});}
    catch{return reply(res,503,{error:"AI couldn’t produce a grounded suggestion. Use the recorded facts or enter the next move manually."});}
   }
   let next;
   try{next=b.kind==="conversation"?applySalesConversation(state,draft,today):b.kind==="outcome"?applyQuoteOutcome(state,ids.quote,draft,today):applyEnquiry(state,draft,today);}catch(e){return reply(res,400,{error:e.message});}
   const saved=await call(handler,"PUT",{state:next,version});
   if(saved.status!==200)return reply(res,saved.status,{error:saved.status===409?"The example changed. Reload before retrying; your draft was retained.":"The save wasn’t confirmed. Keep your draft and reload to check."});
   return reply(res,200,{state:saved.payload.state,version:saved.payload.version,storage});
  }catch{return reply(res,503,{error:"The shared fictional workspace is unavailable. No save has been confirmed."});}
 };
}
export default create360ProofHandler();
