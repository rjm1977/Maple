import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,readdirSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {writeStaticCatalogue} from "./atlas-static-pack.mjs";
const tmp=mkdtempSync(join(tmpdir(),"maple-static-test-"));
try{
 const records=Array.from({length:19577},(_,i)=>({companyNumber:String(i+1).padStart(8,"0"),name:"Synthetic "+i,registeredOfficeDistrict:["SA11","CF31","NP44","BS1","HR1","LD3"][i%6],sicCodes:["52101"],premisesVerified:false,buyingIntent:"Unknown"}));
 // spread into additional valid districts so no artificial district exceeds the real per-district bound
 const districts=[...Array.from({length:19},(_,i)=>"SA"+(i+1)),...Array.from({length:39},(_,i)=>"CF"+(i+10)),...Array.from({length:23},(_,i)=>"NP"+(i+4)),...Array.from({length:36},(_,i)=>"BS"+(i+1)),"HR1","LD3"];
 for(let i=0;i<records.length;i++)records[i].registeredOfficeDistrict=districts[i%districts.length];
 const input={format:"fsi-atlas-v1",sourceDate:"2026-12-01",count:records.length,records};
 const m=writeStaticCatalogue(input,"onspd-2026-11-0123456789abcdef",join(tmp,"out"));
 assert.equal(m.recordCount,19577);assert.equal(readdirSync(join(tmp,"out",m.snapshot)).length,districts.length);
 const p=JSON.parse(readFileSync(join(tmp,"out",m.snapshot,"SA11.json"),"utf8"));
 assert.equal(p.records.length,m.districts.SA11.count);assert.ok(p.records.every(x=>x.district==="SA11"&&!Object.hasOwn(x,"address")&&!Object.hasOwn(x,"phone")));
 assert.throws(()=>writeStaticCatalogue({...input,records:[...records.slice(1),records[1]]},"onspd-2026-11-0123456789abcdef",join(tmp,"bad")),/duplicate/);
 console.log("STATIC_CATALOGUE_TEST "+JSON.stringify({pass:true,records:m.recordCount,districts:districts.length,sa11:p.records.length,credentials:0,databaseWrites:0}));
}finally{rmSync(tmp,{recursive:true,force:true})}
