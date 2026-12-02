// Conservative commercial fit checks, not engineering or safety certification.
const clean=v=>String(v??"").trim().toLowerCase();
const positive=v=>v!==null&&v!==undefined&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>0;
const tokens=v=>clean(v).split(/[,;]+/).map(x=>x.trim()).filter(Boolean);
export function matchStock(machine,requirements){
 return requirements.map(r=>{
  const checks=[];
  for(const [field,label] of [["capacityKg","Capacity"],["liftMm","Lift height"]]){
   const status=!positive(r[field])||!positive(machine[field])?"unknown":Number(machine[field])>=Number(r[field])?"match":"conflict";
   checks.push({label,status});
  }
  for(const [field,label] of [["power","Power"],["application","Application"]])checks.push({label,status:!clean(r[field])||!clean(machine[field])?"unknown":clean(r[field])===clean(machine[field])?"match":"conflict"});
  const a=tokens(r.attachments),b=tokens(machine.attachments);
  checks.push({label:"Attachments",status:!a.length||!b.length?"unknown":a.every(x=>b.includes(x))?"match":"conflict"});
  checks.push({label:"Aisle / dimensions",status:!positive(r.maxWidthMm)||!positive(machine.widthMm)?"unknown":Number(machine.widthMm)<=Number(r.maxWidthMm)?"match":"conflict"});
  return {id:r.id,companyId:r.companyId,title:r.title,checks,matched:checks.filter(x=>x.status==="match").length,conflicts:checks.filter(x=>x.status==="conflict").length,unknown:checks.filter(x=>x.status==="unknown").length};
 }).sort((a,b)=>a.conflicts-b.conflicts||b.matched-a.matched||a.title.localeCompare(b.title));
}
export function extractClues(text){
 const s=String(text||"").slice(0,20000),lines=s.split(/[\n.!?]+/).map(t=>t.trim()).filter(Boolean);
 const rules=[["Fleet replacement",/\b(replac\w*|new trucks?|new forklift)\b/i],["Service / breakdown problem",/\b(breakdowns?|slow service|service problem|repair)\b/i],["Competitor contract / renewal",/\b(renewal|expir\w*|contract ends?)\b/i],["Training requirement",/\b(training|refresher)\b/i],["Hire / temporary cover",/\b(hire|rental|temporary cover)\b/i],["Parts / attachments",/\b(attachments?|parts|fork positioner)\b/i]];
 // Conservative clause-level suppression. Ambiguous or negated statements are retained in the note, not suggested.
 const clauses=lines.flatMap(t=>t.split(/\b(?:but|however|whereas)\b|;/i)).map(t=>t.trim()).filter(Boolean);
 const uncertain=/\b(?:no|not|never|without|none|don't|doesn't|didn't|isn't|aren't|won't|cannot|can't|denied|declined|no longer|already resolved|might|maybe|possibly|if)\b/i;
 return rules.flatMap(([type,re])=>{const evidence=clauses.find(t=>re.test(t)&&!uncertain.test(t));return evidence?[{type,evidence:evidence.slice(0,500)}]:[]});
}
export function requirementsFromState(state){return state.opportunities.filter(o=>!["won","lost","cancelled","canceled","deferred","closed","won / closed"].includes(clean(o.stage||o.status))).map(o=>({id:o.id,companyId:o.companyId,title:o.title||"Recorded requirement",...Object.fromEntries(["capacityKg","liftMm","power","application","attachments","maxWidthMm"].map(k=>[k,o.requirementSpec?.[k]??null]))}));}
