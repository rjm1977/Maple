// Shared coordinate, location identity and navigation rules for Road Mode and Company 360.
export const addressOf = r => [r?.address,r?.postcode,r?.town||r?.location].filter(Boolean).join(", ");
export function postcodeOf(record) {
 const raw=[record?.postcode,record?.postalCode,record?.address,record?.town,record?.location].filter(Boolean).join(" ");
 const match=raw.match(/\b(GIR\s?0AA|[A-Z]{1,2}\d[A-Z\d]?\s?\d[ABD-HJLNP-UW-Z]{2})\b/i);
 if(!match)return "";
 const flat=match[0].toUpperCase().replace(/\s+/g,"");
 return flat==="GIR0AA"?"GIR 0AA":flat.slice(0,-3)+" "+flat.slice(-3);
}
export const postcodeKey = value => String(value||"").toUpperCase().replace(/\s+/g,"");
export const hasPin = r => !!r && [r.lat,r.lng].every(v=>(typeof v==="number"||typeof v==="string"&&v.trim()!=="")&&Number.isFinite(Number(v)))&&Math.abs(Number(r.lat))<=90&&Math.abs(Number(r.lng))<=180&&(!r.geocodedPostcode||postcodeKey(r.geocodedPostcode)===postcodeKey(postcodeOf(r)));
export const sitesFor = (sites,cid) => sites.filter(r=>r.companyId===cid && r.id);
export const siteFor = (sites,cid,sid) => sid ? sitesFor(sites,cid).find(r=>r.id===sid)||null : null;
export function directionsUrl(record){
 const dest=hasPin(record)?Number(record.lat)+","+Number(record.lng):addressOf(record);
 return dest?"https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(dest):"";
}
export function accountUrl(path,cid,sid=""){
 return path+"?company="+encodeURIComponent(cid)+(sid?"&site="+encodeURIComponent(sid):"");
}
