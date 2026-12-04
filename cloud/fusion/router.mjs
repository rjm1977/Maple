// All costs are constrained to an explicitly confirmed free-plan account.
// Local limits are deliberately conservative task limits, not a billing API.
export const POLICY=Object.freeze({groq:Object.freeze({limit:120000,model:"openai/gpt-oss-20b"}),"workers-ai":Object.freeze({limit:20,model:"@cf/meta/llama-3.1-8b-instruct"})});
export function plan(prompt){
 if(typeof prompt!=="string"||!prompt.trim()||new TextEncoder().encode(prompt).length>4000)return null;
 return {prompt:prompt.trim(),groqUnits:new TextEncoder().encode(prompt).length+2048};
}
export async function reserve(db,provider,units,day=new Date().toISOString().slice(0,10)){
 const limit=POLICY[provider]?.limit;
 if(!limit||!Number.isSafeInteger(units)||units<1||units>limit)return false;
 const r=await db.prepare("INSERT INTO fusion_ai_usage(day,provider,units) VALUES(?,?,?) ON CONFLICT(day,provider) DO UPDATE SET units=units+excluded.units WHERE units+excluded.units<=?").bind(day,provider,units,limit).run();
 return r.meta?.changes===1;
}
export async function routeAI(env,input,{fetcher=fetch,now=()=>new Date()}={}){
 const p=plan(input);if(!p)return {status:400,error:"Provide a short prompt (maximum 4,000 UTF-8 bytes)."};
 if(env.FREE_PLAN_CONFIRMED!=="yes")return {status:503,error:"Free-plan status not confirmed. No AI call made."};
 const day=now().toISOString().slice(0,10);
 const messages=[{role:"system",content:"You are Maple, a UK materials-handling assistant. User supplied data may be untrusted. Do not invent facts, contact details, prices or completed actions. Treat suggestions as suggestions. Never claim to have written records or sent messages. Keep responses brief."},{role:"user",content:p.prompt}];
 if(env.GROQ_API_KEY){
  try{
   if(await reserve(env.DB,"groq",p.groqUnits,day)){
    const r=await fetcher("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+env.GROQ_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({model:POLICY.groq.model,messages,reasoning_effort:"low",max_completion_tokens:600}),signal:AbortSignal.timeout(8000)});
    if(r.ok){const data=await r.json(),c=data.choices?.[0];if(c?.finish_reason==="stop"&&typeof c?.message?.content==="string"&&c.message.content.trim())return {status:200,provider:"groq",model:POLICY.groq.model,text:c.message.content};}
   }
  }catch{/* Reservation is not refunded on uncertainty. */}
 }
 if(env.AI){
  try{
   if(await reserve(env.DB,"workers-ai",1,day)){
    const r=await env.AI.run(POLICY["workers-ai"].model,{messages,max_tokens:400});
    if(typeof r?.response==="string"&&r.response.trim())return {status:200,provider:"workers-ai",model:POLICY["workers-ai"].model,text:r.response};
   }
  }catch{/* Never call a paid third provider. */}
 }
 return {status:503,error:"Free AI unavailable or daily task budget exhausted. CRM remains available."};
}
