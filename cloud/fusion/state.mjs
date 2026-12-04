import {EMPTY,MAX_RECORDS,recordCount,object,normalise,validateStateIntegrity,validateFinancialChanges} from "../../src/api/state-contract.js";

export const MAX_BYTES=1500000;
const bytes=s=>new TextEncoder().encode(s).length;
const reply=(status,body)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const read=async db=>{
 const row=await db.prepare("SELECT revision,payload FROM fusion_state WHERE id=1").first();
 if(!row)return {state:structuredClone(EMPTY),version:null,exists:false};
 const state=normalise(JSON.parse(row.payload));validateStateIntegrity(state);
 return {state,version:row.revision,exists:true};
};
export async function stateRequest(request,db){
 if(!["GET","PUT"].includes(request.method))return reply(405,{error:"Method not allowed"});
 try{
  if(request.method==="GET")return reply(200,await read(db));
  if(!request.headers.get("content-type")?.startsWith("application/json"))return reply(415,{error:"JSON required"});
  const declared=Number(request.headers.get("content-length")||0);
  if(declared>MAX_BYTES)return reply(413,{error:"State too large"});
  // Bounded streaming read prevents buffering arbitrarily large requests.
  const reader=request.body?.getReader();if(!reader)return reply(400,{error:"Missing body"});
  let size=0;const decoder=new TextDecoder(),parts=[];
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();return reply(413,{error:"State too large"});}parts.push(decoder.decode(value,{stream:true}));}
  parts.push(decoder.decode());
  let next,body;try{body=JSON.parse(parts.join(""));if(!object(body)||!object(body.state)||!Object.hasOwn(body,"version"))throw Error("State and version are required");next=normalise(body.state);validateStateIntegrity(next);}catch{return reply(400,{error:"Invalid CRM state. No records changed."});}
  const current=await read(db);
  if(body.version!==current.version)return reply(409,{error:"CRM changed. Reload before saving."});
  if(recordCount(next)>Math.max(MAX_RECORDS,recordCount(current.state)))return reply(400,{error:"CRM record limit exceeded. No records changed."});
  try{validateFinancialChanges(next,current.state);}catch{return reply(400,{error:"Invalid financial change. No records changed."});}
  const payload=JSON.stringify(next);
  if(bytes(payload)>MAX_BYTES)return reply(413,{error:"State too large for snapshot adapter; no records changed."});
  const version='"'+crypto.randomUUID()+'"',now=new Date().toISOString();
  const result=current.exists?
   await db.prepare("UPDATE fusion_state SET revision=?,payload=?,updated_at=? WHERE id=1 AND revision=?").bind(version,payload,now,current.version).run():
   await db.prepare("INSERT INTO fusion_state(id,revision,payload,updated_at) VALUES(1,?,?,?) ON CONFLICT(id) DO NOTHING").bind(version,payload,now).run();
  if(result.meta?.changes!==1)return reply(409,{error:"Another session saved first. Reload before retrying."});
  return reply(200,{state:next,version,exists:true});
 }catch{return reply(503,{error:"Cloud storage operation not confirmed. Reload before retrying."});}
}
