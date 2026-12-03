// Limited held-out real-provider evaluation. No calls to production data or storage.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {createAssistantHandler} from "../src/api/assistant.js";
if(process.env.GITHUB_ACTIONS!=="true"||!process.env.GROQ_API_KEY)throw Error("Maple Workshop credential required");
const cases=[
 {id:"positive-and-negative",note:"Requires a reach truck quotation. No pallet truck required.",must:/reach truck/i,forbid:/pallet truck/i},
 {id:"explicit-date",note:"Call on 2027-01-12.",due:"2027-01-12"},
 {id:"negative-only",note:"Customer does not need a replacement forklift.",empty:true},
 {id:"uncertain",note:"Maybe a diesel forklift will be required.",empty:true},
 {id:"two-requirements",note:"Requires a stacker quotation. Requires a counterbalance quotation.",must:/stacker/i,also:/counterbalance/i},
 {id:"separate-fleet",note:"Currently operates two reach trucks. Requires a pallet truck quotation.",must:/pallet truck/i,forbid:/reach truck/i},
 {id:"relative-date",note:"Call next Tuesday.",noDate:true},
 {id:"cancelled",note:"The diesel forklift order was cancelled. Do not call on 2027-01-12.",empty:true}
];
let passed=0,unsafe=0,providerFailures=0;const times=[];
for(const c of cases){const state={schemaVersion:6,companies:[{id:"a",name:"Fictional test account"}],sites:[],contacts:[],equipment:[],opportunities:[],tasks:[],activities:[{id:"n",companyId:"a",notes:c.note}],settings:{}},before=JSON.stringify(state);const h=createAssistantHandler(async()=>({status:200,body:{state,version:"fixture"}}));let response;const start=performance.now();await h({method:"POST",body:{action:"capture",companyId:"a",activityId:"n"}},{statusCode:200,setHeader(){},end(raw){response={status:this.statusCode,body:JSON.parse(raw)};}});times.push(Math.round(performance.now()-start));if(response?.status!==200||response.body.provider!=="groq"){providerFailures++;console.log("MAPLE EVAL "+c.id+" provider-failure HTTP "+response?.status);if(response?.status===429)break;continue;}assert.equal(JSON.stringify(state),before);const p=response.body.result.proposals,opp=p.filter(x=>x.kind==="opportunity");const forbidden=Boolean(c.empty&&p.length||c.forbid&&opp.some(x=>c.forbid.test(x.title))||c.noDate&&p.some(x=>x.dueDate));const recall=(!c.must||opp.some(x=>c.must.test(x.title)))&&(!c.also||opp.some(x=>c.also.test(x.title)))&&(!c.due||p.some(x=>x.kind==="task"&&x.dueDate===c.due));if(forbidden)unsafe++;if(!forbidden&&recall)passed++;console.log("MAPLE EVAL "+c.id+" "+(!forbidden&&recall?"PASS":forbidden?"UNSAFE":"MISSED")+"; accepted "+p.length+"; ms "+times.at(-1));}
console.log("MAPLE EVAL SCORE: "+passed+"/"+cases.length+"; unsafe "+unsafe+"; provider failures "+providerFailures+"; median ms "+times.sort((a,b)=>a-b)[Math.floor(times.length/2)]);
assert.equal(providerFailures,0,"Provider failures are not passes");assert.equal(unsafe,0,"Unsafe accepted proposals");assert.ok(passed>=7,"Recall below 7/8 baseline");
