// Workshop-only Groq adapter. Receives SIC profiles, never CRM records, names or contact data.
import {atlasChoices,validateAtlasSelection} from "../src/atlas-ai.js";
const model="openai/gpt-oss-20b";
const schema={type:"object",properties:{selections:{type:"array",items:{type:"object",properties:{profile:{type:"string"},product:{type:"integer"},question:{type:"integer"}},required:["profile","product","question"],additionalProperties:false}}},required:["selections"],additionalProperties:false};
export function createAtlasIntelligenceHandler({fetcher=globalThis.fetch,configured=()=>process.env.GROQ_API_KEY,now=()=>Date.now()}={}){
 const cache=new Map();let cooldown=0,busy=false;
 return async(req,res)=>{
  const reply=(status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","private, no-store");return res.end(JSON.stringify(data));};
  if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
  if(req.headers?.["sec-fetch-site"]==="cross-site")return reply(403,{error:"Invalid origin"});
  let b=req.body;try{if(typeof b==="string")b=JSON.parse(b);}catch{return reply(400,{error:"Invalid request"});}
  if(!b||Object.keys(b).length!==1||!Array.isArray(b.profiles)||b.profiles.length<1||b.profiles.length>5||b.profiles.some(p=>!atlasChoices(p))||new Set(b.profiles).size!==b.profiles.length)return reply(400,{error:"Invalid sector profiles"});
  const missing=b.profiles.filter(p=>!cache.has(p));
  if(!missing.length)return reply(200,{provider:"groq",selections:b.profiles.map(p=>({profile:p,...cache.get(p)}))});
  if(!configured())return reply(503,{error:"AI not configured"});
  if(busy||now()<cooldown)return reply(429,{error:"AI temporarily unavailable"});
  busy=true;
  try{
   const input=missing.map(profile=>({profile,...atlasChoices(profile)}));
   const r=await fetcher("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+configured(),"Content-Type":"application/json"},body:JSON.stringify({model,reasoning_effort:"low",max_completion_tokens:1000,messages:[{role:"system",content:"You are a UK industrial forklift sales researcher. For each supplied SIC profile choose the most commercially useful product family and opening question from the provided lists, returning their zero-based indices. Prioritise learning about actual handling processes before proposing equipment. Return one selection per exact profile. No facts, free text or inferred requirements."},{role:"user",content:JSON.stringify(input)}],response_format:{type:"json_schema",json_schema:{name:"atlas_selection",strict:true,schema}}}),signal:AbortSignal.timeout(11000)});
   if(!r.ok){cooldown=now()+(r.status===429?60000:15000);return reply(r.status===429?429:502,{error:"AI unavailable; use sector guidance"});}
   const choice=(await r.json()).choices?.[0];if(choice?.finish_reason!=="stop")throw Error("Incomplete AI response");
   const out=JSON.parse(choice.message.content);
   if(!Array.isArray(out.selections)||out.selections.length!==missing.length||new Set(out.selections.map(x=>x.profile)).size!==missing.length)throw Error("Invalid selection count");
   for(const item of out.selections)if(!missing.includes(item.profile)||!validateAtlasSelection(item.profile,item))throw Error("Invalid selection");
   for(const item of out.selections){cache.set(item.profile,validateAtlasSelection(item.profile,item));if(cache.size>256)cache.delete(cache.keys().next().value);}
   return reply(200,{provider:"groq",selections:b.profiles.map(p=>({profile:p,...cache.get(p)}))});
  }catch{cooldown=now()+15000;return reply(502,{error:"AI unavailable; use sector guidance"});}finally{busy=false;}
 };
}
