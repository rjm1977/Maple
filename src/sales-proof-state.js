// Synthetic records only. Existing CRM field names let Company 360 use its real coverage logic.
import {validDate} from "./intelligence.js";
export const mainKey="fsi-sales-radar-proof-v2",draftKey=mainKey+":draft";
export const ids={company:"proof-cwm",swansea:"proof-swansea",neath:"proof-neath",deal:"proof-hire",buyer:"proof-beth",quote:"CVL-HIRE-002"};
export const exampleDate=(date,n=0)=>{const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const todayKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
export function makeExample(today=todayKey()){
 const {company,swansea,neath,deal,buyer,quote}=ids,issued=exampleDate(today,-5),ends=exampleDate(today,42);
 return {schemaVersion:6,revision:0,anchorDate:today,companies:[{id:company,name:"Cwm Valley Logistics",recordType:"customer",town:"Neath",industry:"Warehousing and distribution"}],
 sites:[{id:neath,companyId:company,name:"Neath main depot",town:"Neath",lat:51.66,lng:-3.80,serviceCoverage:{care:{status:"supplied",note:"We service the depot’s two trucks. Thorough Examinations not confirmed.",checkedAt:issued}}},
 {id:swansea,companyId:company,name:"Swansea warehouse",town:"Swansea",lat:51.62,lng:-3.93,serviceCoverage:{hire:{status:"external",note:"Beth confirmed the existing hire agreement end date.",supplier:"Example Rival Hire",contactId:buyer,reviewDate:ends,dateKind:"agreement-end",activityId:"proof-renewal",checkedAt:issued},care:{status:"external",note:"Servicing is handled by the existing supplier.",checkedAt:issued}}}],
 contacts:[{id:buyer,companyId:company,siteId:swansea,name:"Beth Example",jobTitle:"Hire buyer",phone:"01632 960042",isPrimary:true}],
 equipment:[{id:"proof-fork-1",companyId:company,siteId:neath,model:"Electric counterbalance"},{id:"proof-fork-2",companyId:company,siteId:neath,model:"Electric stacker"},{id:"proof-fork-3",companyId:company,siteId:swansea,model:"Lithium counterbalance"}],
 opportunities:[{id:deal,companyId:company,siteId:swansea,title:"2.5T lithium hire renewal",kind:"Contract hire",commercialCategory:"Hire",stage:"Quoted",status:"open",quotedAt:issued,quotedValue:115.5,priceBasis:"Per week",quantity:1,quoteReference:quote}],
 tasks:[{id:"proof-chase-1",companyId:company,siteId:swansea,opportunityId:deal,title:"Ask Beth who is deciding the hire renewal",type:"call",dueDate:today,status:"open"}],
 activities:[{id:"proof-renewal",companyId:company,siteId:swansea,opportunityId:deal,contactId:buyer,type:"call",title:"Renewal date confirmed",notes:"Beth confirmed the fictional hire agreement ends "+ends+".",createdAt:issued+"T10:00:00Z"}],
 // An issued snapshot does not change when someone updates the opportunity. No email is simulated as sent by this application.
 quoteVersions:[{id:quote,version:2,companyId:company,siteId:swansea,opportunityId:deal,contactId:buyer,issuedAt:issued,issuedStatus:"fictional-issued",quantity:1,amount:115.5,priceBasis:"Per week",title:"2.5T lithium counterbalance · contract hire",term:"60 months",tax:"Excludes VAT",scope:"One lithium truck, 4.7 m lift, with fork positioner.",terms:"Delivery timing and final specification subject to confirmation. Operator training quoted separately."}],
 settings:{}};
}
const liveStage=o=>["quoted","negotiation"].includes(String(o.stage||"").toLowerCase());
const open=t=>t.status==="open";
export const snapshot=(state,id)=>state.quoteVersions.find(q=>q.id===id&&q.issuedStatus==="fictional-issued");
export const linkedTask=(state,quote)=>state.tasks.filter(t=>open(t)&&t.companyId===quote.companyId&&t.siteId===quote.siteId&&t.opportunityId===quote.opportunityId).sort((a,b)=>a.dueDate.localeCompare(b.dueDate))[0]||null;
export function proofQuotes(state,lane="live-quotes",today=todayKey()){
 return state.quoteVersions.filter(q=>q.issuedStatus==="fictional-issued"&&state.opportunities.some(o=>o.id===q.opportunityId&&o.companyId===q.companyId&&o.siteId===q.siteId&&liveStage(o)))
 .filter(q=>{if(lane==="live-quotes")return true;const task=linkedTask(state,q);return !!task&&(lane==="quotes-to-chase"?task.dueDate<=today:task.dueDate===today);});
}
export function applyQuoteOutcome(state,quoteId,draft,today=todayKey()){
 const q=snapshot(state,quoteId),note=String(draft.note||"").trim(),title=String(draft.action||"").trim(),date=String(draft.date||""),id=draft.id;
 if(!q||!proofQuotes(state).some(o=>o.id===q.id)||typeof id!=="string"||!/^[-a-zA-Z0-9]{12,80}$/.test(id))throw Error("This quote or outcome is no longer available.");
 if(state.activities.some(a=>a.id===id&&a.opportunityId===q.opportunityId))return state;
 if(!note||note.length>1000||!title||title.length>140||!validDate(date)||date<today)throw Error("Enter an outcome, a next action and a due date from today onwards.");
 const result=["connected","no-answer","voicemail","callback"].includes(draft.result)?draft.result:"";
 const prev=linkedTask(state,q),next=structuredClone(state),now=new Date().toISOString();
 if(prev){const old=next.tasks.find(t=>t.id===prev.id);Object.assign(old,{status:"completed",completedAt:now,outcomeActivityId:id});}
 next.activities.unshift({id,companyId:q.companyId,siteId:q.siteId,opportunityId:q.opportunityId,quoteId:q.id,contactId:q.contactId,type:"call",outcome:result,title:"Quote outcome recorded",notes:note,description:note,createdAt:now,completedTaskId:prev?.id||""});
 next.tasks.unshift({id:id+"-next",companyId:q.companyId,siteId:q.siteId,opportunityId:q.opportunityId,quoteId:q.id,sourceActivityId:id,status:"open",type:"follow-up",title,dueDate:date});
 next.revision++;return next;
}
export function saveExample(storage,previous,next){
 const memory=storage.getItem(mainKey);
 if(memory&&JSON.parse(memory).revision!==previous.revision)throw Error("The example changed. Reload before saving.");
 storage.setItem(mainKey,JSON.stringify(next));return next;
}

export const enquiryKind="New enquiry";
export function proofEnquiries(state){
 return state.opportunities.filter(r=>r.companyId===ids.company&&r.source==="Radar proof enquiry"&&r.status==="open");
}
export function applyEnquiry(state,draft,today=todayKey()){
 const id=draft.id,siteId=String(draft.siteId||""),title=String(draft.title||"").trim(),note=String(draft.note||"").trim(),date=String(draft.date||"");
 const site=state.sites.find(x=>x.companyId===ids.company&&x.id===siteId);
 if(typeof id!=="string"||!/^[-a-zA-Z0-9]{12,80}$/.test(id)||!site||!title||title.length>140||!note||note.length>1000||!validDate(date)||date<today)throw Error("Enter the enquiry, a saved depot, a note and a due date from today onwards.");
 if(state.activities.some(a=>a.id===id&&a.type==="enquiry"&&a.companyId===ids.company))return state;
 if(state.activities.some(a=>a.id===id))throw Error("This enquiry ID is already used.");
 const next=structuredClone(state),now=new Date().toISOString(),opportunityId=id+"-deal";
 const linked={companyId:ids.company,companyName:"Cwm Valley Logistics",siteId,opportunityId,createdAt:now};
 next.opportunities.unshift({id:opportunityId,companyId:ids.company,siteId,title,notes:note,stage:"Prospecting",status:"open",kind:"Other",source:"Radar proof enquiry",createdAt:now});
 next.activities.unshift({id,...linked,title,type:"enquiry",description:note,notes:note,source:"Radar proof enquiry"});
 next.tasks.unshift({id:id+"-next",...linked,sourceActivityId:id,title:"Review enquiry: "+title,type:"follow-up",dueDate:date,status:"open"});
 next.revision++;return next;
}

export function make360Example(today=todayKey()){
 const s=makeExample(today),y=exampleDate(today,-1);
 s.contacts.push({id:"proof-morgan",companyId:ids.company,siteId:ids.neath,name:"Morgan Example",jobTitle:"Depot supervisor"});
 s.opportunities[0].blocker="Decision maker not confirmed";
 s.opportunities.push({id:"proof-care-prospect",companyId:ids.company,siteId:ids.neath,title:"Thorough Examination enquiry",stage:"Prospecting",status:"open",kind:"Service",blocker:"Examination provider and due date unknown"});
 s.activities.unshift({id:"proof-prospect-intro",companyId:ids.company,siteId:ids.neath,opportunityId:"proof-care-prospect",contactId:"proof-morgan",type:"call",title:"Service conversation",notes:"Morgan asked whether we can also arrange Thorough Examinations for the two trucks. No dates or current provider confirmed.",createdAt:y+"T11:00:00Z"});
 s.tasks.push({id:"proof-prospect-next",companyId:ids.company,siteId:ids.neath,opportunityId:"proof-care-prospect",title:"Ask Morgan who handles examinations and when they are due",dueDate:today,status:"open",type:"call"});
 return s;
}

export function applySalesConversation(state,draft,today=todayKey()){
 const {id,siteId}=draft;
 const note=String(draft.note||"").trim(), action=String(draft.action||"").trim(), blocker=String(draft.blocker||"").trim(), date=String(draft.date||"");
 if(![ids.swansea,ids.neath].includes(siteId)||typeof id!=="string"||!/^[-a-zA-Z0-9]{12,80}$/.test(id)||!note||note.length>1000||!action||action.length>140||blocker.length>230||!validDate(date)||date<today)throw Error("Enter a note, next action and valid date from today.");
 const dealId=siteId===ids.swansea?ids.deal:"proof-care-prospect";
 const deal=state.opportunities.find(o=>o.id===dealId&&o.siteId===siteId&&o.status==="open");
 if(!deal||state.activities.some(a=>a.id===id))throw Error("This sales update is no longer available.");
 const next=structuredClone(state),now=new Date().toISOString();
 const link={companyId:ids.company,siteId,opportunityId:deal.id,...(siteId===ids.swansea?{quoteId:ids.quote,contactId:ids.buyer}:{contactId:"proof-morgan"})};
 const previous=next.tasks.find(t=>t.siteId===siteId&&t.opportunityId===deal.id&&t.status==="open");
 if(previous)Object.assign(previous,{status:"completed",completedAt:now,outcomeActivityId:id});
 next.activities.unshift({...link,id,type:"sales-conversation",title:"Conversation recorded",notes:note,createdAt:now});
 next.tasks.unshift({...link,id:id+"-next",sourceActivityId:id,title:action,dueDate:date,status:"open",type:"follow-up"});
 if(blocker)next.opportunities.find(o=>o.id===deal.id).blocker=blocker;
 next.revision++;return next;
}
