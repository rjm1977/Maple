import assert from "node:assert/strict";
import {performance,reportingPeriod,accountMatrix,renewalHorizon,dealHealth} from "../src/performance.js";
const today="2026-12-02",p=reportingPeriod("rolling",today);
const state={companies:[{id:"c",name:"A",type:"customer",createdAt:"2026-11-10",originRole:"personal",originConfirmed:true,source:"Outbound"},{id:"b",name:"B",type:"customer"}],activities:[{id:"a",companyId:"c",type:"call",outcome:"connected",decisionMakerConfirmed:true,performedRole:"personal",createdAt:"2026-12-01"},{id:"a2",companyId:"b",type:"call",outcome:"no-answer",performedRole:"personal",createdAt:"2026-12-01"},{id:"a3",type:"call",createdAt:"2026-12-01"}],tasks:[{id:"t",status:"open",dueDate:"2026-11-30"}],equipment:[{id:"e",companyId:"c",contractEndDate:"2027-01-01",serviceDueDate:"2026-11-30"}],opportunities:[
{id:"w",companyId:"c",stage:"Won",leadRole:"personal",closeRole:"personal",closedAt:"2026-12-01",bookedValue:30000,realisedGp:4500,realisedGpDate:"2026-12-02",quotedAt:"2026-11-15",kind:"New truck sale",accountWinType:"new"},
{id:"w2",companyId:"c",stage:"Won",leadRole:"personal",closeRole:"personal",closedAt:"2026-12-01",bookedValue:null,accountWinType:"new"},
{id:"s",companyId:"b",stage:"Won",leadRole:"shared",closeRole:"shared",closedAt:"2026-12-02",bookedValue:90000,realisedGp:13000,realisedGpDate:"2026-12-02"},
{id:"u",companyId:"b",stage:"Won",closedAt:"2026-12-02",bookedValue:80000},
{id:"l",companyId:"c",stage:"Lost",leadRole:"personal",closeRole:"personal",closedAt:"2026-11-20"},
{id:"o",companyId:"c",stage:"Quoted",leadRole:"personal",value:26000,quotedValue:100,priceBasis:"Per week",probability:50,kind:"Contract hire",quotedAt:"2026-11-15"},
{id:"o2",companyId:"b",stage:"Qualified",leadRole:"personal",value:0,estimateKnown:false,probability:0},
{id:"o3",companyId:"b",stage:"Qualified",leadRole:"personal",value:10000,probability:0,probabilityKnown:true},
{id:"old",companyId:"c",stage:"Won",closeRole:"personal",closedAt:"2025-12-01",bookedValue:99999}
]};
const m=performance(state,p,today);
assert.equal(m.booked.value,30000);assert.equal(m.realisedGp.value,4500);assert.equal(m.booked.missing,1);assert.equal(m.wins.length,2);assert.equal(m.losses.length,1);assert.equal(m.newAccounts.length,1);assert.equal(m.winRate,2/3);
assert.equal(m.pipeline.value,36000);assert.equal(m.pipeline.missing,1);assert.equal(m.weighted.value,13000);assert.equal(m.weighted.known,2);assert.equal(m.quoteCohort.won,1);assert.equal(m.quoteCohort.unresolved,1);
assert.equal(m.calls.length,2);assert.equal(m.conversations.length,1);assert.equal(m.originated.length,1);assert.equal(m.coverage.unknownClose,1);
assert.equal(performance(state,p,today,"shared").booked.value,90000);assert.equal(performance(state,p,today,"unknown").booked.value,80000);
assert.equal(performance(state,reportingPeriod("previous",today),today).booked.value,null);
assert.equal(m.months.find(x=>x.month==="2026-10").booked.value,null);
const cells=accountMatrix(state,today).find(x=>x.company.id==="c").cells;assert.equal(cells.find(x=>x.cat==="Trucks").status,"won");assert.equal(cells.find(x=>x.cat==="Hire").status,"due");assert.equal(cells.find(x=>x.cat==="Service").status,"due");assert.equal(cells.find(x=>x.cat==="Parts").status,"unknown");
const horizon=renewalHorizon(state,today);assert.equal(horizon.months.find(x=>x.month==="2027-01").Hire,1);assert.equal(horizon.overdue.length,1);
assert.equal(dealHealth(state.opportunities[0],today).length,0);
assert.ok(dealHealth({stage:"Quoted",stageChangedAt:"2026-11-01"},today).some(x=>x.includes("31 days")));
console.log("PASS independent personal attribution, cohort, missing-value, weighted forecast, date-boundary, account matrix and renewal tests");
