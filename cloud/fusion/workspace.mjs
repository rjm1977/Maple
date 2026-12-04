// Private owner-only browser workspace. No trial invitation or migration bearer grants access here.
import {fieldSearch,fieldDecision,fieldMemory} from "./atlas-field.mjs";
import {convertAtlas} from "./atlas-conversion.mjs";
import {stateRequest} from "./state.mjs";
import {groqProof,groqProofStatus} from "./groq-proof.mjs";
const enc=new TextEncoder(),COOKIE="__Host-maple_workspace",TTL=12*60*60;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
export const workspaceEnabled=env=>typeof env.MAPLE_WORKSPACE_PASSWORD==="string"&&env.MAPLE_WORKSPACE_PASSWORD.length>=32&&env.MAPLE_WORKSPACE_PASSWORD.length<=128;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const hash=async value=>hex(await crypto.subtle.digest("SHA-256",enc.encode(value)));
async function equal(a,b){const [x,y]=await Promise.all([hash(a),hash(b)]);let n=0;for(let i=0;i<x.length;i++)n|=x.charCodeAt(i)^y.charCodeAt(i);return n===0;}
async function credentialVersion(secret){const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",key,enc.encode("maple-private-workspace-v1")));}
const tokenFrom=r=>(r.headers.get("cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||"";
const cookie=(value,age)=>COOKIE+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
function originOk(r){return r.headers.get("origin")===new URL(r.url).origin&&r.headers.get("sec-fetch-site")!=="cross-site";}
async function body(r){
 if(!r.headers.get("content-type")?.startsWith("application/json")||Number(r.headers.get("content-length")||0)>2048)return null;
 const reader=r.body?.getReader();if(!reader)return null;
 const dec=new TextDecoder();let raw="",size=0;
 while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return null;}raw+=dec.decode(value,{stream:true});}
 try{const b=JSON.parse(raw+dec.decode());return b&&typeof b==="object"&&!Array.isArray(b)?b:null;}catch{return null;}
}
async function authenticated(r,env,now){
 const t=tokenFrom(r);if(!/^[a-f0-9]{64}$/.test(t))return false;
 const s=await env.DB.prepare("SELECT token_hash,credential_version FROM fusion_workspace_session WHERE id=1 AND expires_at>?").bind(now).first();
 return !!s&&await equal(s.token_hash,await hash(t))&&await equal(s.credential_version,await credentialVersion(env.MAPLE_WORKSPACE_PASSWORD));
}
export async function workspaceRequest(r,env,{clock=()=>Math.floor(Date.now()/1000),providerFetch=fetch}={}){
 const route=new URL(r.url).pathname.slice("/workspace/api".length),now=clock();
 if(!workspaceEnabled(env))return json({error:"Private workspace not configured. Ask the owner to set a strong workspace password."},503);
 if(!["GET","POST"].includes(r.method))return json({error:"Method not allowed"},405);
 if(r.method==="POST"&&!originOk(r))return json({error:"Invalid origin"},403);
 try{
  if(route==="/login"&&r.method==="POST"){
   const b=await body(r);if(typeof b?.code!=="string"||b.code.length>128)return json({error:"Invalid password"},400);
   // Atomic global limit: maximum five attempts per 15-minute window. No IP or password logs.
   const claim=await env.DB.prepare("INSERT INTO fusion_workspace_auth(id,window_start,attempts) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END,attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END WHERE window_start<=? OR attempts<5").bind(now,now-900,now-900,now-900).run();
   if(claim.meta?.changes!==1)return json({error:"Too many sign-in attempts. Try again later."},429);
   if(!await equal(b.code,env.MAPLE_WORKSPACE_PASSWORD))return json({error:"Incorrect password"},401);
   const t=hex(crypto.getRandomValues(new Uint8Array(32)));
   await env.DB.prepare("INSERT INTO fusion_workspace_session(id,token_hash,credential_version,expires_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET token_hash=excluded.token_hash,credential_version=excluded.credential_version,expires_at=excluded.expires_at").bind(await hash(t),await credentialVersion(env.MAPLE_WORKSPACE_PASSWORD),now+TTL).run();
   return json({ok:true},200,{"Set-Cookie":cookie(t,TTL)});
  }
  if(!await authenticated(r,env,now))return json({error:"Please sign in again."},401);
  if(route==="/session"&&r.method==="GET")return json({ok:true});
  if(route==="/logout"&&r.method==="POST"){
   await env.DB.prepare("DELETE FROM fusion_workspace_session WHERE id=1 AND token_hash=?").bind(await hash(tokenFrom(r))).run();
   return json({ok:true},200,{"Set-Cookie":cookie("",0)});
  }
  const wrap=({status,...data})=>json(data,status);
  if(route==="/field/memory"&&r.method==="GET"){const q=new URL(r.url).searchParams;return wrap(await fieldMemory(env.DB,{decision:q.get("decision")||"saved",offset:Number(q.get("offset")||0)}));}
  if(route==="/field/search"&&r.method==="POST"){const b=await body(r);return b?wrap(await fieldSearch(env.DB,b)):json({error:"Invalid search"},400);}
  if(route==="/field/decision"&&r.method==="POST"){const b=await body(r);return b?wrap(await fieldDecision(env.DB,b)):json({error:"Invalid decision"},400);}
  if(route==="/field/convert"&&r.method==="POST"){const b=await body(r);return b?wrap(await convertAtlas(env.DB,b)):json({error:"Invalid conversion"},400);}
  if(route==="/tasks"&&r.method==="GET"){
   const response=await stateRequest(new Request("https://maple.internal/api/state"),env.DB);
   if(!response.ok)return json({error:"CRM unavailable"},response.status);
   const {state}=await response.json(),companies=new Map(state.companies.map(c=>[c.id,c.name]));
   const tasks=state.tasks.filter(t=>!["done","completed","closed","cancelled","canceled"].includes(String(t.status||"").toLowerCase())).slice(0,100).map(t=>({id:t.id,title:t.title,company:companies.get(t.companyId)||"",notes:t.notes||""}));
   return json({companies:state.companies.length,tasks});
  }
  if(route==="/ai-proof"&&r.method==="GET")return json(await groqProofStatus(env.DB));
  if(route==="/ai-proof"&&r.method==="POST"){const b=await body(r);return b&&Object.keys(b).length===0?wrap(await groqProof(env,{fetcher:providerFetch})):json({error:"Fixed synthetic check only"},400);}
  return json({error:"Not found"},404);
 }catch{return json({error:"Cloud operation not confirmed. Please reopen before retrying."},503);}
}
