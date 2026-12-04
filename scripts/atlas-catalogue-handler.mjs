// Read-only Workshop adapter: the trusted Workshop host supplies its validated catalogue.
import {validateAtlas} from "../src/industrial-atlas.js";
export function createAtlasCatalogueHandler(loadCatalogue){
 return async(req,res)=>{
  const reply=(status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","private, no-store");return res.end(JSON.stringify(data));};
  if(req.method!=="GET"){res.setHeader("Allow","GET");return reply(405,{error:"Read only"});}
  try{const data=validateAtlas(await loadCatalogue());if(!data.count)throw Error("Empty catalogue");if(Buffer.byteLength(JSON.stringify(data))>35_000_000)throw Error("Catalogue too large");return reply(200,data);}
  catch{return reply(503,{error:"Shared catalogue unavailable"});}
 };
}
