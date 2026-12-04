import {accountHub} from "../../src/account-hub.js";
import {stateRequest} from "./state.mjs";
import {londonDate} from "./commercial-brief.mjs";
export async function accountHubRequest(db,q,now){
 const r=await stateRequest(new Request("https://maple.internal/api/state"),db);
 if(!r.ok)return {status:503,error:"CRM unavailable"};
 const {state}=await r.json(),id=q.get("id");
 if(id!==null){if(!id||id.length>180)return {status:400,error:"Invalid account"};const hub=accountHub(state,id,londonDate(now));return hub?{status:200,hub}:{status:404,error:"Account not found"};}
 const query=(q.get("q")||"").trim().toLowerCase();if(query.length>160)return {status:400,error:"Search too long"};
 const rows=state.companies.filter(c=>String(c.name||c.companyName||"").toLowerCase().includes(query)).sort((a,b)=>String(a.name||a.companyName||"").localeCompare(String(b.name||b.companyName||"")));
 return {status:200,total:rows.length,accounts:rows.slice(0,30).map(c=>({id:c.id,name:c.name||c.companyName||"Unnamed account",type:c.recordType||c.type||"Account"}))};
}
