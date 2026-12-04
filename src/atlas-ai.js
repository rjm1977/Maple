// AI chooses from a grounded domain vocabulary; no free-form provider text is displayed.
import {atlasCommercialBrief} from "./atlas-commercial.js";
export function atlasProfile(codes){
 const sic=Array.isArray(codes)?[...new Set(codes.filter(c=>typeof c==="string"&&/^\d{5}$/.test(c)))].sort().slice(0,4):[];
 return sic.join(",");
}
export function atlasChoices(profile){
 if(typeof profile!=="string"||profile.length>23||atlasProfile(profile.split(","))!==profile||!profile)return null;
 const b=atlasCommercialBrief(profile.split(","));
 if(!b.products.length)return null;
 const questions=[b.question,"Who looks after your materials-handling equipment, if you use any?","If you use handling equipment, is it owned, hired or maintained under contract?","Are there any handling tasks or operating constraints you would like to improve?"];
 return {products:b.products,questions,reason:b.reason};
}
export function validateAtlasSelection(profile,value){
 const c=atlasChoices(profile);
 if(!c||!value||!Number.isInteger(value.product)||value.product<0||value.product>=c.products.length||!Number.isInteger(value.question)||value.question<0||value.question>=c.questions.length)return null;
 return {product:value.product,question:value.question};
}
export function atlasAdvice(profile,value){
 const v=validateAtlasSelection(profile,value),c=atlasChoices(profile);
 return v?{product:c.products[v.product],question:c.questions[v.question]}:null;
}
export function createAtlasAIClient(fetcher=globalThis.fetch,now=()=>Date.now()){
 const cache=new Map(),pending=new Map();let cooldown=0;
 return {get(profile){return cache.get(profile)||null;},async refine(profiles){
  const keys=[...new Set(profiles)].filter(k=>atlasChoices(k)).slice(0,5);
  const waiting=keys.map(k=>pending.get(k)).filter(Boolean);
  const missing=keys.filter(k=>!cache.has(k)&&!pending.has(k));
  if(missing.length&&now()>=cooldown){
   const job=(async()=>{try{
    const r=await fetcher("/api/atlas-intelligence",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({profiles:missing}),signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error("AI unavailable");
    const body=await r.json();if(body.provider!=="groq"||!Array.isArray(body.selections))throw Error("Unverified response");
    for(const s of body.selections){if(!missing.includes(s?.profile))continue;const v=validateAtlasSelection(s.profile,s);if(v){cache.set(s.profile,v);if(cache.size>200)cache.delete(cache.keys().next().value);}}
    if(missing.some(k=>!cache.has(k)))cooldown=now()+60000;
   }catch{cooldown=now()+60000;}})();
   for(const k of missing)pending.set(k,job);
   waiting.push(job.finally(()=>{for(const k of missing)if(pending.get(k)===job)pending.delete(k);}));
  }
  await Promise.all(waiting);
 }};
}
