import stateHandler from "./state.js";
import {searchMemory} from "../commercial-memory.js";
function reply(res,status,data){res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Content-Type-Options","nosniff");return res.end(JSON.stringify(data));}
export default async function handler(req,res){
 if(process.env.VERCEL_ENV!=="preview")return reply(res,404,{error:"Preview only."});
 if(req.method!=="GET"){res.setHeader("Allow","GET");return reply(res,405,{error:"Method not allowed."});}
 try{
  const q=typeof req.query?.q==="string"?req.query.q:"";
  if(!q.trim()||q.length>160)return reply(res,400,{error:"Enter a search of 1–160 characters."});
  let stateResult;await stateHandler({method:"GET"},{statusCode:200,setHeader(){},end(raw){stateResult={status:this.statusCode,body:JSON.parse(raw)};}});
  if(stateResult.status!==200)return reply(res,stateResult.status,stateResult.body);
  const {state,version,exists}=stateResult.body;
  const companyId=typeof req.query?.companyId==="string"?req.query.companyId:"",siteId=typeof req.query?.siteId==="string"?req.query.siteId:"";
  if(companyId&&!state.companies.some(c=>c.id===companyId)||siteId&&(!companyId||!state.sites.some(s=>s.id===siteId&&s.companyId===companyId)))return reply(res,400,{error:"Choose a valid company and depot."});
  const offset=Number(req.query?.offset||0);
  const result=searchMemory(state,q,{companyId,siteId,offset,limit:25});
  return reply(res,200,{...result,version,exists});
 }catch{return reply(res,500,{error:"Commercial memory could not be read. No records were changed."});}
}
