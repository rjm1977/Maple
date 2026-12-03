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
 won:"Won: check current", quoted:"Quoted", open:"In discussion", unknown:"Not checked"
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

export function renderServiceCoverage(company, opportunities, esc) {
 const arms = coverageFor(company,opportunities);
 const confirmed = arms.filter(a=>a.status==="supplied").length;
 const name = company.name || company.companyName || "Unnamed company";
 return `<section class="coverage-360 detailsection" aria-labelledby="coverage-title">
 <div class="coverage-heading"><div><small>COMPANY 360 / COMMERCIAL COVERAGE</small><h3 id="coverage-title">What do we supply?</h3></div><span>Tap an arm for evidence</span></div>
 <div class="coverage-grid">
 <svg viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true"><path d="M150 150L50 50M150 150L150 50M150 150L250 50M150 150L250 150M150 150L250 250M150 150L150 250M150 150L50 250"/></svg>
 <div class="coverage-hub"><small>CUSTOMER</small><b>${esc(name)}</b><span>${confirmed} of 7 confirmed supplied</span></div>
 ${arms.map(a=>`<button type="button" class="coverage-arm pos-${a.pos} is-${a.status}" data-coverage-arm="${a.id}" data-coverage-company="${esc(company.id)}"><span class="coverage-arm-title"><span aria-hidden="true">${a.icon}</span> ${a.title}</span><strong>${coverageStatuses[a.status]}</strong><span class="coverage-arm-note">${esc(a.source || "No evidence recorded")}</span></button>`).join("")}
 </div><p class="coverage-foot">A win is not proof we still supply it. “Not checked” is not a sales opportunity.</p></section>`;
}
