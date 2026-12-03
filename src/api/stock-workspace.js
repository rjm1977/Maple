import stateHandler,{integratedPreviewPath} from "./state.js";
import {stockScreen,stockFocusPlan} from "../stock-workspace.js";
export const workspaceId=integratedPreviewPath;
const respond=(res,status,payload)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Content-Type-Options","nosniff");return res.end(JSON.stringify(payload));};
const call=async(h,method,body)=>{let out;await h({method,body},{statusCode:200,setHeader(){},end(raw){out={status:this.statusCode,body:JSON.parse(raw)}}});return out;};
export function stockHandler(action,h=stateHandler){
 return async(req,res)=>{
  if(process.env.VERCEL_ENV!=="preview")return respond(res,404,{error:"Preview only."});
  const method=action==="foundation"?"GET":"POST";
  if(req.method!==method){res.setHeader("Allow",method);return respond(res,405,{error:"Method not allowed."});}
  if(req.headers?.["sec-fetch-site"]==="cross-site")return respond(res,403,{error:"Invalid request origin."});
  try{
   const current=await call(h,"GET");if(current.status!==200)return respond(res,current.status,current.body);
   if(action==="foundation")return respond(res,200,{workspaceId,storage:"private versioned cloud snapshot",exists:current.body.exists,version:current.body.version});
   let b=req.body;try{if(typeof b==="string"||Buffer.isBuffer(b))b=JSON.parse(String(b));}catch{return respond(res,400,{error:"Invalid JSON."});}
   if(action==="reverse"){try{return respond(res,200,stockScreen(current.body.state,b));}catch(e){return respond(res,400,{error:e.message});}}
   if(b?.workspaceId!==workspaceId||!Object.hasOwn(b||{},"version")||!Object.hasOwn(b||{},"stock"))return respond(res,400,{error:"Workspace, stock and version required."});
   if(b.version!==current.body.version)return respond(res,409,{error:"Workspace changed. Reload before saving."});
   let next;try{next=stockFocusPlan(current.body.state,b.stock);}catch(e){return respond(res,400,{error:e.message});}
   const saved=await call(h,"PUT",{state:next,version:b.version});return respond(res,saved.status,saved.status===200?{saved:true,version:saved.body.version,stock:saved.body.state.settings.stockFocus||null}:saved.body);
  }catch{return respond(res,500,{error:"Could not confirm the workspace operation."});}
 };
}
