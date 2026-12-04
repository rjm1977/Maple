import {validateAtlas} from "./industrial-atlas.js";
export async function resolveAtlasCatalogue(storage,fetcher=globalThis.fetch){
 let local=null;
 try{local=await storage.load();}catch{}
 try{
  const response=await fetcher("/api/atlas-catalogue",{cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!response.ok||!response.body)throw Error("Shared catalogue unavailable");
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let bytes=0,text="";
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>35_000_000)throw Error("Catalogue too large");text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
  catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
  const next=validateAtlas(JSON.parse(text));
  if(!next.count)throw Error("Empty shared catalogue");
  if(local&&next.sourceDate<local.sourceDate)return {catalogue:local,source:"local",warning:"Shared snapshot is older than your saved copy."};
  try{await storage.save(next);}catch{return {catalogue:next,source:"shared",warning:"Offline cache could not be saved."};}
  return {catalogue:next,source:"shared",warning:""};
 }catch{return {catalogue:local,source:local?"local":"none",warning:local?"Shared source unavailable; using saved copy.":"Shared catalogue unavailable."};}
}
