// Registered activities support sales questions, not claims of equipment or demand.
const rules=[
 {id:"metal",match:/^(24|25)/,weight:9,reason:"Metal processing or fabrication suggests exploring heavy and long-load handling.",products:["Counterbalance","Multidirectional","Service"],question:"How do you move steel, fabricated sections and finished products, and who maintains that equipment?"},
 {id:"food",match:/^(10|11)/,weight:9,reason:"Food or drink production suggests exploring pallet movement and indoor hygiene requirements.",products:["Electric","Lithium","Pallet trucks","Service"],question:"How do you move ingredients and finished pallets, and are there hygiene or shift constraints?"},
 {id:"warehouse",match:/^52/,weight:10,reason:"Storage or transport support suggests exploring loading, racking and pallet handling.",products:["Reach trucks","Counterbalance","Pallet trucks","Contract hire"],question:"What equipment handles vehicle loading and racking, and when is the fleet next reviewed?"},
 {id:"haulage",match:/^49/,weight:7,reason:"Freight activity suggests exploring vehicle loading and unloading.",products:["Counterbalance","Contract hire","Service"],question:"Do you load vehicles with your own equipment or rely on customers to load them?"},
 {id:"waste",match:/^38/,weight:8,reason:"Waste or recycling activity suggests exploring material handling in demanding conditions.",products:["Heavy-duty","Teletruk","Service"],question:"What materials do you handle and how do you manage equipment reliability in that environment?"},
 {id:"wood",match:/^(16|31)/,weight:8,reason:"Wood products or furniture activity suggests exploring bulky and potentially long loads.",products:["Multidirectional","Counterbalance","Service"],question:"What lengths and weights of materials are handled, and how much space is available?"},
 {id:"wholesale",match:/^46/,weight:5,reason:"Wholesale may involve stock movement; confirm whether this is a physical distribution business.",products:["Pallet trucks","Counterbalance","Contract hire"],question:"Do you hold stock at a trading site, and how are deliveries and pallets handled?"},
 {id:"manufacture",match:/^(1[0-9]|2[0-9]|3[0-3])/,weight:6,reason:"Manufacturing suggests exploring movement of raw materials and finished goods.",products:["Counterbalance","Electric","Service"],question:"How are materials and finished goods moved on site, and who looks after the equipment?"}
];
const fallback={id:"unknown",weight:0,reason:"No specific materials-handling application established.",products:[],question:"Does this business operate premises with a materials-handling requirement?"};
export function atlasCommercialBrief(codes=[]){
 const valid=Array.isArray(codes)?codes.filter(c=>typeof c==="string"&&/^\d{5}$/.test(c)):[];
 const main=rules.filter(rule=>valid.some(c=>rule.match.test(c))).sort((a,b)=>b.weight-a.weight)[0]||fallback;
 return {rule:main.id,weight:main.weight,reason:main.reason,products:[...main.products],question:main.question,basis:"Registered business activity only",buyingIntent:"Unknown"};
}
