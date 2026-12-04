import {accountPreviewPage} from "./account-hub-ui.mjs";
import {publicDemoPage} from "./public-demo.mjs";
import {fieldPage} from "./field-page.mjs";
import {warmNeural} from "./neural.mjs";
import {catalogueShortlist} from "./catalogue-neural.mjs";
import {atlasPage} from "./atlas-page.mjs";
import {demoPage} from "./demo-page.mjs";
import {demoRequest} from "./demo.mjs";
import {stateRequest} from "./state.mjs";
import {routeAI} from "./router.mjs";
import {convertAtlas} from "./atlas-conversion.mjs";
import {workspaceEnabled,workspaceRequest} from "./workspace.mjs";
const response=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
async function equal(a,b){
 const enc=new TextEncoder();
 const [x,y]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(a)),crypto.subtle.digest("SHA-256",enc.encode(b))]);
 const aa=new Uint8Array(x),bb=new Uint8Array(y);let v=0;for(let i=0;i<aa.length;i++)v|=aa[i]^bb[i];return v===0;
}
export default {async fetch(request,env){
 const path=new URL(request.url).pathname;
 // Public liveness reveals no configuration, credentials, data or quota-consuming calls.
 if(path==="/account-preview"&&request.method==="GET")return accountPreviewPage();
 if(path==="/workspace"&&request.method==="GET")return fieldPage({workspace:true});
 if(path.startsWith("/workspace/api/"))return workspaceRequest(request,env);
 if(path==="/"&&request.method==="GET")return publicDemoPage();
 if(path==="/legacy-atlas"&&request.method==="GET")return atlasPage();
 if(path==="/sales-trial"&&request.method==="GET")return demoPage();
 if(path==="/live"&&request.method==="GET")return response({app:"Maple Fusion",release:"cloud-pilot-8",mode:"company-first relationship hub + evidence-first Atlas",live:true});
 // Once private auth is configured, the legacy trial must not access shared research data.
 if(workspaceEnabled(env)&&/^\/demo\/(?:field\/|atlas(?:\/|$)|ai-proof$)/.test(path))return response({error:"Use the private workspace"},401);
 if(path.startsWith("/demo/"))return demoRequest(request,env);
 // This is a protected migration pilot API, not a public customer workspace.
 // Long-lived token is for server-to-server smoke checks only, never browser storage.
 const token=request.headers.get("authorization")||"";
 if(!env.FUSION_TEST_TOKEN||env.FUSION_TEST_TOKEN.length<32||!(await equal(token,"Bearer "+env.FUSION_TEST_TOKEN)))return response({error:"Unauthorized"},401);
 if(path==="/health"&&request.method==="GET"){
  try{
   await env.DB.prepare("SELECT revision FROM fusion_state WHERE id=1").first();
   await env.DB.prepare("SELECT day FROM fusion_ai_usage LIMIT 1").first();
   await env.DB.prepare("SELECT id FROM fusion_jobs LIMIT 1").first();
   const freePlanConfirmed=env.FREE_PLAN_CONFIRMED==="yes";
   const providers={groq:!!env.GROQ_API_KEY,workersAI:!!env.AI};
   const tables=(await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('atlas_catalogue_current','atlas_catalogue_manifest','atlas_field_memory','fusion_neural_cache')").all()).results.map(x=>x.name);
   let catalogue={status:"schema-missing"};
   if(tables.includes("atlas_catalogue_current")&&tables.includes("atlas_catalogue_manifest")){
    const m=await env.DB.prepare("SELECT m.record_count,m.source_date FROM atlas_catalogue_current c JOIN atlas_catalogue_manifest m ON m.snapshot=c.snapshot WHERE c.id=1 AND m.status='ready'").first();
    catalogue=m?{status:"published",records:m.record_count,sourceDate:m.source_date}:{status:"not-published"};
   }
   return response({storage:"reachable",aiConfigured:providers.groq||providers.workersAI,aiInference:"not-tested",aiStatus:!freePlanConfirmed?"disabled-free-plan-unconfirmed":providers.groq||providers.workersAI?"configured-not-verified":"not-configured",providers,freePlanConfirmed,catalogue,fieldMemoryInstalled:tables.includes("atlas_field_memory"),neuralCacheInstalled:tables.includes("fusion_neural_cache"),mode:"protected-migration-pilot"});
  }catch{return response({storage:"unavailable"},503);}
 }
 if(path==="/api/state")return stateRequest(request,env.DB);
 if(path==="/api/fusion/atlas/convert"&&request.method==="POST"){
  if(!request.headers.get("content-type")?.startsWith("application/json"))return response({error:"JSON required"},415);
  const reader=request.body?.getReader();if(!reader)return response({error:"Missing body"},400);
  const decoder=new TextDecoder();let size=0,raw="";
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();return response({error:"Request too large"},413);}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
  let input;try{input=JSON.parse(raw);}catch{return response({error:"Invalid JSON"},400);}
  try{const {status,...body}=await convertAtlas(env.DB,input);return response(body,status);}catch{return response({error:"Conversion not confirmed"},503);}
 }
 if(path==="/api/fusion/catalogue"&&request.method==="GET"){
  try{const q=new URL(request.url).searchParams;const {status,...body}=await catalogueShortlist(env.DB,q.get("postcode"),Number(q.get("page")||0));return response(body,status);}catch{return response({error:"Catalogue unavailable"},503);}
 }
 if(path==="/api/fusion/neural/warm"&&request.method==="POST"){
  try{const {status,...body}=await warmNeural(env);return response(body,status);}catch{return response({error:"Neural maintenance unavailable"},503);}
 }
 if(path==="/api/fusion/ai"&&request.method==="POST"){
  if(!request.headers.get("content-type")?.startsWith("application/json"))return response({error:"JSON required"},415);
  const reader=request.body?.getReader();if(!reader)return response({error:"Missing body"},400);
  const dec=new TextDecoder();let size=0,raw="";
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return response({error:"Request too large"},413);}raw+=dec.decode(value,{stream:true});}raw+=dec.decode();
  let input;try{input=JSON.parse(raw)?.prompt;}catch{return response({error:"Invalid JSON"},400);}
  const {status,...body}=await routeAI(env,input);return response(body,status);
 }
 return response({error:"Not found"},404);
}};
