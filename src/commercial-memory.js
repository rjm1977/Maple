// Connected commercial memory: a derived, read-only index of canonical CRM records.
// No additional persisted copies, embeddings, subscriptions or third-party search.
import {closedTask,closedDeal,validSite,compatibleScope,knownEstimate,recordedEstimate,moneyAmount,quotedAmount,quotationBasis,financialMeaning} from "./intelligence.js";
const clean=v=>typeof v==="string"?v.trim():typeof v==="number"&&Number.isFinite(v)?String(v):"";
const norm=v=>clean(v).normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();
const words=v=>norm(v).match(/[\p{L}\p{N}]+/gu)||[];
const TYPES={
 companies:{label:"Account",fields:["name","companyName","town","location","postcode","address","website","industry","sector","notes","source","recordType"]},
 contacts:{label:"Contact",fields:["name","jobTitle","email","phone","notes","buyingRole"]},
 sites:{label:"Depot",fields:["name","town","postcode","address","notes","siteType"]},
 equipment:{label:"Fleet",fields:["make","brand","model","serial","serialNumber","power","capacity","capacityKg","liftHeight","incumbentSupplier","supplierRelationship","notes","status","contractEndDate","serviceDueDate","trainingReviewDate"]},
 opportunities:{label:"Opportunity",fields:["title","name","stage","kind","model","requirement","notes","surveyNotes","competitor","blocker","priceBasis","nextAction","quotedAt","expectedCloseDate","term","customerTerms","deliveryTime","evidence"]},
 tasks:{label:"Commitment",fields:["title","type","category","notes","status","dueDate","location","evidence"]},
 activities:{label:"Conversation / evidence",fields:["title","subject","type","outcome","notes","description","commercialClue","signalType","observedDate","createdAt","body"]}
};
const identifiers=new Set(["postcode","serial","serialNumber","phone"]);
const compact=v=>norm(v).replace(/[^\p{L}\p{N}]/gu,"");
const tokensForField=f=>[...words(f.value),...(identifiers.has(f.key)&&compact(f.value)?[compact(f.value)]:[])];
const recordedAmount=moneyAmount;
const STOP=new Set(["a","an","the","of","for","to","and","with","in","at","on","is","my","our","me","show","find","about"]);
const titleOf=(r,k)=>clean(r.title||r.name||r.companyName||r.subject||(k==="equipment"?[r.make||r.brand,r.model].map(clean).filter(Boolean).join(" "):""))||TYPES[k].label;
const snippet=(v,terms)=>{const s=clean(v);if(s.length<=340)return s;const pos=terms.map(t=>norm(s).indexOf(t)).filter(i=>i>=0).sort((a,b)=>a-b)[0]??0;const start=Math.max(0,pos-75),end=Math.min(s.length,start+340);return (start?"…":"")+s.slice(start,end)+(end<s.length?"…":"");};
export function memoryIndex(state){
 const companies=new Map(state.companies.map(r=>[r.id,r])),sites=new Map(state.sites.map(r=>[r.id,r])),deals=new Map(state.opportunities.map(r=>[r.id,r])),rows=[];
 for(const [collection,config] of Object.entries(TYPES)){
  for(const r of state[collection]||[]){
   const companyId=collection==="companies"?r.id:r.companyId,c=companies.get(companyId);
   if(!c)continue; // Unlinked personal tasks stay in My Work, not an invented account.
   const linkedDeal=(collection==="tasks"||collection==="activities")&&r.opportunityId?deals.get(r.opportunityId):null;
   const hasDealLink=Boolean((collection==="tasks"||collection==="activities")&&r.opportunityId);
   const dealValid=!hasDealLink||linkedDeal?.companyId===companyId&&compatibleScope(state,companyId,r.siteId,linkedDeal.siteId);
   const siteId=collection==="sites"?r.id:r.siteId||(dealValid?linkedDeal?.siteId:"")||"";
   const valid=dealValid&&validSite(state,companyId,siteId);
   const site=valid?sites.get(siteId):null;
   const companyName=clean(c.name||c.companyName)||"Unnamed account",siteName=clean(site?.name);
   const fields=config.fields.map(key=>({key,value:clean(r[key])})).filter(f=>f.value);
   if(collection==="opportunities"){
    const value=closedDeal(r)?recordedEstimate(r):knownEstimate(r);
    if(value!==null&&(value>0||r.estimateKnown===true))fields.push({key:closedDeal(r)?"historical recorded value":"estimate",value:String(value)});
    const quoted=quotedAmount(r);if(quoted!==null)fields.push({key:"recorded quotation amount ("+(quotationBasis(r)||"basis unconfirmed")+")",value:String(quoted)});const f=financialMeaning(r);if(f.bookedTotal!==null)fields.push({key:"confirmed booked total",value:String(f.bookedTotal)});if(f.realisedGp!==null)fields.push({key:"realised gross profit",value:String(f.realisedGp)});
    for(const key of ["capacityKg","liftMm","maxWidthMm","power","application","attachments"]){const v=clean(r.requirementSpec?.[key]);if(v)fields.push({key:"requirement."+key,value:v});}
   }
   const title=titleOf(r,collection),own=fields.map(f=>f.value).join(" "),context=[companyName,siteName,c.town,c.industry,c.sector].map(clean).join(" ");
   rows.push({key:collection+":"+r.id,collection,recordId:r.id,companyId,companyName,siteId:valid?siteId:"",siteName,scopeIssue:!valid,title,label:config.label,
    closed:collection==="tasks"?closedTask(r):collection==="opportunities"?closedDeal(r):false,fields,ownWords:new Set(fields.flatMap(tokensForField)),allWords:new Set([...fields.flatMap(tokensForField),...words(context)]),titleWords:new Set(words(title)),ownText:norm(own)});
  }
 }
 return rows;
}
export function searchMemory(state,query,options={}){
 const q=clean(query),terms=[...new Set(words(q).filter(w=>!STOP.has(w)))];
 if(q.length>160)return {query:q.slice(0,160),scanned:0,total:0,results:[],error:"Search must be at most 160 characters."};
 const index=memoryIndex(state);
 const scope=index.filter(r=>(!options.companyId||r.companyId===options.companyId)&&(!options.siteId||r.siteId===options.siteId)&&(!options.collection||r.collection===options.collection)&&(!options.openOnly||!r.closed));
 if(!terms.length)return {query:q,scanned:scope.length,total:0,results:[]};
 const matching=scope.flatMap(r=>{
  // All non-stop words must be present on the record or its own linked company/depot.
  if(!terms.every(t=>r.allWords.has(t)))return [];
  const ownMatches=terms.filter(t=>r.ownWords.has(t)).length;
  if(!ownMatches)return []; // Never fan out a company-only match into unrelated child records.
  const phrase=terms.join(" "),score=ownMatches*4+terms.filter(t=>r.titleWords.has(t)).length*3+(r.ownText.includes(phrase)?6:0);
  const matches=r.fields.map(f=>({...f,n:terms.filter(t=>tokensForField(f).includes(t)).length})).filter(f=>f.n).sort((a,b)=>b.n-a.n);
  return [{...r,score,extract:matches.slice(0,2).map(f=>f.key+": "+snippet(f.value,terms)).join(" · ")}];
 });
 matching.sort((a,b)=>b.score-a.score||a.companyName.localeCompare(b.companyName)||a.key.localeCompare(b.key));
 const limit=Number.isInteger(options.limit)?Math.max(1,Math.min(50,options.limit)):25;
 const offset=Number.isInteger(options.offset)?Math.max(0,options.offset):0;
 return {query:q,scanned:scope.length,total:matching.length,results:matching.slice(offset,offset+limit).map(({fields,ownWords,allWords,titleWords,ownText,...r})=>r)};
}
export function accountMemory(state,companyId,siteId=""){
 const c=state.companies.find(x=>x.id===companyId);
 if(!c||siteId&&!validSite(state,companyId,siteId))return null;
 const rows=memoryIndex(state).filter(r=>r.companyId===companyId&&(!siteId||r.siteId===siteId));
 const counts=Object.fromEntries(Object.keys(TYPES).map(k=>[k,rows.filter(r=>r.collection===k).length]));
 return {companyId,siteId,counts,openTasks:rows.filter(r=>r.collection==="tasks"&&!r.closed).length,openDeals:rows.filter(r=>r.collection==="opportunities"&&!r.closed).length,scopeIssues:rows.filter(r=>r.scopeIssue).length};
}
