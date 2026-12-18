// Shared ATOM / Gibraltar quotation package contract. Publisher consumes resolved
// fields; never reconstructs a package from prose or borrows another model's mast.
export const REV = "swft-commercial-package-v1-20261217";
const hex=/^[0-9a-f]{64}$/;
const normalize=s=>String(s||"").trim().toLowerCase();
const must=(ok,message)=>{if(!ok)throw Error("Commercial package refused: "+message)};
const EXPECTED=["Quantity","Model","Rated Capacity","Lift Height","Closed Height","Free Lift","Mast Type","Hydraulic Controls","Fork Length","Carriage","Chassis Width","Tyres","Battery","Charger","Cab"];
export function validateCommercialPackage(d,p){
  must(d.packageRevision===REV && d.issueAllowed===false,"revision or issue status");
  must(d.id===p.sourceRow && d.model===p.model && d.status===p.status && d.selectable===p.draftAllowed,"stock identity");
  must(d.sourceStockDigest===p.sourceStockDigest && d.sourceProjectionDigest===p.sourceProjectionDigest && hex.test(d.sourceStockDigest) && hex.test(d.sourceProjectionDigest),"source digest");
  must(d.stockMast===p.mast && d.stockForks===p.forks,"stock configuration changed");
  must(d.specs.length===EXPECTED.length && d.specs.every(([label,v],i)=>label===EXPECTED[i] && typeof v==="string" && v.trim()),"incomplete schedule");
  must(d.fields.length===EXPECTED.length && d.fields.every((f,i)=>f.label===d.specs[i][0] && f.display===d.specs[i][1] && f.source && f.authority && f.fitmentConfirmed===false),"field provenance");
  must(d.specs[0][1]==="1" && d.specs[1][1]===p.model,"quantity/model");
  must(d.features.length<=14 && new Set(d.features.map(normalize)).size===d.features.length && d.features.every((v,i)=>v===d.featureEvidence[i]?.value && d.featureEvidence[i].classification && d.featureEvidence[i].sourceId),"feature provenance");
  must(d.additional.length===0,"extra section");
  must(!d.selectable || p.status!=="reserved","reserved");
  must(d.wheelCount===4 && d.photo?.family==="EDiA EX 4-wheel" && d.photo?.match==="verified_family","image scope");
  return d;
}
export function compileCommercialPackage({record,stock,atom,recipe}){
  const p=record.payload;
  must(record.id===stock.source_row && atom.row===record.id && p.sourceRow===record.id && p.model===stock.model && atom.identity.stockModel===p.model,"source row/model");
  must(atom.projectionDigest===p.sourceProjectionDigest && atom.stockDigest===p.sourceStockDigest,"ATOM source mismatch");
  must(atom.identity.canonicalFamily===recipe.family && recipe.models[atom.identity.canonicalModel],"model family");
  must(stock.mast===p.mast,"stock mast note");
  must(p.issueAllowed===false && !p.voltageConflict && p.draftAllowed===(p.status!=="reserved"),"draft and voltage policy");
  const model=recipe.models[atom.identity.canonicalModel], modelName=atom.identity.canonicalModel;
  const fields=[], notes=[];
  const field=(label,display,authority,source,guard)=>fields.push({label,display,authority,source,guard,fitmentConfirmed:false});
  const nominal=/^3FP(\d{3})(?:\s|$)/i.exec(stock.mast||"");
  const lift=nominal?Number(nominal[1])*10:null;
  const hyd=atom.hyd||{};
  const valve=stock.hyd?.match(/\b([34])V\/(FC|MC)\b/i),piping=stock.hyd?.match(/\b([34])V\/PT\b/i);
  const valveOK=valve && Number(valve[1])===hyd.valveWays && valve[2].toUpperCase()==="FC" && hyd.control==="fingertip";
  const pipeOK=piping && Number(piping[1])===hyd.pipingWays && hyd.mastPiping==="triplex";
  const doubleAction=/\bD\/A\s+4VFC\b/i.test(stock.hyd||"")&&valveOK&&hyd.valveWays===4;
  const mast=lift?recipe.masts.find(m=>m.model===modelName&&m.lift===lift&&m.type==="triplex"):null;
  const near=recipe.masts.filter(m=>m.model===modelName&&m.type==="triplex").sort((a,b)=>Math.abs(a.lift-lift)-Math.abs(b.lift-lift))[0];
  const includedBattery=/\bbattery\s*&\s*charger\b/i.test(stock.mast||"");
  if(includedBattery)must(p.additional.some(a=>a.value==="Battery included in stock note")&&p.additional.some(a=>a.value==="Charger included in stock note"),"inclusion evidence mismatch");
  field("Quantity","1","commercial_default","SWFT quote layout","One machine");
  field("Model",p.model,"stock_listed",recipe.stockId,"Full stock model retained; SP means Spanish manufacturing origin per user, not separate product family.");
  field("Rated Capacity",model.capacity+"kg at "+model.loadCentre+"mm","model_reference",recipe.vdiId,"Nominal rated capacity; verify actual residual load chart with fitted mast and sideshift.");
  field("Lift Height",lift?lift+"mm"+(mast?"":" nominal"):"To be confirmed",lift?"stock_code":"hold",recipe.stockId,lift?"Stock mast code "+stock.mast:"No valid mast code.");
  const source=mast?.source||recipe.mastId;
  field("Closed Height",mast?mast.closed+"mm":"To be confirmed",mast?"exact_catalogue_reference":"hold",source,mast?"Matched base-model mast; not confirmed fitted."+(mast.priorClosed?" Archived "+mast.priorClosed+"mm conflicts; confirm actual.":""):"No exact catalogue row matching stock mast code.");
  field("Free Lift",mast?mast.free+"mm":"To be confirmed",mast?"exact_catalogue_reference":"hold",source,mast?"Matched base catalogue h2/h5; actual backrest and attachment to confirm.":"No exact catalogue row matching stock mast code.");
  if(mast?.priorClosed)notes.push("Archived closed height "+mast.priorClosed+"mm conflicts with the exact base catalogue "+mast.closed+"mm. Confirm the serial-specific measurement.");
  if(!mast&&near&&lift)notes.push("Stock code nominal "+lift+"mm; different catalogue mast "+near.lift+"mm ("+near.closed+"mm closed, "+near.free+"mm free lift) NOT substituted. Ask supplier for exact mast geometry.");
  field("Mast Type",lift?"Triplex"+(pipeOK?" / "+hyd.pipingWays+"-way piping":""):"To be confirmed",lift?"stock_code":"hold",recipe.stockId,"Stock code and piping decoded; actual hose termination to confirm.");
  field("Hydraulic Controls",valveOK?(doubleAction?"4-way fingertip; D/A 4th":hyd.valveWays+"-way fingertip"):"To be confirmed",valveOK?"stock_code":"hold",recipe.stockId,valveOK?"Stock Hyd Notes: "+stock.hyd+". No specific attachment implied.":"Valve count or control type unresolved.");
  const stockFork=/^(\d{3,4})\s*mm$/i.exec(p.forks||"");
  field("Fork Length",stockFork?stockFork[1]+"mm":model.forks+"mm",stockFork?"stock_listed":"model_reference",stockFork?recipe.stockId:recipe.vdiId,stockFork?"Stock listed fork length.":"Exact catalogue base fork length; do not round 1070mm to 1100mm or claim fitted.");
  field("Carriage",model.carriageClass+" / "+model.carriageWidth+"mm + sideshift","commercial_default",recipe.userId,"Proposed sideshift; base carriage class/width, not attachment dimensions. Confirm integral vs hook-on, fitment and load chart.");
  field("Chassis Width",model.width+"mm","model_reference",recipe.vdiId,"Catalogue standard chassis; fitted wheels/configuration to confirm.");
  field("Tyres","Solid rubber","model_reference",recipe.mastId,"Base catalogue SE tyres; actual tyres and load chart to confirm.");
  field("Battery",includedBattery?model.batteryV+"V; pack included":model.batteryV+"V / "+Math.min(...model.batteryAh)+"Ah",includedBattery?"stock_listed_with_reference":"commercial_default",includedBattery?recipe.stockId:recipe.vdiId,includedBattery?"Inclusion from stock; voltage is model reference, fitted capacity and chemistry unknown.":"Lower compatible catalogue battery choice; actual battery chemistry/pack and inclusion to confirm.");
  field("Charger",includedBattery?"Included; phase TBC":"1ph or 3ph (choice)",includedBattery?"stock_listed_with_choice":"customer_choice",includedBattery?recipe.stockId:recipe.userId,"Confirm compatibility, inclusion and customer supply before issue.");
  field("Cab","Open overhead guard","commercial_default",recipe.userId,"No top cab or weather kit included by default. Check exact fitted equipment.");
  const actualHolds=p.classificationHolds.filter(h=>h.feature).map(h=>normalize(h.feature));
  const chosen=recipe.features.filter(f=>!actualHolds.includes(normalize(f.value)));
  const features=chosen.map(f=>f.value), omitted=recipe.exclusions.map(f=>({...f})); 
  for(const f of recipe.features)if(!chosen.includes(f))omitted.push({...f,reason:"Stock-specific classification hold"});
  const review=[...notes,"Confirm model-specific stock configuration and applicable residual capacity/load chart.","Confirm forks, fitted sideshift type, tyres, battery/charger and cab against serial number.","Confirm manufacturer standard equipment schedule; five family features explicitly standard, historical candidates and family design features remain proposed package items.","Price, customer, reference and warranty require approval.",...p.approvalHolds];
  const specs=fields.map(f=>[f.label,f.display]);
  const technical=fields.map(f=>({label:f.label,value:f.display,status:f.authority.replaceAll("_"," "),guard:f.guard+" Source: "+f.source}));
  const d={packageRevision:REV,recipeId:recipe.id,logisnext:true,issueAllowed:false,id:p.sourceRow,sourceDate:p.sourceDate,model:p.model,type:p.type,wheelCount:4,status:p.status,statusLabel:p.status==="stock"?"In stock":p.status==="due"?"On order":"Reserved",selectable:p.draftAllowed,sourceStockDigest:p.sourceStockDigest,sourceProjectionDigest:p.sourceProjectionDigest,stockMast:p.mast,stockForks:p.forks,heading:"New Mitsubishi "+(model.capacity/1000).toFixed(1)+"T 4-Wheel Electric Fork Truck Proposal",fields,technical,specs,features,additional:[],featureEvidence:chosen,featureEvidenceAll:chosen.concat(omitted),withheldFeatures:omitted,fullFeatures:chosen.map(f=>f.value),fullAdditional:p.additional.map(f=>f.value),featureOmitted:omitted,featurePolicy:REV,toBeConfirmed:specs.filter(([,v])=>/to be confirmed|TBC/i.test(v)),review,availability:p.status==="stock"?"2-3 weeks (subject to confirmation)":p.status==="due"?"On order - to be confirmed":"Reserved - not available for quotation",warranty:["Warranty: 1 year machine / 2 years parts (proposed SWFT terms).","Supplier warranty terms subject to confirmation."],photo:recipe.photo,etaDate:p.etaDate,standardNote:"Proposed package; confirm factory schedule",packageNote:mast?"Base catalogue dimensions; confirm actual mast, attachments and battery.":"Exact mast dimensions still to be confirmed; nominal stock code shown."};
  return validateCommercialPackage(d,p);
}

