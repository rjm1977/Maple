import {enabled,acquire,release} from "./ai-guard.mjs";
// Real Groq-only diagnostic, never silently falls back or returns credentials.
import {POLICY,reserve} from "./router.mjs";
const MODEL=POLICY.groq.model;
const QUERY={model:MODEL,reasoning_effort:"low",max_completion_tokens:256,messages:[{role:"user",content:"This is a synthetic connectivity check. Reply with exactly MAPLE_OK and no other words."}]};
const safeCount=v=>Number.isSafeInteger(v)&&v>=0?v:null;
export async function groqProofStatus(db,now=()=>new Date()){
 const day=now().toISOString().slice(0,10);
 const row=await db.prepare("SELECT day,status,model,started_at,finished_at,duration_ms,input_tokens,output_tokens,total_tokens,reason FROM fusion_groq_proof WHERE day=?").bind(day).first();
 return row??{day,status:"not-tested",model:MODEL};
}
export async function groqProof(env,{fetcher=fetch,now=()=>new Date()}={}){
 if(!enabled(env,"groq"))return {status:503,error:"Confirmed free plan and Groq secret required. No AI called."};
 const start=now(),day=start.toISOString().slice(0,10);
 const r=await env.DB.prepare("INSERT INTO fusion_groq_proof(day,status,model,started_at) VALUES(?,'running',?,?) ON CONFLICT(day) DO NOTHING").bind(day,MODEL,start.toISOString()).run();
 if(r.meta?.changes!==1){
  // If the previous process was interrupted, close its receipt rather than reserving or sending twice.
  const staleBefore=new Date(start.getTime()-60000).toISOString();
  await env.DB.prepare("UPDATE fusion_groq_proof SET status='failed',finished_at=?,duration_ms=NULL,reason='interrupted-no-retry-today' WHERE day=? AND status='running' AND started_at<?").bind(start.toISOString(),day,staleBefore).run();
  return {status:200,proof:await groqProofStatus(env.DB,()=>start),reused:true};
 }
 let passed=false,reason="provider-unavailable",usage={},lease=null;
 try{
  const units=new TextEncoder().encode(JSON.stringify(QUERY)).length+2048;
  lease=await acquire(env.DB,"groq",now());
  if(!lease)reason="provider-busy-or-cooling-down";
  else if(!await reserve(env.DB,"groq",units,day))reason="daily-budget";
  else{
   const response=await fetcher("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+env.GROQ_API_KEY,"Content-Type":"application/json"},body:JSON.stringify(QUERY),redirect:"error",signal:AbortSignal.timeout(10000)});
   if(!response.ok)reason="http-"+response.status;
   else{
    const data=await response.json();usage=data.usage??{};const choice=data.choices?.[0];
    const tokens=[usage.prompt_tokens,usage.completion_tokens,usage.total_tokens].map(safeCount);
    passed=data.model===MODEL&&choice?.finish_reason==="stop"&&choice?.message?.content?.trim()==="MAPLE_OK"&&tokens.every(x=>x!==null)&&tokens[0]+tokens[1]===tokens[2];
    reason=passed?"verified":"unexpected-model-response-or-usage";
   }
  }
 }catch{reason="provider-or-network-error";}finally{if(lease)await release(env.DB,"groq",lease,passed,now());}
 const end=now();
 await env.DB.prepare("UPDATE fusion_groq_proof SET status=?,finished_at=?,duration_ms=?,input_tokens=?,output_tokens=?,total_tokens=?,reason=? WHERE day=? AND status='running'").bind(passed?"passed":"failed",end.toISOString(),Math.max(0,end-start),safeCount(usage.prompt_tokens),safeCount(usage.completion_tokens),safeCount(usage.total_tokens),reason,day).run();
 return {status:200,proof:await groqProofStatus(env.DB,()=>start),reused:false};
}
