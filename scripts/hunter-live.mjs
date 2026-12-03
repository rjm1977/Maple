import assert from "node:assert/strict";
import {scanHunter} from "../src/hunter.js";
if(process.env.GITHUB_ACTIONS!=="true")throw Error("Workshop only");
const r=await scanHunter("Neath Port Talbot");console.log("MAPLE HUNTER LIVE "+JSON.stringify({source:r.source,authority:r.authority,scanned:r.scanned,complete:r.complete,failures:r.failures,count:r.prospects.length}));assert.ok(r.scanned>0,"No real FSA source rows retrieved");assert.equal(r.failures.length,0);assert.ok(r.prospects.length>0,"No qualifying source records");assert.ok(r.prospects.every(p=>p.intent==="Unknown"&&p.sourceUrl.startsWith("https://ratings.food.gov.uk/business/")));console.log("MAPLE HUNTER LIVE PASSED: real source data; no AI-generated companies or needs.");
