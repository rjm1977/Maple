// Shared identity and contact-review policies; name similarity is never legal proof.
const text=v=>typeof v==="string"?v.trim():"";
export const identityName=v=>text(v).normalize("NFKC").toLowerCase().replace(/\s+(?:limited|ltd|plc|llp)\.?$/i,"").trim().replace(/\s+/g," ");
export const reviewName=v=>identityName(v).replace(/&/g," and ").replace(/[^\p{L}\p{N}]/gu,"");
const official=v=>typeof v==="string"&&/^[A-Z0-9]{8}$/.test(v);
export function identityIndex(companies){
 const nums=new Map(),names=new Map(),related=new Map();
 const add=(m,k,c)=>{if(k){const a=m.get(k)||[];if(!a.includes(c))a.push(c);m.set(k,a);}};
 for(const c of companies||[]){if(!c?.id)continue;if(official(c.companiesHouseNumber))add(nums,c.companiesHouseNumber,c);for(const n of [c.name,c.companyName]){add(names,identityName(n),c);add(related,reviewName(n),c);}}
 return {lookup(name,number){const exact=official(number)?nums.get(number)||[]:[],strict=names.get(identityName(name))||[],similar=related.get(reviewName(name))||[];
 const all=[...new Map([...exact,...strict,...similar].map(c=>[c.id,c])).values()];
 const eligible=exact.length===1?exact:exact.length?[]:strict.filter(c=>!official(number)||!c.companiesHouseNumber||c.companiesHouseNumber===number);
 return {all,eligible,reviewRequired:all.length>0,conflicts:all.filter(c=>!eligible.some(x=>x.id===c.id))};}};
}
export const hasContactHold=r=>!!r&&(["doNotContact","marketingOptOut","contactSuppressed"].some(k=>r[k]===true||r[k]==="true")||["do not contact","suppressed","opted out"].includes(text(r.contactStatus).toLowerCase()));
export function contactReviewIndex(state){const held=new Map();for(const c of state.companies||[])if(hasContactHold(c))held.set(c.id,"Account contact restriction");for(const c of state.contacts||[])if(c.companyId&&hasContactHold(c)&&!held.has(c.companyId))held.set(c.companyId,"Individual contact restriction: review permitted contact/channel");return id=>held.get(id)||"";}
export function protectResearchTask(state,task){const reason=contactReviewIndex(state)(task.companyId);return reason?{...task,type:"follow-up",title:"Review contact restrictions before research",notes:reason+". Internal review only; do not initiate outreach from this task.",contactReviewRequired:true}:task;}
