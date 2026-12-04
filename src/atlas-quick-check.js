import {identityIndex,contactReviewIndex} from "./maple-identity.js";
// External links open only when clicked. Atlas does not scrape Maps or use a paid API.
const clean=(v)=>typeof v==="string"?v.trim():"";
const companyNumber=v=>/^[A-Z0-9]{8}$/.test(v||"");
export function atlasMapsUrl(query, mode="search"){
 const u=new URL("https://www.google.com/maps/"+(mode==="directions"?"dir/":"search/"));
 u.searchParams.set("api","1");
 u.searchParams.set(mode==="directions"?"destination":"query",clean(query));
 return u.href;
}
export function atlasSource(raw){
 const s=clean(raw);
 if(!s||s.length>550)return "";
 try{const u=new URL(s);return u.protocol==="https:"&&!!u.hostname&&!u.username&&!u.password?u.href:"";}catch{return "";}
}
const validPhone=s=>/^(?:0|\+44)[\d ()-]{7,22}$/.test(s)&&s.replace(/\D/g,"").length>=10;
export function atlasCheck(state,n){
 const checks=state.settings?.atlasQuickChecks;
 const c=companyNumber(n)&&checks&&Object.hasOwn(checks,n)?checks[n]:null;
 return c?.companyNumber===n&&["listed","confirmed","not-found"].includes(c.status)?c:null;
}
export function atlasReadiness(check){
 const status=check?.status;
 return {label:status==="confirmed"?"Confirmed":status==="listed"?"Listed only":status==="not-found"?"Not found":"Not checked",
  call:status==="confirmed"&&validPhone(check.phone||""),
  visit:status==="confirmed"&&!!clean(check.site),phone:validPhone(check?.phone||"")?check.phone.replace(/[^\d+]/g,""):""};
}
export function atlasContactHold(state,row){
 const matches=identityIndex(state.companies).lookup(row.name,row.companyNumber);
 if(matches.conflicts.length||matches.eligible.length>1)return "Possible account identity conflict";
 const read=contactReviewIndex(state);return matches.all.map(c=>read(c.id)).find(Boolean)||"";
}
export function atlasSavedChecks(state){
 const checks=state.settings?.atlasQuickChecks;
 return Object.keys(checks||{}).map(n=>atlasCheck(state,n)).filter(Boolean).sort((a,b)=>String(b.checkedAt).localeCompare(String(a.checkedAt)));
}
export function planQuickCheck(state,row,input,checkedAt){
 const n=row?.companyNumber,name=clean(row?.name),district=clean(row?.registeredOfficeDistrict);
 if(!companyNumber(n)||!name||name.length>180||!/^[A-Z]{2}\d[A-Z0-9]?$/.test(district))throw Error("Choose a company from Atlas.");
 const phone=clean(input.phone),site=clean(input.site),source=atlasSource(input.source),status=clean(input.status);
 if(!["listed","confirmed","not-found"].includes(status))throw Error("Choose Listed only, Confirmed or Not found.");
 if(status==="not-found"&&(site||phone))throw Error("Choose Listed only to keep details, or clear them before marking Not found.");
 if(phone&&!validPhone(phone)||site.length>240)throw Error("Check the UK business phone number or trading-site address.");
 if(status!=="not-found"&&!phone&&!site)throw Error("Enter a business phone or trading-site address.");
 if(clean(input.source)&&!source)throw Error("Enter a full HTTPS source link.");
 if(status==="confirmed"&&input.confirmedByCall!==true){
  if(!source)throw Error("Add the business website you checked or confirm it by phone.");
  if(/(^|\.)(google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl)$/i.test(new URL(source).hostname))throw Error("A Google listing is Listed only. Confirm on the business website or by phone.");
 }
 if(!atlasCheck(state,n)&&atlasSavedChecks(state).length>=500)throw Error("This workspace has 500 saved checks. No existing check was overwritten.");
 return {companyNumber:n,name,registeredOfficeDistrict:district,sicCodes:Array.isArray(row.sicCodes)?row.sicCodes.filter(c=>typeof c==="string"&&/^\d{5}$/.test(c)).slice(0,4):[],status,phone,site,source,confirmedByCall:status==="confirmed"&&input.confirmedByCall===true,checkedAt};
}
export function atlasQuestion(codes=[]){
 if(codes.some(c=>/^(49|52)/.test(c)))return "Ask how they load vehicles and who looks after the fleet.";
 if(codes.some(c=>/^38/.test(c)))return "Ask how they move material around the site and who handles breakdowns.";
 if(codes.some(c=>/^46/.test(c)))return "Ask how they handle pallets and whether they use their own or hired trucks.";
 return "Ask what they use to move material on site and who looks after the equipment.";
}
