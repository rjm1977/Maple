// A small, fully consumed commercial query grammar. No silent removal of restrictions.
// AI may suggest a report, but only an explicitly submitted, validated question executes it.
import {moneyAmount,validDate,validSite} from "./intelligence.js";
export const reportTypes=["today","quotes","pipeline","target","renewals","service","training","dormant","stock","search"];
const clean=v=>typeof v==="string"?v.trim():"";
const normal=v=>clean(v).normalize("NFKC").replace(/\s+/g," ").trim();
const key=v=>normal(v).normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();
const dateTypes=new Set(["renewals","service","training"]);
const amountPattern=String.raw`£\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s*[km]?`;
function amount(s){
 const m=clean(s).match(new RegExp("^£\\s*((?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?)\\s*([km])?$","i"));
 if(!m)return null;
 const n=moneyAmount(Number(m[1].replaceAll(",",""))*(m[2]?.toLowerCase()==="k"?1000:m[2]?.toLowerCase()==="m"?1000000:1));
 return n!==null&&n<=1e9?n:null;
}
const validText=v=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=160&&!/[\r\n]/.test(v);
export function validIntent(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||!reportTypes.includes(raw.type))return null;
 const p={type:raw.type};
 const allowed=new Set(["type"]);
 if(raw.type==="search"){allowed.add("query");if(!validText(raw.query))return null;p.query=raw.query;}
 else if(raw.type==="target"){allowed.add("target");if(typeof raw.target!=="number"||moneyAmount(raw.target)===null||raw.target<=0||raw.target>1e9)return null;p.target=raw.target;}
 if(raw.type!=="search"){for(const k of ["company","location"]){if(k==="location"&&raw.type==="dormant")continue;allowed.add(k);if(Object.hasOwn(raw,k)){if(!validText(raw[k]))return null;p[k]=raw[k];}}}
 if(["quotes","pipeline"].includes(raw.type)){allowed.add("threshold");if(Object.hasOwn(raw,"threshold")){const v=raw.threshold;if(!v||!["gt","gte","lt","lte"].includes(v.op)||typeof v.amount!=="number"||moneyAmount(v.amount)===null||v.amount>1e9||Object.keys(v).some(k=>!["op","amount"].includes(k)))return null;p.threshold={op:v.op,amount:v.amount};}}
 if(raw.type==="quotes"){allowed.add("needsChasing");if(Object.hasOwn(raw,"needsChasing")){if(raw.needsChasing!==true)return null;p.needsChasing=true;}}
 if(dateTypes.has(raw.type)||raw.type==="quotes"){allowed.add("dateWindow");if(Object.hasOwn(raw,"dateWindow")){const w=raw.dateWindow;if(!w||typeof w!=="object"||Array.isArray(w)||!["overdue","today","thisMonth","nextMonth","nextDays"].includes(w.kind))return null;if(raw.type==="quotes"&&!["today","thisMonth"].includes(w.kind))return null;if(Object.keys(w).some(k=>!["kind","days"].includes(k)))return null;if(w.kind==="nextDays"){if(!Number.isInteger(w.days)||w.days<1||w.days>366)return null;p.dateWindow={kind:w.kind,days:w.days};}else{if(Object.hasOwn(w,"days"))return null;p.dateWindow={kind:w.kind};}}}
 return Object.keys(raw).every(k=>allowed.has(k))?p:null;
}
// Exact supported report phrases, then a limited set of independently validated suffixes.
const bases=[
 ["today",/^(?:what should i do today|what should i do|show (?:my )?(?:today(?:'s)? (?:tasks|commitments|priorities)|today and overdue commitments)|which (?:tasks|commitments) are due today)(?=$|\s)/i],
 ["quotes",/^(?:(?:which|what) (?:quotations|quotes) are (?:outstanding|open|unanswered)|(?:which|show|list) (?:my |the )?(?:outstanding|open) (?:quotations|quotes))(?=$|\s)/i],
 ["pipeline",/^(?:what is (?:my |the )?(?:open |current )?pipeline worth|(?:show|list) (?:my |the )?open pipeline|what is (?:my |the )?open pipeline value)(?=$|\s)/i],
 ["renewals",/^(?:which (?:contracts are approaching renewal|renewals are approaching|renewals are due|renewals are|renewals)|(?:show|list) (?:my |the )?(?:contract )?renewals)(?=$|\s)/i],
 ["service",/^(?:which customers (?:need service review|have servicing due|have service due|need servicing)|(?:show|list) (?:my |the )?(?:service reviews|servicing due|service due))(?=$|\s)/i],
 ["training",/^(?:which customers (?:need training review|have training due)|(?:show|list) (?:my |the )?training reviews)(?=$|\s)/i],
 ["dormant",/^(?:which customers are dormant|(?:show|list) (?:my |the )?dormant (?:customers|accounts))(?=$|\s)/i],
 ["stock",/^(?:which stock matches are available|which customers match my available stock|(?:show|list) (?:my |the )?stock matches)(?=$|\s)/i]
];
export function parseIntent(question){
 const raw=normal(question);if(!raw||raw.length>300)return null;
 let s=raw.replace(/[?!.]+$/,"").trim();
 // Literal search is a different operation: it returns evidence, never inferred demand.
 const search=s.match(/^(?:find|search(?: for)?|look up)\s+(.+)$/i);
 if(search)return validIntent({type:"search",query:search[1].trim()});
 let p=null;
 const target=s.match(new RegExp("^(?:which opportunities could generate|where could i generate|show opportunities for a target of) (?:another )?("+amountPattern+") in (?:forklift |truck )?sales(?=$|\\s)","i"));
 if(target){const n=amount(target[1]);if(n===null||n<=0)return null;p={type:"target",target:n};s=s.slice(target[0].length).trim();}
 if(!p){const follow=s.match(/^(?:show|list) (?:my )?(?:quotations|quotes) needing follow-up(?=$|\s)/i);if(follow){p={type:"quotes",needsChasing:true};s=s.slice(follow[0].length).trim();}}
 if(!p){for(const [type,re] of bases){const hit=s.match(re);if(hit){p={type};s=s.slice(hit[0].length).trim();break;}}}
 if(!p)return null;
 // Every remaining character must belong to a supported, non-duplicated restriction.
 for(let step=0;s&&step<8;step++){
  const before=s;
  let hit=s.match(new RegExp("^(?:are worth |worth |with (?:an )?estimated (?:total )?value )?(over|above|more than|at least|under|below|less than|at most) ("+amountPattern+")(?=$|\\s)","i"));
  if(hit){if(p.threshold)return null;const n=amount(hit[2]);if(n===null)return null;p.threshold={op:({"over":"gt","above":"gt","more than":"gt","at least":"gte","under":"lt","below":"lt","less than":"lt","at most":"lte"})[hit[1].toLowerCase()],amount:n};s=s.slice(hit[0].length).trim();continue;}
  hit=s.match(/^(?:and )?(?:need chasing|needing follow-up|need follow-up|to chase)(?=$|\s)/i);
  if(hit){if(p.needsChasing)return null;p.needsChasing=true;s=s.slice(hit[0].length).trim();continue;}
  hit=s.match(/^(?:issued )?(overdue|today|this month|next month|(?:within (?:the )?(?:next )?|in the next |next )\d{1,3} days?)(?=$|\s)/i);
  if(hit){if(p.dateWindow)return null;const w=hit[1].toLowerCase(),n=w.match(/\d+/);p.dateWindow=n?{kind:"nextDays",days:Number(n[0])}:{kind:({"overdue":"overdue","today":"today","this month":"thisMonth","next month":"nextMonth"})[w]};s=s.slice(hit[0].length).trim();continue;}
  hit=s.match(/^(for|in|at)\s+(.+?)(?=\s+(?:for|in|at|are worth|worth|with (?:an )?estimated|over|above|more than|at least|under|below|less than|at most|and need|need chasing|needing follow-up|issued |within |this month|next month|today|overdue)\b|$)/i);
  if(hit){const field=hit[1].toLowerCase()==="for"?"company":"location";if(p[field])return null;const v=hit[2].trim();if(!v||/\b(?:and|or|except|excluding|around|near|before|after|last|only|not)\b|£|\d{4}\b/i.test(v))return null;p[field]=v;s=s.slice(hit[0].length).trim();continue;}
  if(s===before)return null;
 }
 if(s)return null;return validIntent(p);
}
export function maySuggest(question){
 const q=normal(question);
 // Only unqualified questions may be sent for AI report suggestions. No named scopes or negation.
 return q.length<=160&&/^(?:anything promising|what should i focus on|where should i focus|what needs attention|what looks promising|what should i prioritise|what should i prioritize|what have i overlooked)[?!.]*$/i.test(q);
}
export const suggestedQuestions={today:"What should I do today?",quotes:"Which quotations are outstanding?",pipeline:"What is my open pipeline worth?",renewals:"Which renewals are approaching?",service:"Which customers need service review?",training:"Which customers need training review?",dormant:"Which customers are dormant?",stock:"Which stock matches are available?"};
export function resolveScope(state,p){
 const cs=state.companies,ss=state.sites;
 let company=null;
 if(p.company){
  const matches=cs.filter(c=>[c.name,c.companyName].some(v=>key(v)===key(p.company)));
  if(matches.length!==1)return {ok:false,message:matches.length?"More than one account matches that name. Use a unique recorded company name.":"No exact recorded company matches "+p.company+". Check Commercial Memory."};
  company=matches[0];
 }
 const names=r=>[r.name,r.town,r.location,r.postcode].filter(Boolean);
 const location=p.location?key(p.location):"";
 const sites=ss.filter(s=>(!company||s.companyId===company.id)&&validSite(state,s.companyId,s.id)&&cs.some(c=>c.id===s.companyId)&&location&&names(s).some(v=>key(v)===location));
 const accountLocations=cs.filter(c=>(!company||c.id===company.id)&&!ss.some(s=>s.companyId===c.id)&&location&&[c.town,c.location,c.postcode].some(v=>key(v)===location));
 if(location&&!sites.length&&!accountLocations.length)return {ok:false,message:"No exact recorded depot, town or postcode matches "+p.location+(company?" for this account":"")+". Radius and proximity searches are not supported."};
 const allowedSites=new Set(sites.map(s=>s.id)),allowedCompanies=new Set(accountLocations.map(c=>c.id));
 return {ok:true,companyId:company?.id||"",matches:r=>(!company||r.companyId===company.id)&&(!location||(r.siteId?allowedSites.has(r.siteId):allowedCompanies.has(r.companyId)))};
}
const shift=(today,n)=>new Date(Date.parse(today+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
export function dateMatches(date,window,today){
 if(!validDate(date)||!validDate(today))return false;
 if(window.kind==="overdue")return date<today;
 if(window.kind==="today")return date===today;
 if(window.kind==="nextDays")return date>=today&&date<=shift(today,window.days);
 const d=new Date(today+"T00:00:00Z");d.setUTCDate(1);if(window.kind==="nextMonth")d.setUTCMonth(d.getUTCMonth()+1);
 return date.startsWith(d.toISOString().slice(0,7));
}
export function dateLabel(w){return w.kind==="overdue"?"Overdue only (before today)":w.kind==="today"?"Due today only":w.kind==="thisMonth"?"This calendar month":w.kind==="nextMonth"?"Next calendar month":"Today through "+w.days+" days ahead";}
export function thresholdMatches(value,t){return value!==null&&Number.isFinite(value)&&({gt:value>t.amount,gte:value>=t.amount,lt:value<t.amount,lte:value<=t.amount})[t.op];}
export function intentLabels(p){
 const labels=[];
 if(p.company)labels.push("Account: "+p.company);
 if(p.location)labels.push("Exact recorded depot / town / postcode: "+p.location);
 if(p.threshold)labels.push("Recorded estimated total "+({gt:">",gte:"≥",lt:"<",lte:"≤"})[p.threshold.op]+" £"+p.threshold.amount.toLocaleString("en-GB"));
 if(p.needsChasing)labels.push("Quote at least 14 days old with no linked action due within 14 days (including overdue actions)");
 if(p.dateWindow)labels.push((p.type==="quotes"?"Quotation issue date: ":"Equipment review date: ")+dateLabel(p.dateWindow));
 if(p.type==="target")labels.push("One-off new / used truck sale estimates against £"+p.target.toLocaleString("en-GB"));
 if(p.type==="search")labels.push("Literal evidence lookup: "+p.query);
 return labels;
}
