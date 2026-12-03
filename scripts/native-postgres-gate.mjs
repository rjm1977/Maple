// Real native PostgreSQL on an ephemeral GitHub service container.
// Local-only connection; refuses external hosts, production data and generic DATABASE_URL.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import pg from "pg";
import {createLab,pgDriver,makeBackup} from "./relational-store.mjs";
import {relationalHandler} from "./relational-handler.mjs";
if(process.env.GITHUB_ACTIONS!=="true"||!/^\d+$/.test(process.env.MAPLE_NATIVE_TEST_PORT||""))throw Error("Isolated GitHub service container required");
const config={host:"127.0.0.1",port:Number(process.env.MAPLE_NATIVE_TEST_PORT),user:"fsi_test",password:"fictional_ci_only",database:"fsi_test",max:4,connectionTimeoutMillis:10000,statement_timeout:30000};
const pool=new pg.Pool(config),other=new pg.Pool(config);
const lab=createLab(pgDriver(pool)),independent=createLab(pgDriver(other));
const count=1000,activities=46998,id="lab-native";
const original={schemaVersion:6,settings:{territory:"Fictional test"},companies:Array.from({length:count},(_,i)=>({id:"c"+i,name:"Fictional Company "+i})),sites:Array.from({length:count},(_,i)=>({id:"s"+i,companyId:"c"+i,name:"Depot "+i})),opportunities:Array.from({length:count},(_,i)=>({id:"o"+i,companyId:"c"+i,siteId:"s"+i,title:"Forklift requirement "+i,stage:"Quoted",value:12000.01})),contacts:[{id:"p1",companyId:"c0",name:"Fictional Primary",isPrimary:true},{id:"p2",companyId:"c0",name:"Fictional Secondary",isPrimary:false}],equipment:[],tasks:[],activities:Array.from({length:activities},(_,i)=>{const n=i%count;return{id:"a"+i,companyId:"c"+n,siteId:"s"+n,opportunityId:"o"+n,notes:"Fictional activity "+i};})};
const invoke=async(handler,method,body,headers={})=>{let out;await handler({method,body,headers},{statusCode:200,setHeader(){},end(raw){out={status:this.statusCode,body:JSON.parse(raw)};}});return out;};
try{
 const server=(await pool.query("SHOW server_version")).rows[0].server_version;
 assert.match(server,/^16\./);console.log("MAPLE NATIVE SERVER: PostgreSQL "+server);
 await lab.initialize();let start=performance.now();await lab.importSnapshot(id,original);
 console.log("MAPLE NATIVE IMPORT: 50,000 fictional records; "+Math.round(performance.now()-start)+" ms");
 const base=await independent.read(id);assert.deepEqual(base.state,original);assert.equal(base.version,1);
 start=performance.now();const account=await independent.account(id,"c0");assert.equal(account.activities.length,47);assert.equal(account.contacts.length,2);console.log("MAPLE NATIVE INDEXED ACCOUNT: 47 activities; "+Math.round(performance.now()-start)+" ms");
 // Two separate pools and independent database connections, not a single embedded queue.
 const a=structuredClone(original),b=structuredClone(original);
 a.activities[0].notes="First writer";b.activities[1].notes="Second writer";
 const outcomes=await Promise.allSettled([lab.saveSnapshot(id,1,a),independent.saveSnapshot(id,1,b)]);
 assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);assert.match(outcomes.find(x=>x.status==="rejected").reason.message,/Stale workspace version/);
 const current=await independent.read(id);assert.equal(current.version,2);assert.equal(current.state.activities.filter(a=>["First writer","Second writer"].includes(a.notes)).length,1);
 console.log("MAPLE NATIVE CONCURRENCY: independent connections, one commit, one stale rejection");
 const beforeX=(await pool.query("SELECT xmin::text AS x FROM fsi_lab.activities WHERE workspace=$1 AND id='a100'",[id])).rows[0].x;
 const next=structuredClone(current.state);next.contacts[0].isPrimary=false;next.contacts[1].isPrimary=true;next.activities[2].notes="Changed activity";next.tasks.push({id:"t1",companyId:"c0",siteId:"s0",opportunityId:"o0",title:"Fictional follow-up",dueDate:"2027-01-15"});
 await lab.saveSnapshot(id,2,next);assert.deepEqual((await independent.read(id)).state,next);
 assert.equal((await pool.query("SELECT xmin::text AS x FROM fsi_lab.activities WHERE workspace=$1 AND id='a100'",[id])).rows[0].x,beforeX,"Unchanged SQL row was rewritten");
 console.log("MAPLE NATIVE DIFF: primary contact swap and linked task committed; untouched row retained");
 const handler=relationalHandler(lab,id);
 const malformed=await invoke(handler,"PUT",{version:'"sql-3"',state:{...next,activities:[...next.activities,{id:"bad",companyId:"c0",siteId:"s1"}]}});assert.equal(malformed.status,400);
 assert.equal((await invoke(handler,"PUT",{version:'"sql-3"',state:next},{"sec-fetch-site":"cross-site"})).status,403);
 assert.equal((await invoke(handler,"PUT",{version:'"sql-2"',state:next})).status,409);
 // Trigger a late failure after row writes, when the final audit insert runs.
 await pool.query("CREATE FUNCTION fsi_lab.fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.version=4 THEN RAISE EXCEPTION 'injected test failure'; END IF; RETURN NEW; END; $$");
 await pool.query("CREATE TRIGGER injected_failure BEFORE INSERT ON fsi_lab.audit FOR EACH ROW EXECUTE FUNCTION fsi_lab.fail_audit()");
 const broken=structuredClone(next);broken.activities[3].notes="Must roll back";broken.settings.territory="Must roll back";
 await assert.rejects(lab.saveSnapshot(id,3,broken),/injected test failure/);assert.deepEqual(await independent.read(id),{state:next,version:3});
 await pool.query("DROP TRIGGER injected_failure ON fsi_lab.audit");await pool.query("DROP FUNCTION fsi_lab.fail_audit()");
 console.log("MAPLE NATIVE ROLLBACK: late audit failure rolled back payload, metadata and version");
 // Raw SQL constraints: absent JSON id (NULL cannot bypass CHECK), cross-company depot, workspace isolation.
 await assert.rejects(pool.query("INSERT INTO fsi_lab.activities(workspace,id,ordinal,payload) VALUES($1,'missing',50000,$2::jsonb)",[id,JSON.stringify({companyId:"c0"})]),e=>e.code==="23514");
 await assert.rejects(pool.query("INSERT INTO fsi_lab.activities(workspace,id,ordinal,payload) VALUES($1,'wrong-depot',50000,$2::jsonb)",[id,JSON.stringify({id:"wrong-depot",companyId:"c0",siteId:"s1"})]),e=>e.code==="23503");
 await lab.importSnapshot("lab-empty",{schemaVersion:6,companies:[],sites:[],opportunities:[],contacts:[],equipment:[],tasks:[],activities:[],settings:{}});
 await assert.rejects(pool.query("INSERT INTO fsi_lab.activities(workspace,id,ordinal,payload) VALUES('lab-empty','foreign',0,$1::jsonb)",[JSON.stringify({id:"foreign",companyId:"c0"})]),e=>e.code==="23503");
 const backup=await lab.exportBackup(id);await independent.restore("lab-native-restored",backup);const recovered=await independent.read("lab-native-restored");assert.deepEqual(recovered.state,next);assert.equal(makeBackup(recovered.state).digest,backup.digest);
 assert.equal((await pool.query("SELECT count(*)::integer AS n FROM fsi_lab.audit WHERE workspace=$1",[id])).rows[0].n,3);
 assert.deepEqual(await independent.read(id),{state:next,version:3});
 console.log("MAPLE NATIVE GATE PASSED: 50,000 records, native PostgreSQL, independent connections, atomic rollback, SQL corruption rejection, workspace isolation and verified backup restore.");
}finally{await Promise.all([pool.end(),other.end()]);}
