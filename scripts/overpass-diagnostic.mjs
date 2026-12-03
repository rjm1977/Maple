// A single tiny diagnostic query, not a load test. Separate provider connectivity from large-area query behaviour.
const endpoint="https://overpass-api.de/api/";
const headers={"User-Agent":"MapleWorkshop-FSI/1.0 (+https://github.com/rjm1977/Maple)","Accept":"application/json"};
async function probe(label,url,options={}){
 const start=performance.now();try{const r=await fetch(url,{...options,headers:{...headers,...options.headers},redirect:"error",signal:AbortSignal.timeout(30000)});const text=await r.text();let parsed=null;try{parsed=JSON.parse(text);}catch{}const result={label,http:r.status,ms:Math.round(performance.now()-start),size:text.length,elements:parsed?.elements?.length??null,remark:!!parsed?.remark};if(label==="status")result.slots=text.split("\n").filter(x=>/rate limit|slots available|slot available/i.test(x)).slice(0,4);console.log("MAPLE OVERPASS DIAG "+JSON.stringify(result));return result;}catch(e){const result={label,ms:Math.round(performance.now()-start),name:e.name,code:e.cause?.code||""};console.log("MAPLE OVERPASS DIAG "+JSON.stringify(result));return result;}}
await probe("status",endpoint+"status");
const query='[out:json][timeout:5][maxsize:16777216];nwr["man_made"="works"](51.58,-3.82,51.60,-3.79);out count;';
await probe("tiny count",endpoint+"interpreter",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({data:query})});
