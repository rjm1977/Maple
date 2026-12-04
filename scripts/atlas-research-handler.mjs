// Read-only Workshop adapter. Provider is a trusted reconciled regional extract.
import {atlasResearchIndex} from "../src/atlas-research.js";
export function createAtlasResearchHandler(loadResearch,loadCatalogue){
 return async(req,res)=>{
  const reply=(status,data)=>{res.statusCode=status;res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","private, no-store");return res.end(JSON.stringify(data));};
  if(req.method!=="GET")return reply(405,{error:"Read only"});
  try{const raw=await loadResearch(),catalogue=await loadCatalogue();const index=atlasResearchIndex(raw,catalogue);const records=raw.records.filter(r=>index.has(r.companyNumber)).map(r=>({companyNumber:r.companyNumber,name:r.name,district:r.district,placeId:r.placeId,status:"listed",premisesVerified:false,source:"Overture Maps Places",...index.get(r.companyNumber)}));const result={format:"atlas-research-v1",companySnapshotDate:raw.companySnapshotDate,retrievedDate:raw.retrievedDate,records};if(Buffer.byteLength(JSON.stringify(result))>8_000_000)throw Error("Research too large");return reply(200,result);}catch{return reply(503,{error:"Research unavailable"});}
 };
}
