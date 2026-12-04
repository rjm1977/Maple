// Separate origin-local catalogue. A single IndexedDB transaction replaces the previous snapshot.
// Never store customer CRM records, credentials or visitor data here.
import {validateAtlas} from "./industrial-atlas.js";
const DB="fsi-industrial-atlas-v1",STORE="catalogue",KEY="current";
export function createAtlasStorage(factory=globalThis.indexedDB){
 function open(){
  return new Promise((resolve,reject)=>{
   if(!factory)return reject(Error("Browser storage unavailable"));
   let request;try{request=factory.open(DB,1);}catch(e){reject(e);return;}
   let abandoned=false;
   request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE);};
   request.onblocked=()=>{abandoned=true;reject(Error("Atlas storage is blocked by another browser tab"));};
   request.onerror=()=>reject(request.error||Error("Atlas storage unavailable"));
   request.onsuccess=()=>{const db=request.result;if(abandoned){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};
  });
 }
 async function transaction(mode,action){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   let tx,result,request;
   try{tx=db.transaction(STORE,mode);request=action(tx.objectStore(STORE));}
   catch(e){try{tx?.abort();}catch{}reject(e);return;}
   request.onsuccess=()=>{result=request.result;};
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(tx.error||request.error||Error("Atlas storage transaction aborted"));
   tx.onerror=()=>{}; // Wait for abort; never report a request success as a committed transaction.
  });}finally{db.close();}
 }
 return {
  async load(){const raw=await transaction("readonly",s=>s.get(KEY));return raw===undefined?null:validateAtlas(raw);},
  async save(raw){const verified=validateAtlas(raw);await transaction("readwrite",s=>s.put(verified,KEY));return verified;},
  async clear(){await transaction("readwrite",s=>s.delete(KEY));}
 };
}
