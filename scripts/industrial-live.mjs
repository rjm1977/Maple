import {scanIndustrial} from "../src/industrial-hunter.js";
import assert from "node:assert/strict";
const r=await scanIndustrial("Neath and Port Talbot");console.log("MAPLE INDUSTRIAL LIVE "+JSON.stringify({zone:r.zone,scanned:r.scanned,count:r.facilities.length,complete:r.complete,error:r.error}));assert.equal(r.error,"","Source must actually respond");assert.ok(r.scanned>0&&r.facilities.length>0,"No verified map results");console.log("MAPLE INDUSTRIAL LIVE PASSED");
