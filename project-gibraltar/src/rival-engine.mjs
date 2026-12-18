// Gibraltar stock rival engine. Read-only; no quote or stock mutations.
export const QUERIES = {
  hc: "SELECT s.id,s.model,s.status,s.category,s.capacity,s.mast,s.forks,s.eta_month, json_extract(q.payload,'$.specifications[2].value') quoted_capacity, EXISTS(SELECT 1 FROM quote_records r WHERE r.source_row=s.id) has_quote FROM stock s LEFT JOIN quote_records q ON q.source_row=s.id",
  family: "SELECT model,json_extract(payload,'$.capacityKg') kg,json_extract(payload,'$.stockCategories') cats FROM family_rules",
  ln: "SELECT id,model,type,status,json_extract(payload,'$.mast') mast,json_extract(payload,'$.forks') forks,json_extract(payload,'$.technical') technical,json_extract(payload,'$.etaDate') eta FROM logisnext_quote_v27"
};
const nominal = v => {const m=String(v??'').match(/^\s*(\d[\d,]*)\s*kg\b/i);const n=m?Number(m[1].replaceAll(',','')):null;return n>0?n:null};
const mm = v => {const m=String(v??'').match(/^\s*(\d{3,5})\s*mm\b/i);return m?Number(m[1]):null};
const stockLift=(m, mastText)=> {const t=mastText(m);return /(?:triplex|duplex|^\d{4,5}mm$)/i.test(t||'')?mm(t):null};
const tech=(r,label)=>{try{return JSON.parse(r.technical||'[]').find(t=>t.label===label)||{}}catch{return {}}};
const group=t=>/^electric-[34]w$/.test(t||'')?'electric-counterbalance':t==='lpg'?'lpg-counterbalance':t==='diesel'?'diesel-counterbalance':t;
function palletKind(category, model) {
  if(/rough terrain|scissor/i.test(category))return category.toLowerCase();
  if(/ride on/i.test(category)||/^PBP|^PBV/.test(model))return 'ride-on';
  if(/pedestrian|^Gel$/i.test(category)||/^PBF/.test(model))return 'pedestrian';
  return 'unknown';
}
function normalHc(r,families,helpers) {
  const type=helpers.classify(r.model,r.category);
  const family=families.find(f=>f.model===r.model&&(!f.cats||JSON.parse(f.cats).includes(r.category)));
  const capacity=nominal(r.capacity)||nominal(r.quoted_capacity)||((family?.kg>0)?Number(family.kg):null);
  const capSource=nominal(r.capacity)?'stock nominal':nominal(r.quoted_capacity)?'quote nominal':'family nominal reference';
  return {brand:'hangcha',model:r.model,id:r.id,type,family:group(type),status:r.status,capacity,capSource,
    power:helpers.power(r.model,r.category)||(/^electric/.test(type||'')?'Electric (chemistry to confirm)':null),
    wheels:/^electric-[34]w$/.test(type||'')?Number(type[9]):null,
    lift:type==='pallet'?null:stockLift(r.mast,helpers.mastText),liftSource:'stock mast description',
    mast:r.mast?helpers.mastText(r.mast):null,forks:r.forks||null,palletKind:type==='pallet'?palletKind(r.category,r.model):null,
    eta:r.eta_month||null,quote:r.has_quote?'Quote-ready':family?'Draft quote':'Specification pending'};
}
function normalLn(r,helpers) {
  const type=r.type==='Electric counterbalance'?'electric-'+(helpers.lnWheelCount(r.model)||'unknown')+'w':r.type==='Diesel counterbalance'?'diesel':r.type==='LPG counterbalance'?'lpg':r.type==='Powered pallet trucks'?'pallet':null;
  const capacity=nominal(tech(r,'Load Capacity').value);
  const reference=tech(r,'Lift Height'); const lift=type==='pallet'||/conflict|unaddressed/i.test(reference.state||'')?null:mm(reference.value);
  return {brand:'logisnext',model:r.model,id:r.id,type,family:r.type==='Electric counterbalance'?'electric-counterbalance':group(type),
    status:r.status.toUpperCase(),capacity,capSource:'manufacturer nominal reference',
    power:r.type==='Electric counterbalance'?(/LITHIUM CAMPAIGN/i.test(r.mast||'')?'Lithium campaign (confirm fitted)':'Electric (chemistry to confirm)'):type==='lpg'?'LPG':type==='diesel'?'Diesel':type==='pallet'?'Electric (chemistry to confirm)':null,
    wheels:helpers.lnWheelCount(r.model),lift,liftSource:'catalogue / stock-code reference � confirm fitted',
    mast:r.mast||null,forks:r.forks||null,palletKind:type==='pallet'?palletKind(r.type,r.model):null,
    eta:r.eta||null,quote:'Draft quote'};
}
// Commercial positioning is evidence-based, independent of price, residual capacity and actual duty approval.
// Identifier scope matters: Breeze and regular HC STOCK XC315/XC320 records are not interchangeable.
const SOURCES={
 breeze:'https://www.hcforklifts.co.uk/breeze/',
 xe:'https://www.hangchaeurope.com/product/detail/152',
 xeLarge:'https://www.hangchaeurope.com/product/detail/167',
 xeHeavy:'https://www.hangchaeurope.com/product/detail/190',
 xh:'https://www.hcforklifts.co.uk/electric-forklifts/xh-series-high-voltage-lithium-forklift-2-0-16-0t/',
 q:'https://mitforklift.com/en/eu/mitsubishi-essentials-range',
 qModel:'https://www.ehlers-stapler.de/rocla-agv',
 ex:'https://www.logisnext.co.uk/product/electric-counterbalance-fb25-35acn-series/',
 em4:'https://www.logisnext.co.uk/product/electric-counterbalance-fb16-20cn2-series/',
 em3:'https://www.logisnext.co.uk/product/electric-counterbalance-fb14-20cn2t-series/',
 xf:'https://www.hcforklifts.co.uk/ic-counterbalance-forklifts/1-3-5t-diesel-lpg/',
 xf2:'https://www.hcforklifts.co.uk/ic-counterbalance-forklifts/xf2-diesel-or-lpg-forklift-2-3-5t/',
 grendia:'https://www.logisnext.co.uk/product/lpg-counterbalance-fg15-35cp-series/',
 diesel:'https://www.logisnext.co.uk/intralogistic-solutions/forklifts/',
 grendiaLarge:'https://www.logisnext.co.uk/products/by-type/counterbalance-forklift-trucks/lpg-forklifts/',
 dieselLarge:'https://www.logisnext.co.uk/product/diesel-counterbalance-fd40-55cn3-series/',
 x:'https://www.hcforklifts.co.uk/electric-forklifts/x-series-electric-1-5-3-5t/'
};
const profile=(segment,label,position,source,scope='Manufacturer / distributor family positioning')=>({segment,label,position,source,scope});
export function profileFor(r){
 const m=String(r.model||'').toUpperCase(), id=String(r.id||'');
 if(r.brand==='hangcha'){
  if(/^BREEZE:/.test(id)&&['electric-counterbalance','pallet'].includes(r.family))return profile('value','Breeze · Value','Intermittent / value-led handling',SOURCES.breeze,'UK range and stock-book identifier');
  if(r.family==='electric-counterbalance'&&/^XE(?:418|420 MINI|425|430|435|438|445|450|480)$/.test(m))return profile('performance','XE · Performance','Enhanced industrial performance; confirm actual duty',m==='XE480'?SOURCES.xeHeavy:/^XE4(?:45|50)$/.test(m)?SOURCES.xeLarge:SOURCES.xe);
  if(r.family==='electric-counterbalance'&&/^XH(?:425|430|435|160)$/.test(m))return profile('high-voltage','XH · High voltage','High-voltage architecture / IC replacement concept',SOURCES.xh);
  if(r.family==='electric-counterbalance'&&/^X(?:418|425|430|435)$/.test(m))return profile('conventional-electric','X · Conventional electric','Conventional electric platform; fitted battery matters',SOURCES.x);
  // XC stock can be Breeze, light-duty, PRO or other variants. Do not assign a tier without evidence.
  if(/^(?:lpg|diesel)-counterbalance$/.test(r.family||'')&&/^XF2-(?:25|30|35)[DL]$/.test(m))return profile('industrial-productivity','XF2 · Productivity','Newer industrial platform; wet-brake stock category where listed',SOURCES.xf2);
  if(/^(?:lpg|diesel)-counterbalance$/.test(r.family||'')&&/^XF(?:18|25|30|35)[DL]$/.test(m))return profile('industrial','XF · Industrial','Outdoor industrial handling',SOURCES.xf);
 }
 if(r.brand==='logisnext'){
  if(r.family==='electric-counterbalance'&&/^FB(?:20|25|30|35)Q$/.test(m))return profile('value','ESSENTiAL · Value','Low to medium-intensity range',SOURCES.q,'Exact Q model via CESL2818 preliminary manufacturer sheet held in ATOM DNA; dealer model index: '+SOURCES.qModel);
  if(r.family==='electric-counterbalance'&&/^FB(?:25|30|35)AN-SP$/.test(m))return profile('performance','EDiA EX · Performance','Advanced controls / productivity positioning',SOURCES.ex,'Related AN family positioning; exact SP equipment requires confirmation');
  if(r.family==='electric-counterbalance'&&/^FB(?:16CN2T|18CN2|18CN2T|20N2|20N2T)$/.test(m))return profile('performance','EDiA EM · Performance','Advanced controls / productivity positioning',/T$/.test(m)?SOURCES.em3:SOURCES.em4);
  if(r.family==='lpg-counterbalance'&&/^FG(?:25|35)P$/.test(m))return profile('industrial-productivity','GRENDiA ES · Productivity','Industrial engine range with advanced productivity features',SOURCES.grendia);
  if(r.family==='diesel-counterbalance'&&m==='FD25P3')return profile('industrial-productivity','GRENDiA ES · Productivity','Industrial engine range with advanced productivity features',SOURCES.diesel);
  if(r.family==='lpg-counterbalance'&&/^FG50C?N3$/.test(m))return profile('industrial','GRENDiA EX · Industrial','Industrial higher-capacity engine family',SOURCES.grendiaLarge);
  if(r.family==='diesel-counterbalance'&&m==='FD50N3')return profile('industrial','GRENDiA EX · Industrial','Industrial higher-capacity engine family',SOURCES.dieselLarge);
 }
 return {segment:null,label:'Position to confirm',position:'Commercial duty / market positioning not verified',source:null,scope:'Insufficient variant evidence'};
}
function relation(a,b){
 const ap=a.profile,bp=b.profile;
 if(!ap?.segment||!bp?.segment)return {kind:'unverified',label:'Technical alternative',weight:-8,note:'Market positioning unverified for one or both variants'};
 const same=ap.segment===bp.segment;
 const layout=a.family!=='electric-counterbalance'||(a.wheels&&b.wheels&&a.wheels===b.wheels);
 const lift=a.family==='pallet'||(a.lift&&b.lift&&b.lift>=a.lift);
 const chemistry=v=>/lithium/i.test(v||'')?'lithium':/lead.?acid/i.test(v||'')?'lead-acid':/gel/i.test(v||'')?'gel':null;
 const ac=chemistry(a.power),bc=chemistry(b.power),chemistryConflict=ac&&bc&&ac!==bc;
 if(same&&a.capacity===b.capacity&&layout&&lift&&!chemistryConflict)return {kind:'direct',label:'Same-market candidate',weight:45,note:'Same evidenced segment, nominal capacity and comparable lift/layout; confirm fitted technology'};
 if(same)return {kind:'segment',label:'Same-market alternative',weight:25,note:'Similar family positioning, with configuration or capacity differences'};
 if(ap.segment==='value'&&bp.segment==='performance')return {kind:'performance',label:'Performance alternative',weight:-8,note:'Higher-feature family positioning, not a like-for-like value rival'};
 if(ap.segment==='performance'&&bp.segment==='value')return {kind:'value',label:'Value alternative',weight:-8,note:'Value-led range; check working intensity before considering a swap'};
 if(ap.segment==='high-voltage'||bp.segment==='high-voltage')return {kind:'different',label:'Different power architecture',weight:-15,note:'High-voltage platform compared with a different electric architecture; check charging infrastructure'};
 return {kind:'different',label:'Different market profile',weight:-12,note:'Different documented family positioning; suitability and commercial case need review'};
}

function compare(a,b,allowDue=false) {
  if(a.id===b.id&&a.brand===b.brand||a.model===b.model&&a.brand===b.brand)return null;
  if(!a.family||a.family!==b.family||!a.capacity||!b.capacity)return null;
  if(b.capacity<a.capacity||b.capacity>a.capacity*1.25)return null;
  if(b.status!=='STOCK'&&b.status!=='SHOWROOM'&&!(allowDue&&b.status==='DUE'))return null;
  if(a.family==='pallet'&&(a.palletKind==='unknown'||a.palletKind!==b.palletKind))return null;
  // If both mast configurations are known, do not shortlist a lower lift.
  if(a.lift&&b.lift&&b.lift<a.lift)return null;
  const cautions=[],reasons=[];
  let score=45-40*(b.capacity/a.capacity-1);
  if(b.capacity===a.capacity)reasons.push('Same nominal capacity');else reasons.push('Higher nominal capacity');
  if(a.family!=='pallet'){
    if(a.lift&&b.lift){score+=25-15*Math.min(1,(b.lift-a.lift)/Math.max(a.lift,1));reasons.push('Listed/reference lift meets selected height');}
    else {cautions.push('Lift height requires confirmation');}
  }
  if(a.wheels&&b.wheels){if(a.wheels===b.wheels){score+=10;reasons.push('Same wheel layout');}else cautions.push('Different wheel layout � check manoeuvrability');}
  else if(a.family==='electric-counterbalance')cautions.push('Wheel layout requires confirmation');
  const chemistry=v=>/lithium/i.test(v||'')?'lithium':/lead.?acid/i.test(v||'')?'lead-acid':/gel/i.test(v||'')?'gel':null;
  if(a.family==='electric-counterbalance'||a.family==='pallet'){
    const ac=chemistry(a.power),bc=chemistry(b.power);
    if(ac&&bc&&ac===bc){score+=10;reasons.push('Same listed battery chemistry');}
    else if(ac&&bc)cautions.push('Different battery chemistry');
    else cautions.push('Battery chemistry requires confirmation');
  }else if(a.power&&b.power&&a.power===b.power){score+=10;reasons.push('Same fuel type');}
  if(b.status==='STOCK')score+=8;else if(b.status==='DUE')cautions.push('On order � delivery date and allocation unconfirmed');else cautions.push('Showroom unit � confirm availability');
  if(b.quote!=='Specification pending')score+=2;
  if(b.eta)cautions.push('Stock timing needs checking');
  const market=relation(a,b);
  return {...b,score:score+market.weight,market,reasons,cautions};
}
// Fallback tier 2: same equipment family, but nominal capacity is missing or
// too far apart to compare like-for-like. Used only when strict matching
// finds nothing, so a selection is never left with no comparison at all.
function compareFamily(a,b) {
  if(a.id===b.id&&a.brand===b.brand||a.model===b.model&&a.brand===b.brand)return null;
  if(!a.family||a.family!==b.family)return null;
  if(b.status!=='STOCK'&&b.status!=='SHOWROOM')return null;
  if(a.family==='pallet'&&(a.palletKind==='unknown'||a.palletKind!==b.palletKind))return null;
  const cautions=['Nominal capacity could not be compared for one or both units � confirm specification directly'],reasons=['Same equipment family'];
  let score=20;
  if(a.wheels&&b.wheels){if(a.wheels===b.wheels){score+=5;reasons.push('Same wheel layout');}else cautions.push('Different wheel layout � check manoeuvrability');}
  if(b.status==='STOCK')score+=3;
  const market={kind:'family',label:'Family reference',weight:0,note:'Same equipment family; nominal capacity not available for a like-for-like comparison'};
  return {...b,score,market,reasons,cautions};
}
// Fallback tier 3: no other stock of the same family either (a true one-off
// in the catalogue). Points to other current stock as a last resort, clearly
// labelled as not a technical comparison.
function compareAny(a,b) {
  if(a.id===b.id&&a.brand===b.brand||a.model===b.model&&a.brand===b.brand)return null;
  if(b.status!=='STOCK'&&b.status!=='SHOWROOM')return null;
  const market={kind:'other',label:'Other stock',weight:0,note:'No comparable equipment family found in current stock; shown as other available stock, not a technical rival'};
  return {...b,score:b.status==='STOCK'?2:1,market,reasons:['Other current stock'],cautions:['Different equipment type � not a direct comparison']};
}
export function rankRivals(rows,brand,id) {
  rows=rows.map(r=>({...r,profile:profileFor(r)}));
  const selected=rows.find(r=>r.brand===brand&&r.id===id);
  if(!selected)return null;
  const matches=rows.map(x=>compare(selected,x)).filter(Boolean).sort((a,b)=>b.score-a.score||a.model.localeCompare(b.model,undefined,{numeric:true})||a.id.localeCompare(b.id,undefined,{numeric:true}));
  const unique=[];const seen=new Set();
  for(const m of matches){const k=m.brand+'|'+m.model;if(!seen.has(k)){unique.push(m);seen.add(k);}}
  let fallbackTier=null;
  if(!unique.length){
    const fam=rows.map(x=>compareFamily(selected,x)).filter(Boolean).sort((a,b)=>b.score-a.score||a.model.localeCompare(b.model,undefined,{numeric:true})||a.id.localeCompare(b.id,undefined,{numeric:true}));
    const famSeen=new Set();
    for(const m of fam){const k=m.brand+'|'+m.model;if(!famSeen.has(k)){unique.push(m);famSeen.add(k);}}
    if(unique.length)fallbackTier='family';
    else{
      const any=rows.map(x=>compareAny(selected,x)).filter(Boolean).sort((a,b)=>b.score-a.score||a.model.localeCompare(b.model,undefined,{numeric:true})||a.id.localeCompare(b.id,undefined,{numeric:true}));
      const anySeen=new Set();
      for(const m of any){const k=m.brand+'|'+m.model;if(!anySeen.has(k)&&anySeen.size<3){unique.push(m);anySeen.add(k);}}
      if(unique.length)fallbackTier='other';
    }
  }
  const cross=unique.find(m=>m.brand!==brand);
  // Incoming direct rivals remain separate, never counted as stock or promised for delivery.
  const orderRival=rows.filter(r=>r.status==='DUE').map(r=>compare(selected,r,true)).filter(r=>r&&r.market.kind==='direct').sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id,undefined,{numeric:true}))[0]||null;
  const best=unique[0]; const chosen=[];
  if(best)chosen.push(best);
  if(cross&&cross!==best)chosen.push(cross);
  for(const m of unique)if(chosen.length<3&&!chosen.includes(m))chosen.push(m);
  return {selected,rivals:chosen.map(({score,...r})=>r),matchedModels:unique.length,directStockModels:unique.filter(r=>r.market.kind==='direct').length,orderRival:orderRival?(({score,...r})=>r)(orderRival):null,fallbackTier};
}
export async function rivals(db,brand,id,helpers) {
  if(!['hangcha','logisnext'].includes(brand)||!id||id.length>100)return null;
  const [hc,fam,ln]=await Promise.all(Object.values(QUERIES).map(q=>db.prepare(q).all()));
  const rows=[...hc.results.map(r=>normalHc(r,fam.results,helpers)),...ln.results.map(r=>normalLn(r,helpers))];
  const ranked=rankRivals(rows,brand,id);
  if(ranked&&helpers.detail){
    await Promise.all([ranked.selected,...ranked.rivals].map(async r=>{
      try{
        const d=await helpers.detail(r);
        if(!d?.specs)return;
        const raw=Object.fromEntries(d.specs);
        const get=(...keys)=>{for(const key of keys){if(raw[key]&& !/^to be confirmed$/i.test(raw[key]))return raw[key];}return null;};
        r.detail={closed:get('Closed Height','Closed Mast Height'),freeLift:get('Free Lift','Free Lift Height'),battery:get('Battery'),forks:get('Fork Length','Forks'),features:Array.isArray(d.features)?d.features.filter(x=>typeof x==='string').slice(0,15):[],warranty:Array.isArray(d.warranty)?d.warranty.join(' '):null,basis:r.brand==='logisnext'?'Draft reference � confirm fitted':(d.tier==='ready'?'Quote specification � confirm application':'Draft reference � confirm fitted')};
      }catch{ /* An unavailable quote never hides the stock comparison. */ }
    }));
  }
  return ranked;
}
// Browse one equipment family across both brands at once, without needing
// a selected unit. Used by the cross-range compare page: pick a family and
// see every current Hangcha/Logisnext unit in it, sorted by capacity.
export async function browseStock(db,family,helpers) {
  if(!family)return null;
  const [hc,fam,ln]=await Promise.all(Object.values(QUERIES).map(q=>db.prepare(q).all()));
  const rows=[...hc.results.map(r=>normalHc(r,fam.results,helpers)),...ln.results.map(r=>normalLn(r,helpers))]
    .filter(r=>r.family===family&&(r.status==='STOCK'||r.status==='SHOWROOM'||r.status==='DUE'))
    .map(r=>({...r,profile:profileFor(r)}))
    .sort((a,b)=>(a.capacity??1e9)-(b.capacity??1e9)||a.brand.localeCompare(b.brand)||a.model.localeCompare(b.model,undefined,{numeric:true}));
  return {family,count:rows.length,rows};
}

