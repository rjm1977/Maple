import {fieldSearch,fieldDecision,fieldMemory} from "./atlas-field.mjs";
import {groqProof,groqProofStatus} from "./groq-proof.mjs";
import {atlasSearch,postcode} from "./atlas.mjs";
// Deliberately isolated synthetic trial. No arbitrary customer inputs, AI calls or CRM writes.
const security={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const json=(data,status=200)=>Response.json(data,{status,headers:security});
const steps=[
 {title:"Prospect discovered",detail:"Example Valleys Distribution Ltd · SA11 · fictional prospect"},
 {title:"Introduction recorded",detail:"Synthetic call: review materials handling fleet."},
 {title:"Site survey planned",detail:"Synthetic visit: confirm lift height, load and aisle width."},
 {title:"Quotation prepared",detail:"Illustrative 2.5t electric forklift · £25,000 (fictional)."},
 {title:"Follow-up scheduled",detail:"Synthetic quote follow-up. No email or booking sent."}
];
const enc=new TextEncoder();
async function digest(v){return new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(v)));}
async function equal(a,b){const [x,y]=await Promise.all([digest(a),digest(b)]);let n=0;for(let i=0;i<x.length;i++)n|=x[i]^y[i];return n===0;}
const active=env=>typeof env.FUSION_DEMO_CODE==="string"&&env.FUSION_DEMO_CODE.length>=16&&Number.isFinite(Date.parse(env.FUSION_DEMO_EXPIRES||""))&&Date.now()<Date.parse(env.FUSION_DEMO_EXPIRES);
async function cookieValue(env){const key=await crypto.subtle.importKey("raw",enc.encode(env.FUSION_DEMO_CODE),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const raw=await crypto.subtle.sign("HMAC",key,enc.encode("maple-fusion-demo-v1|"+env.FUSION_DEMO_EXPIRES));return Array.from(new Uint8Array(raw),x=>x.toString(16).padStart(2,"0")).join("");}
async function auth(request,env){if(!active(env))return false;const c=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("__Host-maple_demo="));return !!c&&await equal(c.slice("__Host-maple_demo=".length),await cookieValue(env));}
function sameOrigin(r){return r.headers.get("Origin")===new URL(r.url).origin&&r.headers.get("Sec-Fetch-Site")!=="cross-site";}
async function tinyBody(r){if(!r.headers.get("content-type")?.startsWith("application/json")||Number(r.headers.get("content-length")||0)>1024)return null;let raw="";const reader=r.body?.getReader();if(!reader)return null;const dec=new TextDecoder();let n=0;while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>1024){await reader.cancel();return null;}raw+=dec.decode(value,{stream:true});}raw+=dec.decode();try{return JSON.parse(raw);}catch{return null;}}
async function state(db){const x=await db.prepare("SELECT stage,revision,updated_at FROM fusion_demo WHERE id=1").first();if(!x)throw Error("Trial table is not initialised");return {stage:x.stage,revision:x.revision,updatedAt:x.updated_at,steps,cloud:true,synthetic:true};}
export async function demoRequest(request,env){
 const path=new URL(request.url).pathname;
 if(request.method==="POST"&&!sameOrigin(request))return json({error:"Invalid origin"},403);
 if(path==="/demo/login"&&request.method==="POST"){
  if(!active(env))return json({error:"Trial invitation expired or not configured"},503);
  const b=await tinyBody(request);if(typeof b?.code!=="string"||b.code.length>128||!await equal(b.code,env.FUSION_DEMO_CODE))return json({error:"Incorrect trial code"},401);
  return Response.json({ok:true},{headers:{...security,"Set-Cookie":"__Host-maple_demo="+await cookieValue(env)+"; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400"}});
 }
 if(!await auth(request,env))return json({error:"Enter the trial invitation code"},401);
 try{
  if(path==="/demo/ai-proof"&&request.method==="GET")return json(await groqProofStatus(env.DB));
  if(path==="/demo/ai-proof"&&request.method==="POST"){
   const b=await tinyBody(request);if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).length!==0)return json({error:"Fixed synthetic check only."},400);
   const {status,...data}=await groqProof(env);return json(data,status);
  }
  if(path==="/demo/field/search"&&request.method==="POST"){
   const b=await tinyBody(request);if(!b||typeof b!=="object"||Array.isArray(b))return json({error:"Invalid search"},400);
   const {status,...data}=await fieldSearch(env.DB,b);return json(data,status);
  }
  if(path==="/demo/field/decision"&&request.method==="POST"){
   const b=await tinyBody(request);if(!b||typeof b!=="object"||Array.isArray(b))return json({error:"Invalid decision"},400);
   const {status,...data}=await fieldDecision(env.DB,b);return json(data,status);
  }
  if(path==="/demo/field/memory"&&request.method==="GET"){
   const q=new URL(request.url).searchParams;const {status,...data}=await fieldMemory(env.DB,{decision:q.get("decision")||"saved",offset:Number(q.get("offset")||0)});return json(data,status);
  }
  if(path==="/demo/atlas"&&request.method==="POST"){
   const b=await tinyBody(request);const {status,...data}=await atlasSearch(b?.postcode,env);return json(data,status);
  }
  if(path==="/demo/atlas/saved"&&request.method==="GET"){
   const r=await env.DB.prepare("SELECT payload,saved_at FROM fusion_atlas_saved ORDER BY saved_at DESC LIMIT 100").all();
   return json({prospects:r.results.map(x=>({...JSON.parse(x.payload),savedAt:x.saved_at}))});
  }
  if(path==="/demo/atlas/save"&&request.method==="POST"){
   const b=await tinyBody(request),p=postcode(b?.district);if(!p||typeof b?.id!=="string"||!/^(fsa:\d+|ch:[A-Z0-9]{8})$/.test(b.id))return json({error:"Invalid prospect"},400);
   const row=await env.DB.prepare("SELECT payload FROM fusion_atlas_cache WHERE district=?").bind(p.district).first();
   const found=row?JSON.parse(row.payload).prospects.find(x=>x.id===b.id):null;if(!found)return json({error:"Prospect no longer in the verified shortlist. Search again."},404);
   const r=await env.DB.prepare("INSERT INTO fusion_atlas_saved(id,district,payload,saved_at) SELECT ?,?,?,? WHERE (SELECT count(*) FROM fusion_atlas_saved)<100 ON CONFLICT(id) DO NOTHING").bind(found.id,p.district,JSON.stringify(found),new Date().toISOString()).run();
   const saved=await env.DB.prepare("SELECT id FROM fusion_atlas_saved WHERE id=?").bind(found.id).first();if(!saved)return json({error:"Trial shortlist is full."},409);
   return json({saved:true,alreadySaved:r.meta?.changes===0});
  }
  if(path==="/demo/state"&&request.method==="GET")return json(await state(env.DB));
  if(path==="/demo/advance"&&request.method==="POST"){
   const b=await tinyBody(request);if(!Number.isSafeInteger(b?.revision)||b.revision<0)return json({error:"Invalid version"},400);
   const r=await env.DB.prepare("UPDATE fusion_demo SET stage=stage+1,revision=revision+1,updated_at=? WHERE id=1 AND revision=? AND stage<4 AND revision<20").bind(new Date().toISOString(),b.revision).run();
   if(r.meta?.changes!==1)return json({error:"Trial changed or finished. Reopen to check the saved stage."},409);
   return json(await state(env.DB));
  }
  if(path==="/demo/logout"&&request.method==="POST")return Response.json({ok:true},{headers:{...security,"Set-Cookie":"__Host-maple_demo=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"}});
  return json({error:"Not found"},404);
 }catch{return json({error:"Cloud operation not confirmed. Reopen to check the saved stage."},503);}
}
