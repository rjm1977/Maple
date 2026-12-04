import {execFileSync} from "node:child_process";
import {copyFileSync,mkdirSync,readdirSync,rmSync} from "node:fs";
import {basename,extname} from "node:path";
import {fileURLToPath} from "node:url";
if(process.env.VERCEL_ENV==="production"){
 throw new Error("This source recovery and Company 360 build are Preview only; do not promote.");
}
// A preview is not considered buildable until its regression suite passes in real Node.
for(const file of ["src/atlas-commercial.js","src/atlas-one.js","src/atlas-data-core.js","scripts/atlas-catalogue-handler.mjs","src/crm.js","src/revenue.js","src/commercial-loop.js","src/commercial-cortex.js","src/capture-bundle.js","src/hunter.js","src/hunter-qualification.js","src/lead-intake.js","src/industrial-atlas.js","src/atlas-storage.js","src/atlas-geo.js","src/atlas-map.js","src/territory-commander.js","src/maple-identity.js","src/api/hunter.js","src/industrial-hunter.js","src/api/industrial-hunter.js","src/radar.js","src/capture-plan.js","src/api/assistant.js","src/daily-plan.js","src/intelligence.js","src/commercial-memory.js","src/api/memory.js","src/api/state.js","src/api/state-contract.js","src/stock-workspace.js","src/api/stock-workspace.js","src/intelligence-lab.js","src/business-answers.js","src/api/business.js","src/road.js","src/performance.js","src/service-coverage.js","src/supercharge.js","src/commercial-intent.js"]){
 execFileSync(process.execPath,["--check",file],{stdio:"inherit"});
}
execFileSync(process.execPath,["--test","tests/commercial-integrity.test.mjs","tests/brain-priorities.test.mjs","tests/brain-audit-fixes.test.mjs","tests/intelligent-capture.test.mjs","tests/capture-hardening.test.mjs","tests/daily-plan.test.mjs","tests/daily-hardening.test.mjs","tests/connected-memory.test.mjs","tests/connected-workflow.test.mjs","tests/stock-workspace.test.mjs","tests/business-answers.test.mjs","tests/commercial-core.test.mjs","tests/financial-core.test.mjs","tests/structured-intent.test.mjs","tests/live-capture-reliability.test.mjs","tests/business-ai-reliability.test.mjs","tests/foundation-scale.test.mjs","tests/commercial-cortex.test.mjs","tests/capture-bundle.test.mjs","tests/hunter.test.mjs","tests/industrial-hunter.test.mjs","tests/hunter-qualification.test.mjs","tests/hunter-capture-gate.test.mjs","tests/lead-intake.test.mjs","tests/industrial-atlas.test.mjs","tests/atlas-geo.test.mjs","tests/territory-commander.test.mjs","tests/maple-reliability.test.mjs","tests/atlas-data-core.test.mjs","tests/atlas-one.test.mjs","tests/atlas-commercial.test.mjs"],{stdio:"inherit"});
if(process.env.VERCEL_ENV==="preview"&&["feature/fsi-connected-memory","feature/fsi-connected-workflow-audit","feature/fsi-consolidated-workspace","feature/fsi-ask-your-business","feature/fsi-commercial-core","feature/fsi-financial-core","feature/fsi-structured-intent","feature/fsi-live-ai-cloud"].includes(process.env.VERCEL_GIT_COMMIT_REF))execFileSync(process.execPath,["scripts/cloud-memory-smoke.mjs"],{stdio:"inherit"});
if(process.env.VERCEL_ENV==="preview"&&["feature/fsi-consolidated-workspace","feature/fsi-ask-your-business","feature/fsi-commercial-core","feature/fsi-financial-core","feature/fsi-structured-intent","feature/fsi-live-ai-cloud"].includes(process.env.VERCEL_GIT_COMMIT_REF)){
 for(const smoke of process.env.VERCEL_GIT_COMMIT_REF==="feature/fsi-live-ai-cloud"?[]:["scripts/live-ai-smoke.mjs","scripts/browser-workspace-smoke.mjs"]){try{execFileSync(process.execPath,[smoke],{stdio:"inherit",timeout:180000});}catch(e){console.error("FSI OPTIONAL SMOKE FAILED: "+smoke+" ("+(e.status??e.code??"unknown")+")");}}
}
if(process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="feature/fsi-live-ai-cloud")execFileSync(process.execPath,["scripts/live-connected-browser.mjs"],{stdio:"inherit",timeout:180000});
if(process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="feature/fsi-live-ai-cloud")execFileSync(process.execPath,["scripts/relational-lab.mjs"],{stdio:"inherit",timeout:180000});
const src=new URL("../src/",import.meta.url),dist=new URL("../dist/",import.meta.url);
const names=readdirSync(src,{withFileTypes:true}).filter(f=>f.isFile()&&basename(f.name)===f.name&&/^[a-z0-9][a-z0-9.-]*$/.test(f.name)&&[".js",".css",".html"].includes(extname(f.name))).map(f=>f.name);
if(!["index.html","crm.js","service-coverage.js","account-locations.js","road.html"].every(x=>names.includes(x)))throw new Error("Missing required FSI Preview assets.");
rmSync(fileURLToPath(dist),{recursive:true,force:true});mkdirSync(dist,{recursive:true});
for(const f of names)copyFileSync(new URL(f,src),new URL(f,dist));
console.log("FSI Preview: packaged "+names.length+" web assets (API source and private files excluded).");
