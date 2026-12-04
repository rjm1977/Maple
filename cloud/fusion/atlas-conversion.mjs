// Explicit one-click research-to-CRM conversion. No email, calls or fabricated contact facts.
import {stateRequest} from "./state.mjs";
const number=/^[A-Z0-9]{8}$/;
const url=id=>"https://find-and-update.company-information.service.gov.uk/company/"+id;
const fail=(status,error)=>({status,error});
export async function convertAtlas(db,input,now=()=>new Date(),readSaved=(db,id)=>db.prepare("SELECT name,district,sic_codes,source_date,snapshot FROM atlas_field_memory WHERE company_number=? AND decision='saved'").bind(id).first()){
 const id=input?.companyNumber;
 if(typeof id!=="string"||!number.test(id))return fail(400,"Choose a saved Atlas company.");
 // Read only the saved evidence, never trust company fields supplied by the caller.
 const saved=await readSaved(db,id);
 if(!saved)return fail(404,"Save the prospect first.");
 const current=await stateRequest(new Request("https://maple.internal/api/state"),db);
 if(!current.ok)return fail(current.status,"CRM unavailable; no conversion confirmed.");
 const {state,version}=await current.json();
 const prior=state.companies.find(c=>c.companiesHouseNumber===id);
 const existingEvidence=state.activities.find(a=>a.atlasCompanyNumber===id);
 if(existingEvidence&&prior&&existingEvidence.companyId===prior.id)return {status:200,companyId:prior.id,alreadyConverted:true};
 const companyId=prior?.id??"atlas-"+id,evidenceId="atlas-evidence-"+id,taskId="atlas-task-"+id;
 if(!prior){
  state.companies.push({id:companyId,name:saved.name,companiesHouseNumber:id,recordType:"Prospect",source:"Companies House",registeredOfficeDistrict:saved.district,registeredOfficeVerified:false,sicCodes:JSON.parse(saved.sic_codes),notes:"Registered-office district only. Confirm trading premises and contact details."});
 }
 if(!existingEvidence){
  state.activities.push({id:evidenceId,companyId,atlasCompanyNumber:id,sourceUrl:url(id),type:"Research",title:"Atlas industrial prospect",notes:"Companies House snapshot "+saved.source_date+"; legal identity and SIC, not buying intent.",createdAt:now().toISOString()});
  state.tasks.push({id:taskId,companyId,atlasCompanyNumber:id,sourceActivityId:evidenceId,title:"Verify trading site and arrange first conversation",status:"Open",type:"Research",notes:"Check public business contact information; no visit or call booked."});
 }else return fail(409,"Existing Atlas evidence requires reconciliation. No records changed.");
 const request=new Request("https://maple.internal/api/state",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({state,version})});
 const response=await stateRequest(request,db);
 if(!response.ok)return fail(response.status,"CRM conversion not confirmed. Reload and retry; no partial record was written.");
 return {status:200,companyId,alreadyConverted:false};
}
