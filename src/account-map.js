import {hasPin} from "./account-locations.js";
// Same well-known Leaflet/OSM stack as Road Mode; no postcode lookup or CRM writes from this panel.
const SRI={js:"sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=",css:"sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="};
const cdn="https://unpkg.com/leaflet@1.9.4/dist/leaflet.";
let leafletPromise,activeMap;
function leaflet(){
 if(window.L)return Promise.resolve(window.L);
 if(leafletPromise)return leafletPromise;
 leafletPromise=new Promise((resolve,reject)=>{
  const link=document.createElement("link"),script=document.createElement("script");let css=false,js=false;
  function complete(){if(css&&js&&window.L)resolve(window.L);}
  function fail(){link.remove();script.remove();reject(new Error("Basemap unavailable"));}
  link.rel="stylesheet";link.href=cdn+"css";link.integrity=SRI.css;link.crossOrigin="anonymous";link.onload=()=>{css=true;complete();};link.onerror=fail;
  script.src=cdn+"js";script.integrity=SRI.js;script.crossOrigin="anonymous";script.onload=()=>{js=true;complete();};script.onerror=fail;
  document.head.append(link,script);
 }).catch(e=>{leafletPromise=null;throw e;});
 return leafletPromise;
}
export function removeAccountMap(){if(activeMap){activeMap.remove();activeMap=null;}}
export async function mountAccountMap(el,locations,selected,pick){
 const pinned=locations.filter(x=>hasPin(x.record));
 if(!el||!pinned.length)return;
 try{
  const L=await leaflet();
  if(!el.isConnected)return;
  const live=el.querySelector(".coverage-map-live"),fallback=el.querySelector(".coverage-plot");
  if(!live)return;
  let loaded=false;
  live.hidden=false;
  const map=L.map(live,{scrollWheelZoom:false,attributionControl:true});
  activeMap=map;
  const tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'});
  tiles.on("tileload",()=>{if(!el.isConnected||loaded)return;loaded=true;if(fallback)fallback.hidden=true;live.removeAttribute("aria-hidden");live.inert=false;});
  tiles.addTo(map);
  const coords=pinned.map(loc=>[Number(loc.record.lat),Number(loc.record.lng)]);
  pinned.forEach((loc,i)=>{
   const marker=L.marker(coords[i],{title:loc.label,alt:loc.label,icon:L.divIcon({className:"coverage-leaflet-pin"+(loc.id===selected?" selected":""),html:String(loc.number),iconSize:[30,30],iconAnchor:[15,15]})});
   marker.addTo(map).on("click",()=>pick(loc.id));
  });
  if(coords.length===1)map.setView(coords[0],13);else map.fitBounds(coords,{padding:[27,27],maxZoom:14});
 }catch{ /* The map retains the labelled, coordinate-only plot and directions. */ }
}
