// Shared ATOM / Gibraltar family masters. Resolve once, validate whenever rendered.
export const FAMILY_MASTER_BY_MODEL=Object.freeze({"FB16CN2T":"mit-edia-em3-commercial-master-v2","FB18CN2T":"mit-edia-em3-commercial-master-v2","FB20N2T":"mit-edia-em3-commercial-master-v2","FB18CN2":"mit-edia-em4-commercial-master-v2","FB20N2":"mit-edia-em4-commercial-master-v2","FB25AN-SP":"mit-edia-ex-commercial-master-v2","FB30AN-SP":"mit-edia-ex-commercial-master-v2","FB35AN-SP":"mit-edia-ex-commercial-master-v2","FB20Q":"logisnext-essential-q-commercial-master-v2","FB25Q":"logisnext-essential-q-commercial-master-v2","FB30Q":"logisnext-essential-q-commercial-master-v2","FB35Q":"logisnext-essential-q-commercial-master-v2","FG18N":"mit-grendia-n-commercial-master-v2","FG20CN":"mit-grendia-n-commercial-master-v2","FG20N":"mit-grendia-n-commercial-master-v2","FG25N":"mit-grendia-n-commercial-master-v2","FG35N":"mit-grendia-n-commercial-master-v2","FG25P":"mit-grendia-p-commercial-master-v2","FG35P":"mit-grendia-p-commercial-master-v2","FG50CN3":"mit-grendia-heavyLPG-commercial-master-v2","FG50N3":"mit-grendia-heavyLPG-commercial-master-v2","FD25P3":"mit-grendia-dieselP-commercial-master-v2","FD50N3":"mit-grendia-heavyDiesel-commercial-master-v2","PBV20N3":"mit-premia-pbv-commercial-master-v2","PBF20N3R":"mit-premia-pbf-commercial-master-v2","PBP20N3":"mit-premia-pbp-commercial-master-v2"});
export function compileFamilyPackage({record,workbook,atom,master,baseline,priorEX}) {
  const p=record.payload, fail=msg=>{throw Error("Commercial package refused: "+msg)}, must=(ok,msg)=>{if(!ok)fail(msg)};
  const REV="swft-family-quotation-v2-20261217", HYD="real-workbook-hydraulic-codes-20261216", USER="swft-logisnext-quotation-knowledge-20261216-v1";
  must(p.sourceRow===record.id&&p.model===record.model&&p.status===record.status&&p.issueAllowed===false&&p.draftAllowed===(p.status!=="reserved"),"source row");
  must(workbook.source_row===record.id&&workbook.model===p.model&&String(workbook.mast||'').trim()===String(p.mast||'').trim()&&workbook.source_digest===p.sourceStockDigest,"stock workbook mismatch");
  must(atom.source_row===record.id&&atom.model===p.model&&atom.source_digest===p.sourceStockDigest&&atom.payload_digest===p.sourceProjectionDigest,"ATOM projection mismatch");
  must(master.revision===REV&&master.models[p.model],"incorrect master/model");
  const model=master.models[p.model], isEX=master.parent==="EDiA EX", isQ=master.parent==="ESSENTiAL Q", isEM=master.parent.startsWith("EDiA EM"), pallet=p.type==="Powered pallet trucks", ice=/^(LPG|Diesel)/.test(p.type);
  must(!p.voltageConflict||isQ,"unresolved voltage conflict");
  must(baseline.id===record.id&&baseline.model===p.model,"baseline mismatch");
  if(isEX)must(priorEX?.id===p.sourceRow&&priorEX?.sourceProjectionDigest===p.sourceProjectionDigest,"prior EX package evidence mismatch");
  const d=JSON.parse(JSON.stringify(isEX?priorEX:baseline)), fieldMap=new Map();
  const source=(t)=>"ATOM v27 "+p.sourceProjectionDigest+" / "+(t?.evidenceState||"stock projection");
  for(const [label,value] of d.specs){const l=label==="Rated Capacity"?"Load Capacity":label, t=p.technical.find(t=>t.label===l)||d.technical?.find(t=>t.label===label), f=isEX?d.fields.find(f=>f.label===label):null;
    fieldMap.set(label,f?{...f}:{label,display:value,authority:/To be confirmed/i.test(value)?"hold":label==="Quantity"?"commercial_default":label==="Model"?"stock_listed":/stock_note|stock_code|decoded_code/.test(t?.evidenceState||"")?"stock_reference":/default/.test(t?.state||"")?"commercial_default":"model_reference",source:source(t),guard:t?.guard||"Proposed draft; serial-specific fitment not verified.",originalValue:t?.value||null,fitmentConfirmed:false})}
  const set=(label,display,authority,source,guard)=>fieldMap.set(label,{label,display,authority,source,guard,fitmentConfirmed:false});
  const get=l=>fieldMap.get(l)?.display, extra=[], notes=[];
  const listed=(v)=>p.additional.some(e=>e.value===v&&e.state==="stock_note_observation");
  const mastNote=workbook.mast||"",hydNote=workbook.hyd||"";
  const tag=mastNote.match(/^\s*(3FP|2SP)(\d{3})(?:\s|$)/i);
  const baseMastCode=tag?tag[1].toUpperCase()+tag[2]:null, nominal=tag?Number(tag[2])*10:null;
  if(isEM){
    const m=master.mast;
    set("Rated Capacity",model.ratedKg+"kg at 500mm","model_reference",model.sourceId,"Rated only; confirm fitted residual load chart.");
    if(baseMastCode===m.code){set("Lift Height",m.lift+"mm","catalogue_code_crosswalk",m.sourceId,"Nominal 4800 stock code maps provisionally to 4750mm exact family table; confirm actual mast.");set("Closed Height",m.closed+"mm","catalogue_code_crosswalk",m.catalogue,"Exact family table crosswalk; not fitted confirmation.");set("Free Lift",m.free+"mm","catalogue_code_crosswalk",m.catalogue,"Exact family table crosswalk; backrest and attachment geometry to confirm.");notes.push("3FP480 is the nominal stock code; proposed 4750mm is the documented EM catalogue mast. Confirm serial-specific fitment.");}
    else {for(const l of ["Closed Height","Free Lift"])set(l,"To be confirmed","hold",m.sourceId,"No exact stock code match for catalogue mast.");}
    set("Fork Length",model.forkMm+"mm","model_reference",model.sourceId,"Base catalogue forks; stock fitment to confirm.");
    set("Carriage",model.carriageClass+" / "+model.carriageWidthMm+"mm + sideshift","commercial_default",USER,"Proposed sideshift, base model carriage class and width; actual attachment mounting and capacity to confirm.");
    set("Chassis Width",model.widthMm+"mm","model_reference",source(p.technical.find(x=>x.label==="Chassis Width")),"Exact model catalogue width; confirm fitted chassis.");
    set("Tyres","Solid rubber","model_reference",model.sourceId,"SE model baseline, actual tyres and load chart to confirm.");
    if(/lithium campaign/i.test(mastNote)) {set("Battery","48V; pack to confirm","customer_choice",model.sourceId,"Stock notes specify lithium campaign only; actual pack/chemistry and capacity not verified.");notes.push("Lithium campaign designation does not confirm actual lithium pack, Ah or charger.");}
    else set("Battery",model.voltage+"V / "+model.defaultAh+"Ah","commercial_default",model.sourceId,"Lower compatible catalogue choice; fitment, chemistry and inclusion to confirm.");
  }
  if(isQ){
    const m=model.mast, b=model.battery;
    must(baseMastCode===m.stockCode,"Q exact mast code mismatch");
    set("Rated Capacity",model.nominalKg+"kg at "+model.lcMm+"mm","model_reference",model.sourceId,"Nominal model rating at load centre, not lift-height capacity.");
    set("Residual at Lift Height",m.withSS500+"kg at 500mm","preliminary_catalogue_chart",model.sourceId,"Chart assumes sideshift and super-elastic tyres; verify fitted load chart and load centre before use.");
    for(const [l,val] of [["Lift Height",m.tableLiftMm],["Closed Height",m.closedMm],["Free Lift",m.freeMm]])set(l,val+"mm","exact_model_catalogue_reference",model.sourceId,"CESL2818 model and matching mast code table; actual setup to confirm.");
    set("Fork Length",model.forkMm+"mm","model_reference",model.sourceId,"Base catalogue forks.");
    set("Carriage","Sideshift; "+model.baseCarriageMm+"mm base","commercial_default",model.sourceId,"Brochure shows standard hook-on sideshift; carriage width is base, not actual attachment width.");
    set("Chassis Width",model.widthMm+"mm","model_reference",model.sourceId,"Exact Q model VDI reference.");
    set("Tyres","Super elastic","model_reference",model.sourceId,"Preliminary catalogue residual chart uses SE tyres; actual fitment to confirm.");
    set("Battery","Lithium LFP "+b.voltageV+"V, "+b.defaultAh+"Ah","commercial_default",model.sourceId,"Exact Q model lower catalogue LFP capacity; confirm actual pack, inclusion and compatible charger.");
    if(p.voltageConflict)notes.push("Older related-brand voltage conflict superseded for model baseline by exact Logisnext CESL2818; fitted voltage remains unconfirmed.");
    if(m.tableLiftMm!==m.nominalCodeMm)notes.push("Nominal "+m.nominalCodeMm+"mm stock code corresponds provisionally to "+m.tableLiftMm+"mm exact catalogue table.");
    const ss=mastNote.match(/\bSS(100|110)\b/i);if(ss)notes.push("Stock sideshift code SS"+ss[1]+" retained; attachment width/mounting require supplier confirmation.");
    if(/\bROOF\b/i.test(mastNote))set("Cab","Open guard + roof","stock_reference",HYD,"ROOF stock note; roof protection material and fitment to confirm.");
  }
  if(ice&&model.dualWidth){
    set("Chassis Width",model.width+"mm (single)","proposed_base_configuration",model.sourceId,"Single-wheel catalogue chassis proposed, not confirmed stock; alternative dual width "+model.dualWidth+"mm; verify actual wheels.");
    set("Carriage",model.carriage.replace(/\s+mm/g,"mm")+" + sideshift","commercial_default",model.sourceId,"Base catalogue carriage combined with proposed SWFT sideshift; attachment fitment and residual capacity require confirmation.");
    notes.push("Width shown is single-wheel catalogue baseline; actual single/dual wheels require confirmation.");
    if(master.name==="GRENDiA LPG P")notes.push("August 2026 VDI base carriage 1024mm retained instead of older 1000mm reference; actual carriage and sideshift require confirmation.");
  }
  if(ice&&!model.dualWidth&&/Solid rubber/.test(get("Tyres"))&&/Pneumatic \(L\/L\)/.test(model.tyres||"")){set("Tyres","Solid rubber (proposed)","commercial_default",model.sourceId,"Historical N-series equipment schedule supports solids; model VDI base lists pneumatic. Confirm actual fitted tyres.");notes.push("Tyre baseline conflict retained; proposed solids are not confirmed fitted.");}
  if(ice&&!tag){for(const l of ["Lift Height","Closed Height","Free Lift","Mast Type"])set(l,"To be confirmed","hold",HYD,"Stock Mast Notes blank; no default mast or borrowed geometry.");}
  if(ice&&/\bFR\+\s*TP\b/i.test(hydNote))set("Cab","Front screen + roof","stock_code_candidate",HYD,"Historical FR+TP decode; exact weather package to confirm; not full cab.");
  if(!pallet&&!isEX){
    const valMatches=[...hydNote.matchAll(/\b([34])V\/(FC|MC)\b/gi)],pipeMatches=[...hydNote.matchAll(/\b([34])V\/PT\b/gi)], h=atom.hyd?JSON.parse(atom.hyd):null;
    if(valMatches.length===1&&h&&Number(valMatches[0][1])===h.valveWays&&(valMatches[0][2].toUpperCase()==="FC"?"fingertip":"manual")===h.control){set("Hydraulic Controls",h.valveWays+"-way "+h.control,"decoded_stock_code",HYD,"Actual stock Hyd Notes "+hydNote+"; decoded model configuration, not inspection.");}
    else if(valMatches.length)notes.push("Hydraulic valve code did not independently match ATOM decode; hold control selection.");
    if(pipeMatches.length===1&&h&&Number(pipeMatches[0][1])===h.pipingWays&&h.mastPiping==="triplex"&&tag?.[1].toUpperCase()==="3FP")set("Mast Type","Triplex / "+h.pipingWays+"-way piping","decoded_stock_code",HYD,"Stock mast/piping code independently matches ATOM; pipe termination to confirm.");
  }
  if(pallet){
    set("Load Capacity","2000kg at 600mm","model_reference",model.sourceId,"Nominal model rating, not actual capacity with nonstandard forks; confirm application and actual load chart.");
    const length=mastNote.match(/\b(\d{4})mm\s+forks\b/i)||mastNote.match(/^L(\d{4})S\d+/i)||hydNote.match(/^(\d{4})\s*x\s*\d{3}$/i);
    if(length)set("Fork Length",length[1]+"mm","stock_code_candidate",HYD,"Derived from selected stock dimension note; actual measurement to confirm.");
    const spread=mastNote.match(/F\/W(\d{3})/i)||hydNote.match(/^\d{4}\s*x\s*(\d{3})$/i);
    if(spread)set("Outside Fork Width",spread[1]+"mm","stock_code_candidate",HYD,"Derived from stock fork width note; actual dimension to confirm.");
    else set("Outside Fork Width",model.baseForkSpreadMm+"mm base","model_reference",model.sourceId,"Catalogue baseline only; stock spread unknown.");
    if(length&&Number(length[1])!==model.baseForkMm){set("Turning Radius","To be confirmed","hold",model.sourceId,"Nonstandard stock fork length; do not transfer base turning radius.");notes.push("Special fork length "+length[1]+"mm: confirm turning radius, fork spread and actual load capacity.");}
    const platform=p.model==="PBF20N3R"?"Fixed rear-entry":p.model==="PBV20N3"?"Folding platform":"Pedestrian";
    set("Platform",platform,"model_reference",model.sourceId,"Exact platform model design; not swapped with other PREMiA variants.");
    if(listed("Battery included in stock note"))set("Battery","24V; pack included","stock_listed_with_reference",HYD,"Inclusion listed, exact capacity and chemistry unknown.");
    else if(p.model!=="PBP20N3")set("Battery","24V; Ah to confirm","hold",model.sourceId,"Battery voltage family reference, chassis and chemistry unknown; do not decode BC400 or choose capacity across variants.");
    if(/\bBC400\b/i.test(hydNote))notes.push("BC400 stock code unresolved; not decoded as battery capacity or charger.");
  }
  if(fieldMap.has("Charger")&&!isEX){set("Charger",listed("Charger included in stock note")?"Included; phase TBC":"1ph or 3ph (choice)",listed("Charger included in stock note")?"stock_listed_with_choice":"customer_choice",listed("Charger included in stock note")?HYD:USER,"Customer supply choice only; verify battery/charger compatibility and inclusion, not assurance both options are available.");}
  const mastValue=get("Mast Type"), controls=fieldMap.get("Hydraulic Controls");
  // Specs have one extra stock-specific row, inserted consistently, not a second feature section.
  const labels=d.specs.map(x=>x[0]).filter(x=>x!=="Hydraulic Controls");
  if(controls)labels.splice(labels.indexOf("Mast Type")+1,0,"Hydraulic Controls");
  const fields=labels.map(l=>fieldMap.get(l));must(fields.every(Boolean),"missing schedule field");
  const holds=new Set(p.classificationHolds.map(h=>String(h.feature||"").toLowerCase()));
  const features=master.features.filter(f=>!holds.has(f.value.toLowerCase())&&(!f.minLiftExclusive||Number((get("Lift Height")||"").match(/\d+/)?.[0])>f.minLiftExclusive)).map(f=>{
    let v=f.value;
    if(f.slot==="drive"){must(model.tractionMotorKw?.length===2&&model.tractionMotorKw[0]===model.tractionMotorKw[1],"motor evidence");v="Twin "+model.tractionMotorKw[0]+"kW AC Drive Motors";}
    if(f.slot==="lift"){must(model.liftMotorKw>0,"lift motor evidence");v=model.liftMotorKw+"kW Lift Motor";}
    if(f.slot==="engine"){must(model.engineKw>0,"engine power evidence");v=model.engineKw+"kW "+(p.type.startsWith("LPG")?"LPG":"Diesel")+" Engine";}
    return {...f,value:v,master:master.id};
  });
  const omitted=[...(isEX?d.withheldFeatures||[]:d.withheldFeatures||[])].filter(f=>!features.some(x=>x.value.toLowerCase()===String(f.value||"").toLowerCase()));
  d.packageRevision=REV;d.recipeId=master.id;d.commercialFamily=master.parent;d.commercialMaster={family:master.name,revision:REV};d.logisnext=true;d.issueAllowed=false;d.sourceStockDigest=p.sourceStockDigest;d.sourceProjectionDigest=p.sourceProjectionDigest;d.stockMast=p.mast;d.stockForks=p.forks;d.stockHyd=workbook.hyd;d.id=record.id;d.model=p.model;d.status=p.status;d.selectable=p.draftAllowed;d.type=p.type;d.photo=model.photo;d.fields=fields;d.specs=fields.map(f=>[f.label,f.display]);d.technical=fields.map(f=>({label:f.label,value:f.display,status:f.authority.replaceAll("_"," "),guard:f.guard+" Source: "+f.source}));d.features=features.map(f=>f.value);d.additional=[];d.featureEvidence=features;d.featureEvidenceAll=features.concat(omitted);d.withheldFeatures=omitted;d.fullFeatures=d.features;d.fullAdditional=p.additional.map(x=>x.value);d.featureOmitted=omitted;d.featurePolicy=REV;d.toBeConfirmed=d.specs.filter(([,v])=>/to confirm|to be confirmed|TBC/i.test(v));d.review=[...new Set([...notes,...(d.review||[]),"Selected model/family catalogue and commercial equipment only; not confirmed fitted.","Price, warranty, stock availability and application require approval."])];d.standardNote="Proposed package; confirm factory schedule";
  d.packageNote=isQ?"Preliminary residual chart with sideshift/SE tyres; verify fitted load chart.":pallet?"Nonstandard forks: confirm actual load chart, turning radius and battery.":ice&&model.dualWidth?"Single-wheel base width proposed; confirm actual wheels and mast.":isEM?"Catalogue mast based on stock code; confirm actual fitment.":isEX?d.packageNote:"Catalogue/stock references; confirm serial-specific equipment.";
  return d;
}
export function validateFamilyPackage(d,p,modelToMaster){
 const fail=m=>{throw Error("Commercial package refused: "+m)}, must=(ok,m)=>{if(!ok)fail(m)}, hex=/^[0-9a-f]{64}$/;
 must(d.packageRevision==="swft-family-quotation-v2-20261217"&&d.issueAllowed===false,"revision or issue status");
 must(d.id===p.sourceRow&&d.model===p.model&&d.status===p.status&&d.selectable===p.draftAllowed&&d.type===p.type,"stock identity");
 must(d.recipeId===modelToMaster[p.model],"wrong family recipe");
 must(d.sourceStockDigest===p.sourceStockDigest&&d.sourceProjectionDigest===p.sourceProjectionDigest&&hex.test(d.sourceStockDigest)&&hex.test(d.sourceProjectionDigest)&&d.stockMast===p.mast&&d.stockForks===p.forks,"stale provenance");
 const pallet=p.type==="Powered pallet trucks", q=/^FB(20|25|30|35)Q$/.test(p.model), electric=p.type.startsWith("Electric");
 const labels=pallet?["Quantity","Model","Load Capacity","Fork Length","Outside Fork Width","Lowered Fork Height","Raised Fork Height","Overall Width","Turning Radius","Platform","Battery","Charger"]:["Quantity","Model","Rated Capacity",...(q?["Residual at Lift Height"]:[]),"Lift Height","Closed Height","Free Lift","Mast Type",...(d.specs.some(([l])=>l==="Hydraulic Controls")?["Hydraulic Controls"]:[]),"Fork Length","Carriage","Chassis Width","Tyres",...(electric?["Battery","Charger"]:["Engine","Fuel"]),"Cab"];
 must(d.specs.length===labels.length&&d.specs.every(([l,v],i)=>l===labels[i]&&typeof v==="string"&&v.trim())&&d.specs[0][1]==="1"&&d.specs[1][1]===p.model,"incomplete schedule");
 must(d.fields.length===labels.length&&d.fields.every((f,i)=>f.label===d.specs[i][0]&&f.display===d.specs[i][1]&&f.authority&&f.source&&f.fitmentConfirmed===false),"field provenance");
 must(d.features.length>=8&&d.features.length<=14&&new Set(d.features.map(v=>v.toLowerCase())).size===d.features.length&&d.features.every((v,i)=>v===d.featureEvidence[i]?.value&&d.featureEvidence[i].classification&&d.featureEvidence[i].sourceId&&!v.includes("{{")),"feature provenance");
 must(d.additional.length===0&&(!d.selectable||p.status!=="reserved"),"reserved or additional section");
 must(pallet?!d.features.some(v=>/^sideshift$/i.test(v)):d.features.some(v=>/^sideshift$/i.test(v)),"sideshift scope");
 const wheel=/^FB(?:16CN2T|18CN2T|20N2T)$/.test(p.model)?3:electric?4:null;
 must(d.wheelCount===wheel&&d.photo&&(!electric||!d.photo.family||!d.photo.family.includes(wheel===3?"4-wheel":"3-wheel")),"wheel/photo scope");
 if(!pallet&&!p.mast)must(["Lift Height","Closed Height","Free Lift","Mast Type"].every(l=>d.specs.find(x=>x[0]===l)[1]==="To be confirmed"),"invented mast");
 return d;
}

