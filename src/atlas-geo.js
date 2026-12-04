// Independent mapped-place research: coordinates are evidence, not verified premises.
import {validDate} from "./intelligence.js";
export const atlasGeoBounds=Object.freeze([-4.06,51.55,-3.64,51.72]);
export const geoSectors=Object.freeze({manufacturing:"Manufacturing & engineering",logistics:"Transport & storage",wholesale:"Wholesale",waste:"Waste & recycling"});
export const geoStatuses=Object.freeze({name_district_sector_agree:"Possible company match",no_exact_name:"No exact company name",ambiguous_legal_name:"Ambiguous legal name",name_only_missing_or_conflicting_district:"Missing or conflicting district",district_disagrees:"District differs",sector_disagrees:"Sector differs"});
const validId=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{8,100}$/.test(v);
const clean=(v,n)=>typeof v==="string"&&v.trim()&&v.length<=n;
export function validateGeo(raw){
 if(!raw||raw.format!=="fsi-atlas-geo-v1"||raw.source!=="Overture Maps Places"||!validDate(raw.retrievedDate)||!validDate(raw.companySnapshotDate)||!Array.isArray(raw.bounds)||raw.bounds.length!==4||raw.bounds.some((v,i)=>v!==atlasGeoBounds[i])||!Array.isArray(raw.records)||raw.records.length>10000||raw.count!==raw.records.length)throw Error("Invalid or oversized regional map catalogue");
 const seen=new Set(),records=[];
 for(const r of raw.records){
  if(!r||!validId(r.id)||seen.has(r.id)||!clean(r.name,180)||!clean(r.category,150)||!Object.hasOwn(geoSectors,r.sector)||!Number.isFinite(r.longitude)||!Number.isFinite(r.latitude)||r.longitude<atlasGeoBounds[0]||r.longitude>atlasGeoBounds[2]||r.latitude<atlasGeoBounds[1]||r.latitude>atlasGeoBounds[3]||!Number.isFinite(r.sourceConfidence)||r.sourceConfidence<.7||r.sourceConfidence>1||!["open","unknown"].includes(r.operatingStatus)||r.premisesVerified!==false||r.legalIdentityVerified!==false||r.requiresHumanReview!==true||r.buyingIntent!=="Unknown"||!Object.hasOwn(geoStatuses,r.researchStatus))throw Error("Invalid or duplicate mapped location");
  if(r.researchStatus==="name_district_sector_agree"?typeof r.suggestedCompanyNumber!=="string"||!/^[A-Z0-9]{8}$/.test(r.suggestedCompanyNumber):r.suggestedCompanyNumber!==null)throw Error("Invalid suggested company identity");
  seen.add(r.id);records.push({id:r.id,name:r.name.trim(),category:r.category,sector:r.sector,longitude:r.longitude,latitude:r.latitude,sourceConfidence:r.sourceConfidence,operatingStatus:r.operatingStatus,premisesVerified:false,legalIdentityVerified:false,requiresHumanReview:true,buyingIntent:"Unknown",researchStatus:r.researchStatus,suggestedCompanyNumber:r.suggestedCompanyNumber});
 }
 return {format:raw.format,source:raw.source,retrievedDate:raw.retrievedDate,companySnapshotDate:raw.companySnapshotDate,bounds:[...atlasGeoBounds],count:records.length,records};
}
export function distanceKm(a,b){
 const rad=Math.PI/180,lat1=a.latitude*rad,lat2=b.latitude*rad,dlat=lat2-lat1,dlon=(b.longitude-a.longitude)*rad;
 const h=Math.sin(dlat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dlon/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function geoSearch(data,{sector="all",query="",status="all",anchor=null,radius=0}={}){
 if(!data)return [];
 const q=String(query).trim().toLowerCase().slice(0,180),validAnchor=anchor&&data.records.find(r=>r.id===anchor);
 const rows=data.records.filter(r=>(sector==="all"||r.sector===sector)&&(status==="all"||r.researchStatus===status)&&(!q||r.name.toLowerCase().includes(q))).map(r=>({...r,distance:validAnchor?distanceKm(validAnchor,r):null}));
 return rows.filter(r=>!validAnchor||!radius||r.distance<=radius).sort((a,b)=>(validAnchor?a.distance-b.distance:0)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
export function projectGeo(r,width=800,height=430){
 const [west,south,east,north]=atlasGeoBounds,pad=30,c=Math.cos((south+north)/2*Math.PI/180);
 const scale=Math.min((width-2*pad)/((east-west)*c),(height-2*pad)/(north-south));
 return {x:width/2+(r.longitude-(west+east)/2)*c*scale,y:height/2- (r.latitude-(south+north)/2)*scale};
}
