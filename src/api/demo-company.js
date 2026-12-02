// Synthetic workflow helper. Uses the same versioned write path as the CRM.
import stateHandler from "./state.js";
const ID="test-cwm-valley-20261202",NAME="[TEST ONLY] Cwm Valley Test Logistics Ltd";
const STAGES=["initialise","response","survey","opportunity","won","aftersales"];
const collections=["companies","contacts","sites","equipment","opportunities","tasks","activities"];
function reply(res,status,body){res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","private, no-store, max-age=0");return res.end(JSON.stringify(body));}
async function stateRequest(method,body){let response;const out={statusCode:200,setHeader(){},end(raw){response={status:this.statusCode,body:JSON.parse(raw)};}};await stateHandler({method,body},out);return response;}
function apply(state,action){
 const now=new Date().toISOString(),day=n=>{const d=new Date();d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const once=(collection,suffix,data)=>{const id=ID+"-"+suffix;let existing=state[collection].find(x=>x.id===id);if(existing){if(existing.companyId!==ID)throw Error("Demo record ID conflict");return existing;}const row={id,companyId:ID,...data,createdAt:now,owner:"FSI Test"};state[collection].push(row);return row;};
 const activity=(suffix,title,description)=>once("activities",suffix,{type:"note",title,subject:title,description,body:description});
 const task=(suffix,title,due)=>once("tasks",suffix,{title:"TEST ONLY - "+title,name:title,type:"follow-up",dueDate:day(due),status:"open",completed:false});
 let company=state.companies.find(c=>c.id===ID);
 if(company&&!String(company.name||company.companyName||"").startsWith("[TEST ONLY]"))throw Error("Demo company ID belongs to a non-test record");
 if(!company){company={id:ID,companyId:ID,name:NAME,companyName:NAME,type:"prospect",recordType:"prospect",status:"prospect",stage:"prospect",industry:"Warehousing and distribution",sector:"Logistics",source:"Synthetic workflow test",address:"Fictional Distribution Centre, Neath",postcode:"SA11 1AA",notes:"SYNTHETIC TEST RECORD ONLY. No real company or transaction.",createdAt:now,owner:"FSI Test"};state.companies.push(company);}
 const i=STAGES.indexOf(action),order=["prospect","contacted","survey","proposal","customer"];const advance=stage=>{if(order.indexOf(stage)>order.indexOf(company.stage||"prospect"))company.stage=stage;};
 once("contacts","contact",{name:"Alex Test",jobTitle:"Warehouse Operations Manager",email:"alex.test@example.invalid",isPrimary:true,notes:"Fictional contact"});
 activity("created","Synthetic prospect created","TEST ONLY: fictional prospect created.");task("intro","Make introductory call",2);
 if(i>=1){advance("contacted");activity("reply","SIMULATED CUSTOMER RESPONSE","TEST ONLY: interested in reviewing a 2.5t forklift; confirm specifications and budget.");task("discovery","Confirm fleet and operational details",3);}
 if(i>=2){advance("survey");once("sites","site",{name:"TEST ONLY warehouse",postcode:"SA11 1AA",siteType:"Warehouse",notes:"Fictional site; confirm load, lift, aisle and charging."});activity("survey","Synthetic survey recorded","TEST ONLY: survey requirements require confirmation.");task("measure","Confirm aisle, load and lift measurements",4);}
 if(i>=3){advance("proposal");once("opportunities","opp",{title:"TEST ONLY - Electric forklift review",stage:"Qualified",status:"open",value:25000,currency:"GBP",requirement:"Illustrative equipment requirement; specification and value unconfirmed.",notes:"SYNTHETIC TEST ONLY"});activity("oppact","Synthetic opportunity created","TEST ONLY: fictional opportunity.");task("quote","Prepare proposal after spec confirmation",5);}
 if(i>=4){advance("customer");Object.assign(company,{type:"customer",recordType:"customer",status:"customer",isCustomer:true});const opp=state.opportunities.find(x=>x.id===ID+"-opp");Object.assign(opp,{stage:"won",status:"won"});once("equipment","machine",{customerId:ID,name:"TEST ONLY forklift",make:"TEST",brand:"TEST",model:"TEST-2.5E",capacity:2500,serial:"TEST-ONLY",serialNumber:"TEST-ONLY",status:"sold",notes:"Fictional machine, no real sale"});activity("won","Synthetic test sale closed","TEST ONLY: fictional sale.");task("delivery","Delivery handover",7);}
 if(i>=5){task("training","Operator training review",14);task("review","30-day customer follow-up",30);activity("after","Synthetic after-sales tasks created","TEST ONLY: fictional after-sales activity.");}
 company.updatedAt=now;
 return {company,action,counts:Object.fromEntries(collections.map(k=>[k,state[k].filter(x=>k==="companies"?x.id===ID:x.companyId===ID).length]))};
}
export default async function handler(req,res){
 if(process.env.VERCEL_ENV!=="preview")return reply(res,403,{error:"Synthetic test actions are available only in Preview."});
 if(req.method!=="POST"){res.setHeader("Allow","POST");return reply(res,405,{error:"Method not allowed."});}
 let body=req.body;try{if(typeof body==="string"||Buffer.isBuffer(body))body=JSON.parse(String(body));}catch{return reply(res,400,{error:"Invalid JSON."});}
 if(!STAGES.includes(body?.action))return reply(res,400,{error:"Unknown synthetic action."});
 try{
  const current=await stateRequest("GET");if(current.status!==200)return reply(res,current.status,current.body);
  const state=structuredClone(current.body.state),result=apply(state,body.action);
  const saved=await stateRequest("PUT",{state,version:current.body.version});
  if(saved.status!==200)return reply(res,saved.status,saved.body);
  return reply(res,200,result);
 }catch(e){console.error("Synthetic test action failed:",e?.name);return reply(res,409,{error:"Synthetic test action could not be confirmed. Reload before retrying."});}
}
