// Read-only catalogue shortlist + reusable sector guidance. No external calls.
import {postcode} from "./atlas.mjs";
import {library,readNeural,guidance} from "./neural.mjs";
export async function catalogueShortlist(db,input,page=0){
 const p=postcode(input);
 if(!p||!Number.isInteger(page)||page<0||page>5000)return {status:400,error:"Enter a supported postcode."};
 const manifest=await db.prepare("SELECT m.snapshot,m.source_date FROM atlas_catalogue_current c JOIN atlas_catalogue_manifest m ON m.snapshot=c.snapshot WHERE c.id=1 AND m.status='ready'").first();
 if(!manifest)return {status:503,error:"Regional catalogue not published yet."};
 const data=await db.prepare("SELECT payload FROM atlas_catalogue_page WHERE snapshot=? AND district=? AND page=?").bind(manifest.snapshot,p.district,page).first();
 if(!data)return {status:200,district:p.district,sourceDate:manifest.source_date,page,prospects:[],scope:"Registered-office district only; trading premises not confirmed."};
 const rows=JSON.parse(data.payload);
 const entries=await library(),cache=await readNeural(db,entries);
 return {status:200,district:p.district,sourceDate:manifest.source_date,page,scope:"Registered-office district only; trading premises not confirmed.",prospects:rows.map(r=>({...r,guidance:guidance(r.sicCodes,cache)}))};
}
