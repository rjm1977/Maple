import assert from "node:assert/strict";
import {openStore} from "../foundation/store.mjs";
import {demoState} from "../foundation/demo-seed.mjs";
import {matchStock,requirementsFromState,extractClues} from "../src/supercharge.js";
const db=openStore();
try{
 const original=demoState(),saved=db.write(original,null);
 assert.ok(db.search("unhappy supplier").some(r=>r.companyId==="demo-celtic"&&r.collection==="activities"));
 assert.deepEqual(db.search('"" OR *'),[]);
 assert.doesNotThrow(()=>db.search("constructor"));
 const specs={capacityKg:2500,liftMm:4700,power:"lithium",application:"indoor",attachments:"fork positioner",widthMm:1400};
 const req=requirementsFromState(saved.state);
 assert.equal(matchStock(specs,req)[0].matched,6);
 const mismatch=matchStock({...specs,capacityKg:2000,widthMm:""},req)[0];
 assert.equal(mismatch.conflicts,1);assert.equal(mismatch.unknown,1);assert.equal(mismatch.matched,4);
 const unknown=matchStock({},req)[0];assert.equal(unknown.unknown,6);assert.equal(unknown.matched,0);
 const clues=extractClues("Replacing two trucks. Slow breakdown support. Training required.");assert.equal(clues.length,3);
 const next=structuredClone(saved.state);next.activities[0].notes="Unique test repair evidence";next.activities[0].description="Unique test repair evidence";
 const changed=db.write(next,saved.version);assert.deepEqual(changed.changes,{inserted:0,updated:1,deleted:0});assert.equal(db.search("unique test repair").length,1);
 assert.equal(db.search("unhappy supplier").length,0);
 next.activities=[];db.write(next,changed.version);assert.equal(db.search("unique test repair").length,0);
 console.log("PASS transactional FTS insert/update/delete, safe search syntax, evidence lookup, stock match/conflict/unknown, multi-clue extraction");
}finally{db.close()}
