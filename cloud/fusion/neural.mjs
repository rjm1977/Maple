import {enabled,acquire,release} from "./ai-guard.mjs";
// Shared sector decision library. Normal sales requests only read; never call AI.
import {atlasCommercialBrief} from "../../src/atlas-commercial.js";
import {atlasChoices,validateAtlasSelection,atlasAdvice} from "../../src/atlas-ai.js";
import {reserve,POLICY} from "./router.mjs";
export const MODEL=POLICY.groq.model;
const representative=Object.freeze({metal:"25110",food:"10110",warehouse:"52101",haulage:"49410",waste:"38320",wood:"16100",wholesale:"46900",manufacture:"22290"});
const SYSTEM="Choose one product family and one opening question per industrial sector for a first forklift sales call. Prefer understanding the actual handling process, not assuming a purchase. Return only the provided choice indices. No new facts.";
const schema={type:"object",properties:{selections:{type:"array",items:{type:"object",properties:{rule:{type:"string"},product:{type:"integer"},question:{type:"integer"}},required:["rule","product","question"],additionalProperties:false}}},required:["selections"],additionalProperties:false};
const encoder=new TextEncoder();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
let libraryPromise;
export function library(){
 return libraryPromise??=Promise.all(Object.entries(representative).map(async([rule,profile])=>{
  const choices=atlasChoices(profile);
  if(!choices||atlasCommercialBrief([profile]).rule!==rule)throw Error("Sector library drift");
  const input={rule,...choices};
  return {...input,profile,signature:await hash(JSON.stringify(["first-call-v1",MODEL,SYSTEM,schema,input]))};
 }));
}
function valid(entry,selection){
 if(!entry||!selection||selection.rule!==entry.rule)return null;
 return validateAtlasSelection(entry.profile,selection);
}
export async function readNeural(db,entries){
 const result=new Map();if(!entries.length)return result;
 try{
  const r=await db.prepare("SELECT signature,rule,product,question,model FROM fusion_neural_cache WHERE signature IN ("+entries.map(()=>"?").join(",")+")").bind(...entries.map(e=>e.signature)).all();
  for(const row of r.results){const e=entries.find(x=>x.signature===row.signature);const v=valid(e,row);if(v&&row.model===MODEL)result.set(row.rule,v);}
 }catch{/* Guidance remains usable if cache is missing or unavailable. */}
 return result;
}
export function guidance(codes,cache){
 const b=atlasCommercialBrief(codes),profile=representative[b.rule];
 const a=profile?atlasAdvice(profile,cache.get(b.rule)):null;
 return {rule:b.rule,reason:b.reason,products:b.products,product:a?.product??b.products[0]??null,question:a?.question??b.question,basis:b.basis,buyingIntent:"Unknown",guidanceSource:a?"cached-sector-ai":"commercial-rules"};
}
// Protected maintenance only, called deliberately, never from postcode search.
// At most 2 attempts/day, one per 10 min, up to 4 families/call, no retry or paid fallback.
export async function warmNeural(env,{fetcher=fetch,now=()=>new Date()}={}){
 if(!enabled(env,"groq"))return {status:503,error:"Free Groq plan and key not confirmed; no AI used."};
 const entries=await library(),cached=await readNeural(env.DB,entries),missing=entries.filter(e=>!cached.has(e.rule)).slice(0,4);
 if(!missing.length)return {status:200,ready:entries.length,added:0,providerCalls:0};
 const t=now(),day=t.toISOString().slice(0,10),seconds=Math.floor(t.getTime()/1000);
 const r=await env.DB.prepare("INSERT INTO fusion_neural_budget(day,attempts,last_attempt) VALUES(?,1,?) ON CONFLICT(day) DO UPDATE SET attempts=attempts+1,last_attempt=excluded.last_attempt WHERE attempts<2 AND excluded.last_attempt-last_attempt>=600").bind(day,seconds).run();
 if(r.meta?.changes!==1)return {status:429,error:"Neural maintenance budget or cooldown reached; use rules."};
 const input=missing.map(({rule,products,questions,reason})=>({rule,products,questions,reason}));
 const body={model:MODEL,reasoning_effort:"low",max_completion_tokens:512,messages:[{role:"system",content:SYSTEM},{role:"user",content:JSON.stringify(input)}],response_format:{type:"json_schema",json_schema:{name:"maple_neural_selection",strict:true,schema}}};
 // Conservative shared router reservation, not claimed as measured tokens.
 const units=encoder.encode(JSON.stringify(body)).length+2048;
 let lease=null,ok=false;
 try{
  lease=await acquire(env.DB,"groq",now());if(!lease)return {status:429,error:"Groq already busy or cooling down; use rules."};
  if(!await reserve(env.DB,"groq",units,day))return {status:429,error:"Shared AI budget reached; use rules."};
  const response=await fetcher("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+env.GROQ_API_KEY,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(11000)});
  if(!response.ok)throw Error("Provider unavailable");
  const data=await response.json(),u=data.usage;
  if(Number.isSafeInteger(u?.prompt_tokens)&&u.prompt_tokens>=0&&Number.isSafeInteger(u?.completion_tokens)&&u.completion_tokens>=0){
   await env.DB.prepare("UPDATE fusion_neural_budget SET reported_input=reported_input+?,reported_output=reported_output+?,reports=reports+1 WHERE day=? AND reports<attempts").bind(u.prompt_tokens,u.completion_tokens,day).run();
  }
  const choice=data.choices?.[0];if(choice?.finish_reason!=="stop")throw Error("Incomplete response");
  const out=JSON.parse(choice.message.content).selections;
  if(!Array.isArray(out)||out.length!==missing.length||new Set(out.map(x=>x.rule)).size!==missing.length||out.some(x=>!valid(missing.find(e=>e.rule===x.rule),x)))throw Error("Invalid selection");
  const writes=out.map(x=>{const e=missing.find(z=>z.rule===x.rule);return env.DB.prepare("INSERT INTO fusion_neural_cache(signature,rule,product,question,provider,model,created_at) VALUES(?,?,?,?,'groq',?,?) ON CONFLICT(signature) DO NOTHING").bind(e.signature,x.rule,x.product,x.question,MODEL,t.toISOString());});
  await env.DB.batch(writes);ok=true;
  return {status:200,ready:cached.size+out.length,added:out.length,providerCalls:1,usage:Number.isSafeInteger(u?.total_tokens)?u.total_tokens:null};
 }catch{return {status:503,error:"Neural refinement unavailable; deterministic guidance remains available."};}finally{if(lease)await release(env.DB,"groq",lease,ok,now());}
}
