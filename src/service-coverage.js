import {addressOf,accountUrl,hasPin,directionsUrl,sitesFor,siteFor} from "./account-locations.js";
import {validDate} from "./intelligence.js";
import {category} from "./performance.js";

export const coverageArms = [
 {id:"sales",title:"Equipment sales",scope:"New and used forklifts and warehouse equipment. CAT, JCB, Combilift, Aisle-Master, AUSA, Baoli, Hangcha, Green Power and MIMA.",pos:"nw",icon:"▦"},
 {id:"hire",title:"Hire",scope:"Short- and long-term hire, including recurring hire arrangements.",pos:"n",icon:"↔"},
 {id:"care",title:"Service & LOLER",scope:"All-makes servicing, maintenance, breakdown support and LOLER / Thorough Examinations. Confirm which of these we actually provide.",pos:"ne",icon:"✚"},
 {id:"parts",title:"Parts & pallet trucks",scope:"Parts, powered pallet trucks and manual pallet trucks.",pos:"e",icon:"◇"},
 {id:"training",title:"Training",scope:"Operator and refresher training.",pos:"se",icon:"◎"},
 {id:"projects",title:"Surveys, demos & finance",scope:"Site surveys, demonstrations, finance, contract hire, part exchange and valuations.",pos:"s",icon:"▤"},
 {id:"specialist",title:"Specialist equipment",scope:"Attachments, storage, racking, telehandlers, rough-terrain forklifts and wider plant equipment.",pos:"sw",icon:"⬡"}
];

export const coverageStatuses = {
 supplied:"We supply", external:"Other supplier", gap:"Confirmed gap",
 mixed:"Mixed by site", won:"Won: check current", quoted:"Quoted", open:"In discussion", unknown:"Not checked"
};
export const manualCoverageStatuses = ["supplied","external","gap"];
const legacy = {Trucks:"sales",Hire:"hire",Service:"care",Examination:"care",Parts:"parts",Training:"training",Warehouse:"specialist"};
const allowed = new Set(coverageArms.map(x=>x.id));
const stage = o => String(o.stage || o.status || "").trim().toLowerCase();
const isWon = o => ["won","won / closed"].includes(stage(o));
const isClosed = o => isWon(o) || ["lost","deferred","closed","cancelled","canceled"].includes(stage(o));
const isQuoted = o => !isClosed(o) && (["quoted","negotiation"].includes(stage(o)));
export const evidenceText = v => typeof v === "string" ? v.trim().slice(0,240) : "";
const str = v => typeof v === "string" ? v : "";

export function coverageFor(company, opportunities) {
 const deals = opportunities.filter(o => o.companyId === company.id);
 return coverageArms.map(arm => {
  const matching = deals.filter(o => {
   if (allowed.has(o.coverageArm)) return o.coverageArm === arm.id;
   const kind = String(o.kind || "").trim().toLowerCase();
   if (!o.commercialCategory && kind === "contract hire") return arm.id === "projects";
   return legacy[category(o)] === arm.id;
  });
  const open = matching.filter(o => !isClosed(o) && (stage(o) || o.quotedAt));
  const quotes = open.filter(isQuoted);
  const wins = matching.filter(isWon);
  const saved = company.serviceCoverage?.[arm.id];
  const manual = saved && manualCoverageStatuses.includes(saved.status) && evidenceText(saved.note) ? saved : null;
  const status = manual?.status || (quotes.length ? "quoted" : open.length ? "open" : wins.length ? "won" : "unknown");
  const source = manual?.note || str((quotes[0] || open[0] || wins[0])?.title || (quotes[0] || open[0] || wins[0])?.name);
  return {...arm,status,source,manual,quotes:quotes.length,open:open.length,wins:wins.length,deals:matching};
 });
}

const labelSite=s=>s.name||s.town||s.postcode||"Unnamed site";
const openTask=t=>!["completed","closed","done","cancelled","canceled"].includes(String(t.status||"").toLowerCase());
const displayDate=d=>validDate(d)?new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(d+"T12:00:00Z")):"";
const titleOf=o=>o.title||o.name||"Opportunity";
const contactName=c=>[c?.name,c?.jobTitle].filter(Boolean).join(" · ");
const tel=c=>{const p=String(c?.phone||"").trim().replace(/[^+0-9]/g,"");return /^\+?[0-9]{6,18}$/.test(p)?"tel:"+p:"";};
const isLink=(r,cid,sid)=>r.companyId===cid&&(!sid||r.siteId===sid);

export function coverageModel(state,company,sid="",today=""){
 const sites=sitesFor(state.sites,company.id),site=siteFor(sites,company.id,sid),scope=site?.id||"";
 const contacts=state.contacts.filter(r=>r.companyId===company.id);
 const scopedContacts=contacts.filter(r=>!scope||r.siteId===scope);
 const main=scopedContacts.find(c=>c.isPrimary)||scopedContacts[0]||null;
 const deals=state.opportunities.filter(r=>isLink(r,company.id,scope));
 const rows=coverageFor({...company,serviceCoverage:site?site.serviceCoverage:company.serviceCoverage},deals);
 const each=sites.map(s=>({id:s.id,label:labelSite(s),rows:coverageFor({...company,serviceCoverage:s.serviceCoverage},state.opportunities.filter(o=>isLink(o,company.id,s.id)))}));
 const options=rows.map(arm=>{
  const siteRows=each.map(s=>({...s.rows.find(a=>a.id===arm.id),label:s.label,siteId:s.id}));
  const known=siteRows.filter(x=>x.manual);
  const kinds=new Set(known.map(x=>x.status));
  if(!site&&kinds.size>1)return {...arm,status:"mixed",source:known.slice(0,2).map(x=>x.label+": "+coverageStatuses[x.status].toLowerCase()).join(" · "),siteRows};
  if(!site&&!arm.manual&&known.length){
   return {...arm,status:known[0].status,source:known.length+" of "+sites.length+" sites confirmed · "+known[0].label,siteRows};
  }
  return {...arm,siteRows:site?[]:siteRows};
 });
 const tasks=state.tasks.filter(t=>isLink(t,company.id,scope)&&openTask(t)).sort((a,b)=>String(a.dueDate||"9999").localeCompare(b.dueDate||"9999"));
 const focus=[];
 const areas=site?[{siteId:site.id,label:labelSite(site),rows}]:[{siteId:"",label:"Account",rows},...each.map(x=>({...x,siteId:x.id}))];
 const maxDate=validDate(today)?Date.parse(today)+90*86400000:0;
 for(const area of areas)for(const arm of area.rows){
  const m=arm.manual;
  if(!m||!validDate(m.reviewDate)||!validDate(today)||Date.parse(m.reviewDate)>maxDate||Date.parse(m.reviewDate)<Date.parse(today)-90*86400000)continue;
  const end=m.dateKind==="agreement-end",days=Math.round((Date.parse(m.reviewDate)-Date.parse(today))/86400000);
  focus.push({date:m.reviewDate,days,siteId:area.siteId,armId:arm.id,kind:end?"Agreement end":"Review date",title:area.label+" · "+arm.title+(end?" agreement end":" review"),note:m.note,contact:contacts.find(c=>c.id===m.contactId)});
 }
 focus.sort((a,b)=>a.date.localeCompare(b.date));
 const agreed=tasks[0];
 return {site,sites,scope,rows:options,contacts,main,tasks,agreed:agreed||null,focus:focus[0]||null,equipment:state.equipment.filter(r=>isLink(r,company.id,scope)),locations:coverageLocations(state,company)};
}
export function coverageLocations(state,company){
 const sites=sitesFor(state.sites,company.id);
 const primary={id:"",number:1,label:"Company address",record:company,count:null};
 const listed=sites.map(s=>({id:s.id,label:labelSite(s),record:s,count:state.equipment.filter(e=>isLink(e,company.id,s.id)).length}));
 const same=sites.some(s=>addressOf(company)&&addressOf(s)&&addressOf(company).toLowerCase()===addressOf(s).toLowerCase()||hasPin(company)&&hasPin(s)&&Number(company.lat)===Number(s.lat)&&Number(company.lng)===Number(s.lng));
 const include=!same&&(hasPin(company)||addressOf(company)||!sites.length);
 return [...(include?[primary]:[]),...listed].map((loc,i)=>({...loc,number:i+1}));
}
const pickAttrs=(sid,esc)=>' data-coverage-site="'+esc(sid)+'"';
const armAttrs=(company,arm,esc)=>' data-coverage-arm="'+arm.id+'" data-coverage-company="'+esc(company.id)+'"';
function drawPlot(locations,scope,esc){
 const points=locations.filter(loc=>hasPin(loc.record));
 if(!points.length)return '<div class="coverage-plot coverage-map-empty">No saved map pins yet. Locate these records in Road Mode first.</div>';
 const xs=points.map(x=>Number(x.record.lng)),ys=points.map(x=>Number(x.record.lat)),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const at=(v,min,max)=>max===min?50:14+(v-min)/(max-min)*72;
 return '<div class="coverage-plot" aria-label="Saved pin positions, no basemap">'+points.map((loc,i)=>'<button type="button" class="coverage-plot-pin '+(loc.id===scope?"selected":"")+'"'+pickAttrs(loc.id,esc)+' title="'+esc(loc.label)+'" aria-label="Map pin '+loc.number+': '+esc(loc.label)+'" style="left:'+at(xs[i],minX,maxX)+'%;top:'+(100-at(ys[i],minY,maxY))+'%">'+loc.number+'</button>').join("")+'<span>Saved pin positions · basemap unavailable until loaded</span></div>';
}
export function renderCoverageArmPanel(arm,model,company,state,esc){
 if(!arm)return '<aside class="coverage-evidence"><small>SERVICE EVIDENCE</small><h4>Open a service arm</h4><p>See the recorded supplier, relevant contact and underlying note. Unknown is not a gap.</p></aside>';
 const manual=arm.manual,ct=model.contacts.find(c=>c.id===manual?.contactId);
 const activity=state.activities.find(a=>a.id===manual?.activityId&&a.companyId===company.id&&(!model.scope||a.siteId===model.scope));
 const row=(label,val)=>'<div class="coverage-evidence-row"><span>'+label+'</span><b>'+esc(val||"Not recorded")+'</b></div>';
 const href=tel(ct);
 const sites=arm.siteRows?.filter(x=>x.manual||x.status!=="unknown")||[];
 return '<aside class="coverage-evidence" aria-label="Service evidence"><small>SELECTED ARM / '+esc(model.site?labelSite(model.site):"All sites")+'</small><h4>'+arm.title+'</h4><p><strong>'+esc(coverageStatuses[arm.status])+'</strong></p>'
 +row("Service contact",contactName(ct))+row("Current supplier",manual?.status==="supplied"?"Us":manual?.supplier)+row(manual?.dateKind==="agreement-end"?"Agreement ends":"Review date",displayDate(manual?.reviewDate))
 +(manual?'<p class="coverage-note">'+esc(manual.note)+(manual.checkedAt?'<small>Checked '+esc(displayDate(String(manual.checkedAt).slice(0,10)))+'</small>':'')+'</p>':'')
 +(sites.length?'<ul class="coverage-evidence-sites">'+sites.map(s=>'<li><button type="button" class="coverage-link"'+pickAttrs(s.siteId,esc)+'>'+esc(s.label)+'</button> · '+esc(coverageStatuses[s.status])+'</li>').join("")+'</ul>':'')
 +(arm.deals.length?'<ul class="coverage-evidence-sites">'+arm.deals.slice(0,4).map(o=>'<li><button type="button" class="coverage-link" data-opp-edit="'+esc(o.id)+'">'+esc(titleOf(o))+'</button> · '+esc(o.stage||o.status||"Stage unknown")+'</li>').join("")+'</ul>':'')
 +'<div class="coverage-actions">'+(activity?'<button type="button" class="coverage-chip" data-coverage-note="'+esc(activity.id)+'">Open '+(activity.type==="call"?"call note":"evidence note")+'</button>':'')+(href?'<a class="coverage-chip" href="'+esc(href)+'">Call '+esc(ct.name||"contact")+'</a>':'')+'<button type="button" class="coverage-chip" data-coverage-call="'+esc(ct?.id||'')+'">Record call</button><button type="button" class="coverage-chip" data-coverage-edit="'+arm.id+'" data-coverage-company="'+esc(company.id)+'">Confirm coverage</button></div></aside>';
}
export function renderServiceCoverage(company,state,selection,today,esc,options={}){
 const model=coverageModel(state,company,selection.site,today);
 const {site,scope,rows,focus,main,equipment,locations,agreed}=model;
 const active=rows.find(r=>r.id===(selection.arm||(!focus?.siteId||focus.siteId===scope?focus?.armId:"")));
 const name=company.name||company.companyName||"Unnamed company";
 const nav=tel(main),label=site?labelSite(site):"All sites";
 const time=focus?.days===0?"today":focus?.days<0?Math.abs(focus.days)+" days overdue":focus?.days>=14&&focus.days%7===0?"in "+focus.days/7+" weeks":focus?"in "+focus.days+" days":"";
 const focusHtml=focus?'<div class="coverage-why"><div><small>WHY NOW?</small><h4>'+esc(focus.title)+' · '+esc(displayDate(focus.date))+' ('+time+')</h4><p>'+esc(focus.note)+(focus.contact?' · Speak to '+esc(focus.contact.name):'')+'</p></div><button type="button" class="coverage-chip coverage-cta" data-coverage-focus="'+focus.armId+'" data-coverage-focus-site="'+esc(focus.siteId)+'">Prepare call</button></div>':
 agreed?'<div class="coverage-why"><div><small>NEXT AGREED ACTION</small><h4>'+esc(agreed.title||"Follow-up")+'</h4><p>'+esc(displayDate(agreed.dueDate)||"No date recorded")+'</p></div><button type="button" class="coverage-chip" data-task-outcome="'+esc(agreed.id)+'">Open action</button></div>':'';
 return '<section class="coverage-360 detailsection" aria-labelledby="coverage-title"><div class="coverage-heading"><div><small>COMPANY 360 / COMMERCIAL COVERAGE</small><h3 id="coverage-title">What do we supply?</h3></div><span>'+esc(label)+'</span></div>'
 + (options.compactOverview?'':'<div class="coverage-sites" aria-label="Select a customer site">'+[{id:"",name:"All sites"},...model.sites].map(s=>'<button type="button" class="coverage-chip"'+pickAttrs(s.id,esc)+' aria-pressed="'+(scope===s.id)+'">'+esc(s.id?labelSite(s):"All sites")+'</button>').join("")+'</div>'+focusHtml)
 +'<div class="coverage-workspace"><div class="coverage-grid">'
 +'<svg viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true"><path d="M150 150L50 50M150 150L150 50M150 150L250 50M150 150L250 150M150 150L250 250M150 150L150 250M150 150L50 250"/></svg>'
 +'<div class="coverage-hub"><small>'+esc(site?"SELECTED LOCATION":"CUSTOMER")+'</small><b>'+esc(site?labelSite(site):name)+'</b><span>'+esc([site?(site.town||site.postcode):(company.town||company.postcode),equipment.length+" fleet record"+(equipment.length===1?"":"s")].filter(Boolean).join(" · "))+'</span>'+(main?'<span>'+esc(contactName(main))+'</span>':'')+(nav?'<a class="coverage-chip" href="'+esc(nav)+'">Call '+esc(main.name||"contact")+'</a>':'')+'</div>'
 + rows.map(a=>'<button type="button" class="coverage-arm pos-'+a.pos+' is-'+a.status+'"'+armAttrs(company,a,esc)+' aria-pressed="'+(active?.id===a.id)+'"><span class="coverage-arm-title"><span aria-hidden="true">'+a.icon+'</span> '+a.title+'</span><strong>'+coverageStatuses[a.status]+'</strong><span class="coverage-arm-note">'+esc(a.source||"No evidence recorded")+'</span></button>').join("")
 +'</div>'+renderCoverageArmPanel(active,model,company,state,esc)+'</div>'
 +'<div class="coverage-location-head"><div><h4>Sites & directions</h4><p>Same saved locations as Road Mode. Unmapped sites are listed, not guessed.</p></div><a class="coverage-chip" href="'+esc(accountUrl("/road.html",company.id,scope))+'">Open Road Mode</a></div>'
 +'<div class="coverage-location-grid"><div id="coverage-map">'+drawPlot(locations,scope,esc)+'<div class="coverage-map-live" hidden inert aria-hidden="true" aria-label="Customer locations map"></div></div><div class="coverage-location-list">'+locations.map(loc=>{const r=loc.record,url=directionsUrl(r);return '<article><button type="button" class="coverage-chip"'+pickAttrs(loc.id,esc)+' aria-pressed="'+(loc.id===scope)+'">'+loc.number+' · '+esc(loc.label)+'</button>'+(url?'<a class="coverage-link" href="'+esc(url)+'" target="_blank" rel="noopener">Directions</a>':'')+'<small>'+esc([addressOf(r),loc.count!==null?loc.count+" fleet record"+(loc.count===1?"":"s"):"",hasPin(r)?(r.geocodedPostcode?"Approximate postcode position":"Saved pin"):"No saved pin"].filter(Boolean).join(" · "))+'</small>'+(loc.id&&loc.id===scope&&equipment.length?'<ul>'+equipment.map(e=>'<li>'+esc([e.make,e.model||e.name].filter(Boolean).join(" ")||"Equipment")+'</li>').join("")+'</ul>':'')+'</article>';}).join("")+'</div></div>'
 +'<p class="coverage-foot">A past win is not proof we still supply a service. Accounts or records without a site are not assigned to a depot by guesswork.</p></section>';
}
