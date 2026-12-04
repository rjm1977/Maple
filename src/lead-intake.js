import {identityIndex,protectResearchTask} from "./maple-identity.js";
// Manual commercial discovery: website company notifications and first-hand estate observations.
import {validDate,closedTask} from "./intelligence.js";
export const leadSources=Object.freeze({website:"Website visitor notification",field:"Industrial estate walk"});
const clean=(s,n)=>typeof s==="string"?s.trim().slice(0,n):"";
const key=s=>clean(s,180).toLowerCase().replace(/\b(?:limited|ltd|plc|llp)\b/g,"").replace(/[^a-z0-9]/g,"");
export function leadMatches(state,name){return identityIndex(state.companies).lookup(name).all;}
export function planLeadIntake(state,input,{today,now,makeId}){
 const source=Object.hasOwn(leadSources,input.source)?leadSources[input.source]:null,name=clean(input.name,180),location=clean(input.location,250),note=clean(input.note,2000),due=input.due;
 if(!source||!key(name)||!validDate(today)||!validDate(due)||due<today)throw Error("Enter a business name, source and current or future follow-up date.");
 const matches=leadMatches(state,name),records=[];let c;
 if(input.choice==="new"){if(matches.length)throw Error("Choose an existing matching account.");c={id:makeId(),name,companyName:name,recordType:"prospect",type:"prospect",status:"prospect",source,originRole:"unknown",originConfirmed:false,createdAt:now,updatedAt:now};records.push(["companies",c]);}
 else {c=identityIndex(state.companies).lookup(name).eligible.find(c=>c.id===input.choice);if(!c)throw Error("Choose a matching account.");}
 const title=input.source==="website"?"Website visitor follow-up":"Estate walk follow-up",label=c.name||c.companyName;
 const evidence=source+(location?" · "+location:"")+(note?" · "+note:"")+" · User-reported; equipment requirement not established.";
 if(state.activities.some(a=>a.companyId===c.id&&a.leadIntakeSource===input.source&&a.observedDate===today&&a.notes===evidence))throw Error("This observation is already recorded today.");
 const aid=makeId(),existing=state.tasks.find(t=>t.companyId===c.id&&t.leadIntakeSource===input.source&&!closedTask(t));
 records.push(["activities",{id:aid,companyId:c.id,companyName:label,type:"note",title:source,notes:evidence,description:evidence,source,leadIntakeSource:input.source,observedDate:today,createdAt:now}]);
 if(!existing)records.push(["tasks",protectResearchTask(state,{id:makeId(),companyId:c.id,companyName:label,sourceActivityId:aid,leadIntakeSource:input.source,title,type:"call",status:"open",dueDate:due,createdAt:now,notes:input.source==="website"?"Verify company identity and relevant business contact. A website visit alone does not establish interest or consent.":"Check the observed premises and responsible business contact. Confirm whether materials handling is relevant."})]);
 return {records,companyId:c.id,existingTask:existing?.id||""};
}
