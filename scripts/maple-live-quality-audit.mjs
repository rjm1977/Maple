// Actual preserved public data, aggregate-only audit. No customer records, no AI.
import {readFileSync} from "node:fs";
import {atlasQuality,atlasShortlist} from "../src/atlas-quality.js";
import assert from "node:assert/strict";
const root=new URL("../cloud/fusion/assets/atlas-knowledge/",import.meta.url);
const m=JSON.parse(readFileSync(new URL("manifest.json",root),"utf8"));
assert.equal(m.recordCount,17434);
const samples={},counts={records:0,eligible:0,withheld:0,districts:0,visible:0,noStrongLead:0};
for(const d of Object.keys(m.districts)){
 const p=JSON.parse(readFileSync(new URL(m.snapshot+"/"+d+".json",root),"utf8"));
 const rows=p.records.map(x=>({...x,registered:true})),s=atlasShortlist(rows,d);
 assert.ok(s.shown.length<=3);assert.ok(s.shown.every(x=>x.quality.tier===1));
 const eligible=rows.filter(x=>atlasQuality(x).tier===1).length;
 counts.records+=rows.length;counts.eligible+=eligible;counts.withheld+=rows.length-eligible;counts.districts++;counts.visible+=s.shown.length;if(!s.shown.length)counts.noStrongLead++;
 if(["SA11","CF31","NP44","BS1","HR1","LD3"].includes(d))samples[d]={records:rows.length,eligible,withheld:rows.length-eligible,visible:s.shown.length};
}
assert.equal(counts.records,17434);
console.log("LIVE_CATALOGUE_QUALITY "+JSON.stringify({...counts,samples}));
