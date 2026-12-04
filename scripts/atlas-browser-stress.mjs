import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {validateAtlas,searchAtlas,atlasMatches,planAtlasCapture} from "../src/industrial-atlas.js";
import {EMPTY,validateStateIntegrity} from "../src/api/state-contract.js";
const rows=Array.from({length:100000},(_,i)=>({companyNumber:String(i+1).padStart(8,"0"),name:"Fictional Atlas "+i+" Ltd",registeredOfficeDistrict:["SA1","SA11","CF31","NP20"][i%4],sicCodes:[["25110","49410","46690","38110"][i%4]],premisesVerified:false,buyingIntent:"Unknown"})),raw={format:"fsi-atlas-v1",sourceDate:"2026-12-03",count:rows.length,malformedRows:0,records:rows};
const start=performance.now(),atlas=validateAtlas(raw),validationMs=Math.round(performance.now()-start),state=structuredClone(EMPTY);
state.companies=Array.from({length:1000},(_,i)=>({id:"c"+i,name:rows[i].name}));
const before=JSON.stringify(state),t=performance.now();
for(let i=0;i<100;i++){const p=searchAtlas(atlas,state,{districtPrefix:["SA1","SA11","CF31","NP20"][i%4],page:i});assert.equal(p.total,25000);assert.equal(p.rows.length,30);}
assert.equal(JSON.stringify(state),before);assert.equal(searchAtlas(atlas,state,{districtPrefix:"SA"}).total,50000);assert.equal(searchAtlas(atlas,state,{query:"00099999"}).total,1);
console.log("MAPLE ATLAS STRESS SEARCH "+JSON.stringify({records:atlas.count,bytes:Buffer.byteLength(JSON.stringify(raw)),crmAccounts:1000,validationMs,queries:100,totalQueryMs:Math.round(performance.now()-t)}));
for(const patch of [{records:[...rows,rows[0]],count:100001},{records:[rows[0],rows[0]],count:2},{records:[{...rows[0],registeredOfficeDistrict:["SA1"]}],count:1},{records:[{...rows[0],name:"Ltd"}],count:1},{records:[{...rows[0],premisesVerified:true}],count:1}])assert.throws(()=>validateAtlas({...raw,...patch}));
const s=structuredClone(EMPTY);s.companies.push({id:"existing",name:rows[0].name,type:"customer"});let i=0;const opts={confirmed:true,due:"2026-12-04",today:"2026-12-04",now:"2026-12-04T00:00:00Z",makeId:()=>"new"+(++i)};
const apply=plan=>{for(const [k,r] of plan.records){const n=s[k].findIndex(x=>x.id===r.id);if(n>=0)s[k][n]=r;else s[k].push(r);}};
assert.throws(()=>planAtlasCapture(s,{...atlas.records[0],sourceUrl:"https://example.invalid"},{...opts,choice:"existing"}));apply(planAtlasCapture(s,atlas.records[0],{...opts,choice:"existing"}));assert.equal(s.companies[0].type,"customer");assert.equal(s.companies[0].companiesHouseNumber,"00000001");
for(let n=1;n<250;n++){const r=atlas.records[n];apply(planAtlasCapture(s,r,{...opts,choice:"new"}));assert.throws(()=>planAtlasCapture(s,r,{...opts,choice:"new"}));}
validateStateIntegrity(s);assert.equal(s.companies.length,250);assert.equal(s.activities.length,250);assert.equal(s.tasks.length,250);assert.equal(s.sites.length,0);assert.equal(s.opportunities.length,0);
const clone=structuredClone(s);clone.companies.push({...clone.companies[0],id:"duplicate"});assert.throws(()=>validateStateIntegrity(clone),/duplicate Companies House/);const wrong=structuredClone(s);wrong.tasks[0].companyId=wrong.companies[1].id;assert.throws(()=>validateStateIntegrity(wrong),/Atlas task/);const duplicate=structuredClone(s);duplicate.activities.push({...duplicate.activities[0],id:"other"});assert.throws(()=>validateStateIntegrity(duplicate),/duplicate Atlas evidence/);
assert.equal(atlasMatches(s,{...atlas.records[250],name:s.companies[0].name}).length,0);console.log("MAPLE ATLAS STRESS CAPTURE PASSED: 250 research approvals, duplicate attempts rejected, exact company identity, shared snapshot constraints, no inferred premises/revenue");
