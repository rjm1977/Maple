// Read-only commercial question engine. All counts and amounts are computed from CRM records.
// The optional model chooses a supported report; it never computes financial figures or invents record IDs.
import {dailyPlan} from "./daily-plan.js";
import {memoryIndex,searchMemory} from "./commercial-memory.js";
import {closedDeal,closedTask,knownEstimate,validDate,compatibleScope,validSite,activeEquipment,historyDate,validRecordScope,isCustomerInteraction,portfolioFinance,salesEstimate,quotedAmount,quotationBasis,moneyAmount} from "./intelligence.js";
export const reportTypes=["today","quotes","pipeline","target","renewals","service","training","dormant","stock","search"];
const clean=v=>typeof v==="string"?v.trim():"";
const lower=v=>clean(v).toLowerCase();
const days=(a,b)=>validDate(a)&&validDate(b)?Math.round((Date.parse(b)-Date.parse(a))/86400000):null;
const currency=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:2}).format(n);
const validDeal=(s,o)=>s.companies.some(c=>c.id===o.companyId)&&validSite(s,o.companyId,o.siteId);
const closed=closedDeal;
const amount=knownEstimate;
const basis=o=>quotationBasis(o)||"Unspecified basis";
export function unsupportedQuestion(question){
 const s=lower(question);
 // Do not let the classifier silently turn an unsupported filtered, predictive or write request into a different report.
 return /\b(?:send|delete|remove|create|update|change|book|cancel|mark|edit|export|ignore|override|forecast|predict|probability|weighted|profit|margin|last year|last month|this year|next year|last week|next week|tomorrow|yesterday|between|before|after|excluding|except|only|per month|per year|how likely)\b/.test(s)||/\b(?:within|next|past|last|over|under)\s+\d+\s*(?:days?|weeks?|months?|years?)\b/.test(s);
}
export function parseQuestion(question){
 const q=clean(question).slice(0,300),s=q.toLowerCase();
 if(!q||unsupportedQuestion(q))return null;
 if(/\b(?:send|delete|remove|create|update|change|book|cancel|mark|edit|export)\b/.test(s)&&!/\b(?:what|which|who|how|show|find|list|where)\b/.test(s))return null;
 // Rules only when the intent is unambiguous. More complex questions may be classified by the AI.
 const target=s.match(/£\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m)?\b/);
 if(target&&/\b(?:sales|revenue|generate|target|reach|worth)\b/.test(s)&&!/\b(?:won|closed|last year|profit|margin|probability)\b/.test(s)){
  const v=Number(target[1].replace(/,/g,""))*(target[2]==="k"?1000:target[2]==="m"?1000000:1);
  if(v>0&&v<=1e9)return {type:"target",target:v};
 }
 if(/^(?:what|which|who|show|list|find|how|where|give|my|today|overdue|outstanding|pipeline|renewals|stock|service|training|dormant)\b/.test(s)){
  if(/\b(?:today|overdue)\b/.test(s)&&/\b(?:actions?|tasks?|commitments?|priorities|do|call|work)\b/.test(s))return {type:"today"};
  if(/\b(?:outstanding|stale|unanswered|chase|follow.up|open|awaiting)\b/.test(s)&&/\b(?:quotes?|quotations?)\b/.test(s)&&!/\b(?:won|lost|last year)\b/.test(s))return {type:"quotes"};
  if(/\b(?:open|current|total|value|worth|overview)\b/.test(s)&&/\bpipeline\b/.test(s)&&!/\b(?:profit|margin|weighted|forecast|won|last)\b/.test(s))return {type:"pipeline"};
  if(/\b(?:renewals?|expir(?:ing|y|es))\b/.test(s)&&!/\b(?:last year|next year|over 90|six months)\b/.test(s))return {type:"renewals"};
  if(/\b(?:service|servicing|maintenance)\b/.test(s)&&/\b(?:due|overdue|opportunities|review|customers|accounts)\b/.test(s))return {type:"service"};
  if(/\btraining\b/.test(s)&&/\b(?:due|overdue|review|customers|accounts)\b/.test(s))return {type:"training"};
  if(/\b(?:dormant|neglected|reconnect|inactive)\b/.test(s))return {type:"dormant"};
  if(/\bstock\b/.test(s)&&/\b(?:match|matches|fit|focus|requirements)\b/.test(s))return {type:"stock"};
 }
 const lookup=q.match(/^(?:find|search(?: for)?|look up)\s+(.+)$/i);
 if(lookup)return {type:"search",query:lookup[1].trim()};
 return null;
}
export function validReport(raw){
 if(!raw||!reportTypes.includes(raw.type))return null;
 if(raw.type==="target")return typeof raw.target==="number"&&Number.isFinite(raw.target)&&raw.target>0&&raw.target<=1e9&&moneyAmount(raw.target)!==null?{type:"target",target:raw.target}:null;
 if(raw.type==="search"){const q=clean(raw.query);return q&&q.length<=160?{type:"search",query:q}:null;}
 return {type:raw.type};
}
export function businessReport(state,raw,today){
 const plan=validReport(raw);if(!plan||!validDate(today))throw Error("Choose a supported report and valid date.");
 const index=memoryIndex(state).filter(r=>!r.scopeIssue),byKey=new Map(index.map(r=>[r.key,r])),companyMap=new Map(state.companies.map(c=>[c.id,c]));
 const make=(key,reason,extra={})=>{const r=byKey.get(key);return r?{key,companyId:r.companyId,companyName:r.companyName,siteName:r.siteName,title:r.title,label:r.label,reason,...extra}:null;};
 const unique=rows=>[...new Map(rows.filter(Boolean).map(r=>[r.key,r])).values()];
 const open=state.opportunities.filter(o=>validDeal(state,o)&&!closed(o));
 
 const order=(a,b)=>(b.value??-1)-(a.value??-1)||a.key.localeCompare(b.key);
 const dealRow=o=>make("opportunities:"+o.id,(o.stage||"Open")+" · "+(amount(o)===null?"Value unknown":currency(amount(o))+" recorded estimate"),{value:amount(o),basis:basis(o),quotedAmount:quotedAmount(o),salesEstimate:salesEstimate(o)});
 const result={type:plan.type,today,heading:"",summary:"",notes:[],rows:[],total:0,metrics:null};
 if(plan.type==="pipeline"||plan.type==="target"||plan.type==="quotes"){
  let deals=open;
  if(plan.type==="quotes")deals=deals.filter(o=>["quoted","negotiation"].includes(lower(o.stage)));
  const rows=deals.map(o=>{
   const r=dealRow(o);if(!r)return null;
   if(plan.type==="quotes"){
    const age=days(o.quotedAt,today),follow=state.tasks.filter(t=>t.companyId===o.companyId&&t.opportunityId===o.id&&!closedTask(t)&&compatibleScope(state,o.companyId,t.siteId,o.siteId)&&validDate(t.dueDate)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate))[0];
    r.reason+=" · "+(age===null||age<0?"Quote date needs confirmation":age+" days since quotation")+(follow?" · Follow-up "+follow.dueDate:" · No dated linked follow-up");
    r.age=age!==null&&age>=0?age:null;
   }return r;
  }).filter(Boolean);
  rows.sort(plan.type==="quotes"?(a,b)=>(b.age??-1)-(a.age??-1)||order(a,b):order);
  const finance=portfolioFinance(deals.filter(o=>rows.some(r=>r.key==="opportunities:"+o.id)));result.metrics=finance;result.total=rows.length;
  if(plan.type==="target"){
   const chosen=[];let pence=0;for(const r of rows){if(r.salesEstimate===null||r.salesEstimate<=0)continue;chosen.push(r);pence+=Math.round(r.salesEstimate*100);if(pence>=Math.round(plan.target*100))break;}
   result.rows=chosen;result.heading="Open opportunities against your target";result.metrics={...finance,target:plan.target,selectedValue:pence/100,shortfall:Math.max(0,Math.round(plan.target*100)-pence)/100};
   result.summary=chosen.length+" recorded one-off truck sale opportunities total "+currency(pence/100)+" against a "+currency(plan.target)+" target.";
   result.notes.push("Largest recorded one-off truck sale estimates first, not a prediction of win likelihood. Hire, other services and unclassified opportunities are excluded from the target shortlist. Do not treat this as confirmed sales revenue.");
  }else{result.rows=rows;result.heading=plan.type==="quotes"?"Outstanding quotations":"Open pipeline";result.summary=rows.length+" recorded open "+(plan.type==="quotes"?"quoted or negotiating deals":"opportunities")+". Known estimated total: "+(finance.estimatedTotal.value===null?"unknown":currency(finance.estimatedTotal.value))+"; "+finance.estimatedTotal.unknown+" values unknown. Quoted amounts and rates are separate.";}
  result.notes.push("Estimated totals are the recorded whole-opportunity values, not quoted rates, booked revenue or forecasts. Quote rates are grouped separately; unclassified rates are not added. Unknown values are excluded.");
 }else if(plan.type==="today"||plan.type==="stock"){
  const daily=dailyPlan(state,today),rows=plan.type==="today"?daily.now:[...daily.next.filter(r=>r.signalId?.startsWith("stock:")),...[...daily.now,...daily.later].flatMap(t=>(t.hints||[]).filter(h=>h.id?.startsWith("stock:")).map(h=>({...h,signalId:h.id})))];
  result.rows=unique(rows.map(r=>r.kind==="task"?make("tasks:"+r.taskId,r.reason):r.opportunityId?make("opportunities:"+r.opportunityId,r.reason):null));
  result.heading=plan.type==="today"?"Today and overdue commitments":"Saved stock focus";result.total=result.rows.length;result.summary=result.total+" linked commercial "+(plan.type==="today"?"commitments":"stock-fit recommendations")+".";
  if(plan.type==="today"){const excluded=daily.now.length-result.rows.length;result.notes.push(excluded+" other commitments (personal or requiring relationship review) remain in My Work.");}else result.notes.push("Screening only, not technical approval. Matches linked to an existing task may appear as task evidence in My Work.");
 }else if(["renewals","service","training"].includes(plan.type)){
  const [field,window]=({renewals:["contractEndDate",90],service:["serviceDueDate",30],training:["trainingReviewDate",30]})[plan.type];
  result.rows=state.equipment.filter(e=>companyMap.has(e.companyId)&&validRecordScope(state,e)&&activeEquipment(e)).flatMap(e=>{
   const delta=days(today,e[field]);if(delta===null||delta>window)return [];
   return [make("equipment:"+e.id,"Recorded "+field+": "+e[field]+(delta<0?" · overdue":" · "+delta+" days away"),{date:e[field]})];
  }).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date)||a.key.localeCompare(b.key));
  result.heading=({renewals:"Contract renewals",service:"Service reviews",training:"Training reviews"})[plan.type];result.total=result.rows.length;result.summary=result.total+" recorded equipment dates overdue or within "+window+" days.";result.notes.push("Missing dates cannot be inferred. These are review prompts, not confirmed demand or completed bookings.");
 }else if(plan.type==="dormant"){
  const latest=new Map();for(const a of state.activities){if(!isCustomerInteraction(a)||!validRecordScope(state,a))continue;const d=historyDate(a.createdAt);if(validDate(d)&&d<=today&&d>(latest.get(a.companyId)||""))latest.set(a.companyId,d);}
  result.rows=state.companies.filter(c=>lower(c.recordType||c.type)==="customer").flatMap(c=>{const d=latest.get(c.id),age=days(d,today);return age===null||age>=90?[make("companies:"+c.id,age===null?"No dated interaction recorded":age+" days since recorded interaction",{date:d||""})]:[];}).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date)||a.key.localeCompare(b.key));
  result.heading="Customer relationship review";result.total=result.rows.length;result.summary=result.total+" customers with no recorded interaction or at least 90 days since one.";result.notes.push("Missing history is not proof a customer has been neglected.");
 }else{
  const matches=searchMemory(state,plan.query,{limit:50}),rows=[];for(let offset=0;offset<matches.total;offset+=50){const page=offset===0?matches:searchMemory(state,plan.query,{limit:50,offset});for(const r of page.results)if(!r.scopeIssue)rows.push(make(r.key,r.extract));}
  result.rows=rows.filter(Boolean);result.heading="Recorded evidence";result.total=result.rows.length;result.summary=result.total+" matching recorded sources.";result.notes.push("Keyword evidence, not confirmation of buying intent. Read the full original record, especially negative or contradictory statements.");
 }
 result.rows=unique(result.rows);
 return result;
}
