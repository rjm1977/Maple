// Revenue intelligence: deterministic, transparent and free. No network calls.
import {commercialAlerts,closedDeal,closedTask,validDate,compatibleScope,knownEstimate,historyDate,validRecordScope,wonDeal,moneyAmount,decimalNumber} from "./intelligence.js";
export const signalTypes=["Expansion / new site","Recruitment","Planning application","Tender / procurement","Contract award","Competitor / supplier change","Referral","Customer stated requirement","Other"];
export const decisionReasons=["Price","Specification / fit","Availability / lead time","Existing supplier relationship","Service / support","Finance / terms","Project cancelled / postponed","Competitor selected","Customer relationship","Other","Not confirmed"];
const text=v=>String(v??"").trim();
const date=historyDate;
const days=(a,b)=>date(a)&&date(b)?Math.round((Date.parse(b)-Date.parse(a))/86400000):null;
const name=c=>c?.name||c?.companyName||"Company";
const amount=knownEstimate;
export function publicUrl(v){try{const u=new URL(v);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:"";}catch{return "";}}
export function searchLinks(term,area){
 const query=(suffix)=>"https://www.google.com/search?q="+encodeURIComponent([text(term),text(area),suffix].filter(Boolean).join(" "));
 return [{label:"Businesses & industrial estates",url:"https://www.google.com/maps/search/"+encodeURIComponent([term,area].filter(Boolean).join(" "))},{label:"Expansion and new premises",url:query('("expansion" OR "new warehouse" OR relocation)')},{label:"Recruitment signals",url:query('("forklift driver" OR "warehouse operative" OR "warehouse manager") jobs')},{label:"Planning and development news",url:query('("planning application" OR "industrial development")')},{label:"Company register",url:"https://find-and-update.company-information.service.gov.uk/"},{label:"Welsh procurement notices",url:"https://www.sell2wales.gov.wales/Search/Search_MainPage.aspx"},{label:"UK public procurement",url:"https://www.gov.uk/find-tender"},{label:"Local planning register",url:"https://www.gov.uk/search-register-planning-decisions"}];
}
export function companyResearchLinks(c){
 const search=q=>"https://www.google.com/search?q="+encodeURIComponent([name(c),c.town||c.location||c.postcode||"",q].filter(Boolean).join(" "));
 return [{label:"Company website / operations",url:search("warehouse logistics manufacturing")},{label:"Expansion and recruitment",url:search('("expansion" OR recruitment OR relocation)')},{label:"Business decision roles",url:search('("operations manager" OR "warehouse manager" OR procurement)')},{label:"Public contract notices",url:search("tender contract procurement")}];
}
export function evidenceSignals(state,cid){return state.activities.filter(a=>a.companyId===cid&&validRecordScope(state,a)&&a.type==="market-signal"&&a.signalType&&publicUrl(a.sourceUrl)&&date(a.observedDate)).sort((a,b)=>b.observedDate.localeCompare(a.observedDate));}
export function priorities(state,today){
 if(!validDate(today))return [];
 const companies=new Map(state.companies.map(c=>[c.id,c])),tasks=new Map(),acts=new Map(),opps=new Map(),rows=[];
 const add=(map,key,v)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(v);};
 for(const t of state.tasks)if(!closedTask(t))add(tasks,t.companyId,t);
 for(const a of state.activities)if(validRecordScope(state,a))add(acts,a.companyId,a);
 for(const o of state.opportunities)if(!closedDeal(o)&&validRecordScope(state,o))add(opps,o.companyId,o);
 const push=(row)=>rows.push(row);
 // One recommendation per underlying action or deal; don't count it as another task.
 for(const [cid,ts] of tasks)for(const t of ts){if(!companies.has(cid))continue;const due=validDate(t.dueDate)?t.dueDate:"";if(due&&due<=today)push({id:"task:"+t.id,rank:0,companyId:cid,taskId:t.id,title:t.title||"Follow-up",reason:(due<today?"Overdue since ":"Due today · ")+due,when:due,value:null});}
 for(const o of state.opportunities){
  if(closedDeal(o)||!validRecordScope(state,o))continue;
  const stage=text(o.stage||o.status).toLowerCase(),age=validDate(o.quotedAt)?days(o.quotedAt,today):null,linked=(tasks.get(o.companyId)||[]).filter(t=>t.opportunityId===o.id&&compatibleScope(state,o.companyId,t.siteId,o.siteId)),scheduled=linked.filter(t=>validDate(t.dueDate)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)),soon=scheduled.some(t=>days(today,date(t.dueDate))<=14);
  const quoted=["quoted","negotiation"].includes(stage),base={companyId:o.companyId,opportunityId:o.id,siteId:o.siteId||"",value:amount(o)};
  if(quoted&&(age===null||age<0))push({...base,id:"quote-date:"+o.id,rank:3,title:"Confirm quotation issue date",reason:age<0?"Recorded quotation issue date is in the future; verify it.":"No valid issue date recorded; quotation age cannot be determined.",when:""});
  else if(quoted&&age>=14&&!soon)push({...base,id:"quote:"+o.id,rank:1,title:scheduled.length?"Review quotation follow-up timing":"Review quotation",reason:age+" days since recorded issue date; "+(scheduled.length?"next linked action is "+date(scheduled[0].dueDate)+". Review the timing, not a duplicate task.":"no dated linked action."),when:date(o.quotedAt),reviewTiming:scheduled.length>0,linkedTaskId:scheduled[0]?.id||""});
  else if(!scheduled.length&&!text(o.nextAction))push({...base,id:"deal:"+o.id,rank:3,title:"Agree the next step",reason:(o.title||"Open opportunity")+" · no dated linked open action or recorded next step.",when:""});
 }
 for(const a of commercialAlerts(state,today)){
  if(!/^(contractEndDate|serviceDueDate|trainingReviewDate|dormant):/.test(a.id))continue;
  const isDormant=a.id.startsWith("dormant:"),equipmentId=isDormant?"":a.id.slice(a.id.indexOf(":")+1);
  const eq=equipmentId?state.equipment.find(e=>e.id===equipmentId&&e.companyId===a.companyId):null;
  if(!isDormant&&!eq)continue;
  if(isDormant&&(tasks.get(a.companyId)||[]).length)continue;
  push({id:a.id,rank:a.priority<=1?1:4,companyId:a.companyId,equipmentId,siteId:eq?.siteId||"",title:a.title,reason:a.reason,when:a.date,value:null,evidenceDate:eq?a.date:""});
 }
 for(const c of state.companies){
  const recent=(acts.get(c.id)||[]).filter(a=>a.type==="market-signal"&&a.signalType&&publicUrl(a.sourceUrl)&&days(a.observedDate,today)!==null&&days(a.observedDate,today)>=0&&days(a.observedDate,today)<=30);
  for(const a of recent)push({id:"signal:"+a.id,rank:2,companyId:c.id,sourceActivityId:a.id,siteId:a.siteId||"",title:"Investigate "+a.signalType,reason:text(a.description).slice(0,180)+" · evidence recorded "+a.observedDate,when:a.observedDate,value:null});
  if(!recent.length&&!(tasks.get(c.id)||[]).length&&!text(c.recordType||c.type||c.status).toLowerCase().includes("customer")&&!(opps.get(c.id)||[]).length)push({id:"prospect:"+c.id,rank:5,companyId:c.id,title:"Qualify prospect",reason:"No open company task or opportunity; confirm need before quoting.",when:date(c.createdAt),value:null});
 }
 const seen=new Set();return rows.sort((a,b)=>a.rank-b.rank||(a.when||"9999").localeCompare(b.when||"9999")||(b.value??-1)-(a.value??-1)||a.id.localeCompare(b.id)).filter(r=>{const key=r.taskId?"task:"+r.taskId:r.opportunityId?"opp:"+r.opportunityId:(r.equipmentId||r.sourceActivityId)?r.id:r.companyId?"account:"+r.companyId:r.id;if(seen.has(key))return false;seen.add(key);return true;}).map(r=>({...r,companyName:name(companies.get(r.companyId))}));
}
export function brief(state,cid,today){
 const c=state.companies.find(x=>x.id===cid);if(!c)return null;
 const contacts=state.contacts.filter(x=>x.companyId===cid),primary=contacts.find(x=>x.isPrimary)||contacts[0],tasks=state.tasks.filter(x=>x.companyId===cid&&!closedTask(x)),deals=state.opportunities.filter(x=>x.companyId===cid&&!closedDeal(x)&&validRecordScope(state,x)),history=state.activities.filter(x=>x.companyId===cid&&validRecordScope(state,x)&&historyDate(x.createdAt)&&!["market-signal","prospect-created","system"].includes(x.type)).sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))).slice(0,3);
 const prompts=[];if(!primary)prompts.push("Who looks after fleet, warehouse equipment or purchasing?");if(!contacts.some(x=>x.buyingRole==="economic-buyer"))prompts.push("Who approves the budget and commercial decision?");if(!deals.length)prompts.push("What equipment do you currently use, and are replacement or service reviews planned?");if(deals.some(o=>!o.expectedCloseDate))prompts.push("When does the customer need a decision or delivery?");if(deals.some(o=>!text(o.competitor)))prompts.push("Is there an existing supplier or another option being evaluated?");if(deals.some(o=>o.blocker))prompts.push("Clarify the recorded blocker and agree a specific next action.");prompts.push("Agree the next step and a realistic date.");
 return {company:c,primary,tasks,deals,history,signals:evidenceSignals(state,cid).slice(0,3),prompts};
}
export function calculator({rate,quantity,periods,discount=0,cost}){
 const n=v=>decimalNumber(v)??NaN;
 const r=n(rate),q=n(quantity),p=n(periods),d=n(discount),k=cost===""||cost===null||cost===undefined?null:n(cost);
 if(![r,q,p,d].every(Number.isFinite)||moneyAmount(r)===null||r<0||q<1||!Number.isInteger(q)||p<1||!Number.isInteger(p)||d<0||d>100||k!==null&&(!Number.isFinite(k)||k<0))return null;
 const cents=v=>Math.round((v+Number.EPSILON)*100)/100,base=cents(r*q*p),total=cents(base*(1-d/100)),gp=k===null?null:cents(total-k);if(moneyAmount(base)===null||moneyAmount(total)===null||gp!==null&&moneyAmount(gp,{allowNegative:true})===null)return null;
 return {base,total,discountAmount:cents(base-total),grossProfit:gp,margin:gp===null||total===0?null:gp/total*100};
}
export function sourceReview(state,start,end,role="personal"){
 const groups=new Map(),seen=new Set();
 for(const c of state.companies){if(seen.has(c.id)||!date(c.createdAt)||date(c.createdAt)<start||date(c.createdAt)>end||c.originConfirmed!==true||role!=="all"&&c.originRole!==role)continue;seen.add(c.id);const key=text(c.source)||"Unknown",g=groups.get(key)||{source:key,companies:0,wonAccounts:0,booked:0,knownBooked:0,missingBooked:0};g.companies++;
 const wins=state.opportunities.filter(o=>o.companyId===c.id&&wonDeal(o)&&date(o.closedAt)&&date(o.closedAt)<=end&&date(o.closedAt)>=date(c.createdAt)&&o.accountWinType==="new");const first=wins.slice().sort((a,b)=>date(a.closedAt).localeCompare(date(b.closedAt))||String(a.id).localeCompare(String(b.id))).slice(0,1).filter(o=>role==="all"||o.closeRole===role);if(first.length)g.wonAccounts++;for(const o of first){if(o.bookedValue!==null&&o.bookedValue!==undefined&&text(o.bookedValue)!==""&&Number.isFinite(Number(o.bookedValue))&&Number(o.bookedValue)>=0){g.booked+=Number(o.bookedValue);g.knownBooked++;}else g.missingBooked++;}groups.set(key,g);}
 return Array.from(groups.values()).sort((a,b)=>b.companies-a.companies||a.source.localeCompare(b.source));
}
export function nearbyAccounts(state,cid,limit=8){const c=state.companies.find(x=>x.id===cid);const coord=x=>x&&x.lat!==null&&x.lat!==undefined&&x.lng!==null&&x.lng!==undefined&&text(x.lat)!==""&&text(x.lng)!==""&&Number.isFinite(Number(x.lat))&&Math.abs(Number(x.lat))<=90&&Number.isFinite(Number(x.lng))&&Math.abs(Number(x.lng))<=180;if(!coord(c))return [];const rad=x=>x*Math.PI/180;return state.companies.filter(x=>x.id!==cid&&coord(x)).map(x=>{const a=rad(Number(c.lat)),b=rad(Number(x.lat)),dl=rad(Number(x.lng)-Number(c.lng)),h=Math.sin((b-a)/2)**2+Math.cos(a)*Math.cos(b)*Math.sin(dl/2)**2;return {company:x,miles:3958.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))))};}).sort((a,b)=>a.miles-b.miles).slice(0,limit);}
