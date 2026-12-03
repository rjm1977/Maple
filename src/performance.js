// FSI performance engine. Pure functions; no network, no external libraries.
import {validDate,closedDeal,closedTask,historyDate,decimalNumber,recordedEstimate,moneyAmount,wonDeal,lostDeal,activeEquipment,validRecordScope} from "./intelligence.js";
export const dateOf=historyDate;
export const knownNumber=decimalNumber;
const n=v=>knownNumber(v);
const stage=o=>String(o.stage||o.status||"Prospecting").toLowerCase();
const won=wonDeal;
const lost=lostDeal;
const unique=(rows,key=r=>r.id)=>Array.from(new Map(rows.filter(r=>key(r)).map(r=>[key(r),r])).values());
const range=(d,p)=>!!d&&d>=p.start&&d<=p.end;
const key=d=>d.toISOString().slice(0,10);
export function reportingPeriod(mode,today){
 if(!validDate(today))throw Error("Invalid report date");
 const d=new Date(today+"T00:00:00Z"),y=d.getUTCFullYear(),m=d.getUTCMonth();
 if(mode==="previous")return {start:key(new Date(Date.UTC(y,m-1,1))),end:key(new Date(Date.UTC(y,m,0))),label:"Previous month"};
 if(mode==="quarter")return {start:key(new Date(Date.UTC(y,m-m%3,1))),end:today,label:"Quarter to date"};
 if(mode==="year")return {start:y+"-01-01",end:today,label:"Year to date"};
 if(mode==="rolling")return {start:key(new Date(Date.UTC(y,m-11,1))),end:today,label:"Last 12 calendar months"};
 return {start:key(new Date(Date.UTC(y,m,1))),end:today,label:"This month"};
}
export const attribution=o=>["personal","shared","support"].includes(o?.closeRole)?o.closeRole:"unknown";
export const serviceCategories=["Trucks","Hire","Service","Examination","Training","Parts","Warehouse"];
export function category(o){
 if(serviceCategories.includes(o?.commercialCategory))return o.commercialCategory;
 const kind=String(o?.kind||"").toLowerCase();
 if(/truck sale/.test(kind))return "Trucks";
 if(/hire/.test(kind))return "Hire";
 if(/service|maintenance/.test(kind))return "Service";
 if(/training/.test(kind))return "Training";
 return "";
}
const value=recordedEstimate;
const prob=o=>{const p=n(o.probability);return p!==null&&p>=0&&p<=100&&o.probabilityKnown!==false&&(p>0||o.probabilityKnown===true)?p:null;};
const booked=o=>moneyAmount(o.bookedValue);
const sumKnown=(rows,fn)=>{let total=0,known=0;for(const r of rows){const v=fn(r);if(v!==null){total+=v;known++;}}return {value:known?Math.round(total*100)/100:null,known,missing:rows.length-known};};
const metric=(rows,fn)=>({...sumKnown(rows,fn),ids:rows.map(x=>x.id)});
const roleMatches=(r,filter,key)=>filter==="all"||String(r[key]||"unknown")===filter;
export function performance(state,period,today,filter="personal"){
 const opp=unique(state.opportunities.filter(o=>validRecordScope(state,o))),acts=unique(state.activities.filter(a=>validRecordScope(state,a,{allowPersonal:true}))),cos=unique(state.companies);
 const scoped=opp.filter(o=>roleMatches(o,filter,"leadRole"));
 const open=scoped.filter(o=>!closedDeal(o));
 const closed=opp.filter(o=>(won(o)||lost(o))&&roleMatches(o,filter,"closeRole")&&range(dateOf(o.closedAt),period));
 const wins=closed.filter(won),losses=closed.filter(lost);
 const qualified=scoped.filter(o=>range(dateOf(o.qualifiedAt),period));
 const quoted=scoped.filter(o=>range(dateOf(o.quotedAt),period));
 const originated=cos.filter(c=>roleMatches(c,filter,"originRole")&&range(dateOf(c.createdAt),period)&&String(c.source||"").length>0&&c.originConfirmed===true);
 const activity=acts.filter(a=>roleMatches(a,filter,"performedRole")&&range(dateOf(a.createdAt),period));
 const calls=activity.filter(a=>String(a.type).toLowerCase()==="call"&&["connected","no-answer","voicemail","callback","not-interested"].includes(a.outcome));
 const conversations=activity.filter(a=>a.outcome==="connected"&&a.decisionMakerConfirmed===true);
 const visits=activity.filter(a=>["visit","site-visit","meeting","site-survey","survey"].includes(String(a.type).toLowerCase()));
 const firstNew=unique(opp.filter(o=>won(o)&&o.accountWinType==="new"&&dateOf(o.closedAt)).sort((a,b)=>dateOf(b.closedAt).localeCompare(dateOf(a.closedAt))),o=>o.companyId);const newWins=firstNew.filter(o=>wins.some(w=>w.id===o.id));
 const gpRows=opp.filter(o=>won(o)&&roleMatches(o,filter,"closeRole")&&range(dateOf(o.realisedGpDate),period));
 const renewal=unique(wins.filter(o=>o.accountWinType==="renewal"));
 const stageRows=["Prospecting","Qualified","Site Survey","Demonstration","Quoted","Negotiation","Other"].map(s=>({label:s,records:open.filter(o=>s==="Other"?!["prospecting","qualified","site survey","demonstration","quoted","negotiation"].includes(stage(o)):stage(o)===s.toLowerCase())}));
 const quoteCohort=quoted,quoteWon=quoteCohort.filter(won),quoteLost=quoteCohort.filter(lost);
 const months=[];let cursor=new Date(period.start.slice(0,7)+"-01T00:00:00Z");
 while(key(cursor)<=period.end&&months.length<24){
  const month=key(cursor).slice(0,7),rows=wins.filter(o=>dateOf(o.closedAt).startsWith(month)),rev=metric(rows,booked);
  months.push({month,booked:rev,won:rows.length,ids:rows.map(o=>o.id)});cursor.setUTCMonth(cursor.getUTCMonth()+1);
 }
 return {period,filter,openCount:open.length,pipeline:metric(open,value),weighted:metric(open,o=>value(o)!==null&&prob(o)!==null?value(o)*prob(o)/100:null),
 wins:wins.map(o=>o.id),losses:losses.map(o=>o.id),booked:metric(wins,booked),realisedGp:metric(gpRows,o=>n(o.realisedGp)),winRate:closed.length?wins.length/closed.length:null,
 qualified:qualified.map(o=>o.id),quoted:quoted.map(o=>o.id),originated:originated.map(c=>c.id),calls:calls.map(a=>a.id),conversations:conversations.map(a=>a.id),visits:visits.map(a=>a.id),
 newAccounts:newWins.map(o=>o.id),renewals:renewal.map(o=>o.id),
 quoteCohort:{count:quoteCohort.length,won:quoteWon.length,lost:quoteLost.length,unresolved:quoteCohort.length-quoteWon.length-quoteLost.length,ids:quoteCohort.map(o=>o.id)},
 stages:stageRows.map(s=>({label:s.label,count:s.records.length,...metric(s.records,value)})),months,
 coverage:{unknownLead:opp.filter(o=>!closedDeal(o)&&!["personal","shared","support"].includes(o.leadRole)).length,unknownClose:opp.filter(o=>(won(o)||lost(o))&&attribution(o)==="unknown").length,undatedClosed:opp.filter(o=>(won(o)||lost(o))&&!dateOf(o.closedAt)).length,unknownActivity:acts.filter(a=>range(dateOf(a.createdAt),period)&&!["personal","shared","support"].includes(a.performedRole)).length},
 openTaskCount:state.tasks.filter(t=>!closedTask(t)).length,overdue:state.tasks.filter(t=>!closedTask(t)&&dateOf(t.dueDate)&&dateOf(t.dueDate)<today).length};
}
// A positive signal requires a recorded opportunity or confirmed dated equipment review.
export function accountMatrix(state,today){
 const byCompany=new Map();for(const o of state.opportunities){const cat=category(o);if(!cat||!o.companyId)continue;const arr=byCompany.get(o.companyId)||[];arr.push({o,cat});byCompany.set(o.companyId,arr);}
 const dueByCompany=new Map();for(const e of state.equipment){if(!activeEquipment(e)||!validRecordScope(state,e))continue;for(const [field,cat,days] of [["contractEndDate","Hire",90],["serviceDueDate","Service",30],["trainingReviewDate","Training",30]]){const date=validDate(e[field])?e[field]:"";if(!date)continue;const diff=(Date.parse(date)-Date.parse(today))/86400000;if(diff<=days){const a=dueByCompany.get(e.companyId)||[];a.push({cat,date,e});dueByCompany.set(e.companyId,a);}}}
 return state.companies.filter(c=>String(c.recordType||c.type||c.status||"").toLowerCase().includes("customer")).map(c=>({company:c,cells:serviceCategories.map(cat=>{
 const deals=(byCompany.get(c.id)||[]).filter(x=>x.cat===cat).map(x=>x.o),due=(dueByCompany.get(c.id)||[]).filter(x=>x.cat===cat).sort((a,b)=>a.date.localeCompare(b.date));
 const live=deals.filter(o=>!closedDeal(o)),wins=deals.filter(won);
 return {cat,status:due.length?"due":live.length?"potential":wins.length?"won":"unknown",label:due.length?"Recorded review "+due[0].date:live.length?live.length+" open opportunity(s)":wins.length?wins.length+" recorded win(s)":"No confirmed evidence",opportunities:deals.map(o=>o.id),equipment:due.map(x=>x.e.id)};
 })}));
}
export function renewalHorizon(state,today){
 const months=[];let cursor=new Date(today.slice(0,7)+"-01T00:00:00Z");for(let i=0;i<6;i++){months.push({month:key(cursor).slice(0,7),Hire:0,Service:0,Training:0,ids:[]});cursor.setUTCMonth(cursor.getUTCMonth()+1);}
 const overdue=[],missing={Hire:0,Service:0,Training:0};
 for(const e of state.equipment.filter(e=>activeEquipment(e)&&validRecordScope(state,e)))for(const [field,cat] of [["contractEndDate","Hire"],["serviceDueDate","Service"],["trainingReviewDate","Training"]]){
 const d=validDate(e[field])?e[field]:"";if(!d){missing[cat]++;continue;}if(d<today){overdue.push({id:e.id,cat,date:d});continue;}const row=months.find(x=>x.month===d.slice(0,7));if(row){row[cat]++;row.ids.push(e.id);}
 }return {months,overdue,missing};
}
export function dealHealth(o,today){
 if(closedDeal(o))return [];
 const out=[];if(!String(o.nextAction||"").trim())out.push("No opportunity next step recorded");
 if(value(o)===null)out.push("Estimated total not recorded");
 if(["quoted","negotiation"].includes(stage(o))&&!dateOf(o.quotedAt))out.push("Issue date not recorded");
 if(o.blocker)out.push("Recorded blocker: "+String(o.blocker));
 const d=dateOf(o.stageChangedAt);if(d){const days=(Date.parse(today)-Date.parse(d))/86400000,limit=stage(o)==="prospecting"?30:14;if(days>=limit)out.push(days+" days in recorded stage (review)");}
 return out;
}
