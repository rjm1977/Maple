// V32 dated sales refinement, layered on digest-validated V31 packages.
// No inferred fitment; candidates are supplier-verification questions, not fitted facts.
export const REV="gibraltar-commercial-polish-v32-20261217";
export const MAST_CANDIDATES=Object.freeze({
 "FB25AN-SP|3FP480":{nominal:4800,lift:4750,closed:2145,free:1090,mast:"Triplex",source:"https://mitforklift.com/dealers/shared/downloads/CESM2151.pdf#page=7",basis:"FB25AN catalogue triplex row, standard carriage and SE tyres; SP stock and nominal code mapping unconfirmed."},
 "FB35AN-SP|3FP600":{nominal:6000,lift:5990,closed:2755,free:1710,mast:"Triplex",source:"https://mitforklift.com/dealers/shared/downloads/CESM2151.pdf#page=7",basis:"FB35AN catalogue triplex row with load backrest; SP stock and nominal code mapping unconfirmed.",ratedChartKg:2875,chartCentreMm:500},
 "FG50N3|2SP400":{nominal:4000,lift:4060,closed:2850,free:160,mast:"Simplex",source:"https://mitforklift.com/dealers/shared/downloads/CESM2019.pdf#page=7",basis:"FG50N3 catalogue simplex row, standard backrest; exact 2SP400 mapping unconfirmed."}
});
export const HEAVY_FEATURES=Object.freeze(["Grammer Full-Suspension Seat","Fully Hydrostatic Steering","Multifunction LCD Display"]);
const LPG_SOURCE="https://www.mitsubishi-forklift.co.uk/products/mitsubishi-grendia-ex-fg55n3-diesel-powered-forklift-trucks", DIESEL_SOURCE="https://www.logisnext.co.uk/product/diesel-counterbalance-fd40-55cn3-series/";
const FG35P_SOURCE="https://es.scribd.com/document/1074373077/CSSM2620";
export function refinePackage(base,p){
 const d=JSON.parse(JSON.stringify(base)), mastCode=String(d.stockMast||"").match(/^\s*(3FP\d{3}|2SP\d{3})(?:\s|$)/i)?.[1]?.toUpperCase()||null, c=MAST_CANDIDATES[d.model+"|"+mastCode];
 const heavy=["FG50N3","FG50CN3","FD50N3"].includes(d.model);
 const must=(ok,msg)=>{if(!ok)throw Error("V32 refinement refused: "+msg)};
 must(d.model===p.model&&d.id===p.sourceRow&&d.issueAllowed===false&&d.status===p.status&&d.stockMast===p.mast,"identity");
 d.refinementRevision=REV;
 // Only independently sourced current family design features; all remain proposed.
 if(heavy){
   must(d.features.length===11,"heavy baseline changed");
   const src=d.model.startsWith("FG")?LPG_SOURCE:DIESEL_SOURCE;
   for(const value of HEAVY_FEATURES){
     must(!d.features.includes(value),"duplicate feature");
     const f={value,classification:"manufacturer_family_design_reference",source:src,sourceId:REV+"-heavy-features",master:d.recipeId};
     d.features.push(value); d.featureEvidence.push(f);d.featureEvidenceAll.push({...f});
   }
   d.fullFeatures=[...d.features];
   d.review=d.review.filter(x=>!x.startsWith("Only 11 supported"));
   d.review.unshift("Three additional current manufacturer range features: suspension seat, hydrostatic steering, multifunction LCD display. Factory fitment still to confirm; optional wet brakes, FlexControl and fingertip controls are not promoted.");
 }
 const asks=[];
 if(c){
   must(d.fields.filter(f=>["Closed Height","Free Lift"].includes(f.label)&&f.authority==="hold").length===2,"candidate would replace known fitted geometry");
   // Keep nominal code and exact manufacturer alternative separate. Do not change the quoted stock geometry.
   d.mastCandidate={...c,stockCode:mastCode,fitmentConfirmed:false,kind:"catalogue_alternative_not_stock_confirmation"};
   d.review=d.review.filter(x=>!/NOT substituted|not proof of the stock 4000mm code/.test(x));
   d.review.unshift("Stock code "+mastCode+" remains nominal. Catalogue alternative: "+c.lift+"mm lift, "+c.closed+"mm closed, "+c.free+"mm free lift. Ask supplier to confirm exact fitted mast, clearance and load chart; do not treat the alternative as fitted.");
   asks.push("Mast "+mastCode+": can you confirm actual lift, closed height and free lift? Catalogue candidate is "+c.lift+" / "+c.closed+" / "+c.free+" mm; please confirm or correct the exact installed mast.");
 }else if(!mastCode&&d.type!=="Powered pallet trucks"){
   asks.push("Stock mast notes are blank: please supply fitted mast type, lift height, closed height, free lift and attachment-dependent rated capacity.");
 }else if(d.model==="FG35P"&&mastCode==="3FP450"){
   d.mastCandidate={stockCode:mastCode,kind:"geometry_missing_in_reference",source:FG35P_SOURCE,basis:"Historical manufacturer CSSM2620 page 7, hosted on Scribd: triplex 4500 entry has capacity but blank geometry; do not extrapolate from 4300/4700.",fitmentConfirmed:false};
   asks.push("3FP450: please supply the exact fitted 4500mm mast closed height and full free lift; the manufacturer reference table does not provide the geometry.");
 }else if(d.fields.some(f=>["Lift Height","Closed Height","Free Lift","Mast Type"].includes(f.label)&&f.authority==="hold")){
   asks.push("Confirm the actual mast type and exact lift, lowered and free-lift heights against the stock configuration.");
 }
 if(d.type==="Powered pallet trucks"){
   if(d.fields.some(f=>f.label==="Turning Radius"&&f.authority==="hold"))asks.push("Confirm the turning radius and applicable load capacity for the actual "+d.specs.find(x=>x[0]==="Fork Length")?.[1]+" forks, including outside fork width.");
   if(d.fields.some(f=>f.label==="Battery"&&/hold|stock_listed_with_reference/.test(f.authority)))asks.push("Confirm included battery chemistry/capacity and matching charger; do not infer Ah from stock option codes.");
 }else{
   asks.push("Confirm actual fitted sideshift (integral or hook-on), carriage, forks, tyres and attachment-dependent load chart.");
   if(d.type.startsWith("Electric"))asks.push("Confirm fitted battery voltage, chemistry, Ah and included charger/phase compatibility.");
 }
 if(d.photo?.match!=="exact_model")asks.push("Please provide a current photograph of the exact model and chassis (ideally the actual stock unit). The existing illustration is family-level only.");
 asks.push("Please confirm the factory standard equipment schedule, actual availability and supplier warranty.");
 d.supplierChecks=asks;
 d.supplierRequest="Hi,\n\nCould you please confirm the following for Mitsubishi "+d.model+" (stock list dated "+d.sourceDate+", our row "+d.id+(mastCode?", mast note "+mastCode:"")+")?\n\n"+asks.map((x,i)=>String(i+1)+". "+x).join("\n")+"\n\nMany thanks";
 d.refinementNote=c?"Catalogue mast candidate is an internal supplier check; quoted fitted geometry remains unconfirmed.":null;
 must(d.features.length===14&&new Set(d.features.map(x=>x.toLowerCase())).size===14,"feature count or duplicate");
 must(d.features.every((x,i)=>d.featureEvidence[i]?.value===x)&&d.additional.length===0,"feature provenance / additional section");
 must(d.specs.every((x,i)=>x[0]===base.specs[i][0]&&x[1]===base.specs[i][1]),"stock schedule unexpectedly changed");
 must(d.fields.every(f=>f.fitmentConfirmed===false)&&d.issueAllowed===false&&d.selectable===base.selectable&&d.photo.match===base.photo.match,"approval guard");
 return d;
}

