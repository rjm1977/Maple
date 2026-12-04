// Evidence-first decision gate. Not a prediction of purchase or confirmation of current trading.
// Self-contained exported functions so the same deterministic logic runs in browser and tests.
export function atlasQuality(row){
 const name=String(row.name||"").trim(),codes=Array.isArray(row.sicCodes)?row.sicCodes.filter(x=>typeof x==="string"&&/^\d{5}$/.test(x)):[];
 const site=String(row.evidenceType||"");
 // Conflicts, closure and duplicate signals are never overridden by a strong industry code.
 if(row.identityHold&&!row.registered||row.operatingStatus==="closed"||row.operatingStatus==="temporarily_closed"||!name)return {tier:0,score:0,reason:"Identity or operating status requires review"};
 if(site==="first-party"&&row.phone&&row.address)return {tier:3,score:100+Number(row.priority||0),reason:"Published business telephone and trading address"};
 if(site==="fsa-industrial"&&row.address&&row.url&&row.postcode)return {tier:2,score:70+Number(row.priority||0),reason:"Independent public register lists an industrial establishment; contact not checked"};
 // These are conservative holds, not claims a business is inactive.
 if(/\b(?:dormant|nominee(?:s)?|secretarial|holding(?:s)?|investment(?:s)?|property|properties|consultanc(?:y|ies)|consulting|business services|management services|online|e[ -]?commerce|dropship(?:ping)?|design studio|creative|recruitment)\b/i.test(name))return {tier:0,score:0,reason:"Name suggests an administrative, intermediary or non-physical activity; hold for evidence"};
 let best=0,reason="";
 for(const c of codes){
  // Warehousing and cargo handling are a stronger physical activity signal than transport support.
  const n=Number(c.slice(0,2));let score=0,why="";
  if(/^5210[123]$|^5224[123]$/.test(c)){score=92;why="Warehousing or cargo handling activity"}
  else if(n===24||n===25){score=90;why="Metal processing or fabrication activity"}
  else if([10,11,16,17,19,20,22,23,27,28,29,30,31].includes(n)){score=84;why="Physical manufacturing activity"}
  else if(/^38[123]/.test(c)){score=83;why="Waste handling or materials recovery activity"}
  else if(/^467[1-7]\d$/.test(c)){score=78;why="Bulk materials wholesale activity"}
  else if(n===26||n===32||n===13||n===15||n===18){score=66;why="Manufacturing activity, scale not established"}
  else if(c==="49410"){score=65;why="Freight haulage, own handling equipment unknown"}
  // Agents, nonspecialist wholesale, broad support, repair and small-scale craft industries stay out.
  if(score>best){best=score;reason=why}
 }
 if(best<78)return {tier:0,score:best,reason:reason||"Insufficient physical materials-handling evidence"};
 return {tier:1,score:best,reason:reason+"; premises and contact still unverified"};
}
export function atlasShortlist(rows,requested="",decided=new Set(),limit=3){
 const best=new Map();
 const norm=s=>String(s||"").toUpperCase().replace(/\s+/g,"");
 for(const row of rows){
  if(decided.has(row.id))continue;
  const q=atlasQuality(row);if(!q.tier)continue;
  const exact=!!row.postcode&&norm(row.postcode)===norm(requested)&&norm(requested).length>=5;
  // No broad name merge: a distinct site stays distinct. Exact normalized names with same district
  // may suppress a weaker legal-only duplicate of a physical listing, never establish legal identity.
  const key=String(row.name).normalize("NFKC").trim().toLowerCase().replace(/\s+(?:limited|ltd|plc|llp)\.?$/i,"").replace(/\s+/g," ")+"|"+String(row.district||"");
  const item={...row,quality:q,exact,rank:q.tier*1000+q.score+(exact?50:0)};
  const old=best.get(key);if(!old||item.rank>old.rank||item.rank===old.rank&&item.id<old.id)best.set(key,item);
 }
 const ranked=[...best.values()].sort((a,b)=>b.rank-a.rank||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 const supported=ranked.filter(x=>x.quality.tier>=2);
 const research=ranked.filter(x=>x.quality.tier===1);
 // No padding: two independent site signals are more useful than three weak names.
 const shown=supported.length?supported.slice(0,Math.min(3,limit)):research.slice(0,Math.min(3,limit));
 return {shown,eligible:ranked.length,siteCount:supported.length,researchCount:research.length,withheld:Math.max(0,rows.length-decided.size-ranked.length),mode:supported.length?"site":"research"};
}
