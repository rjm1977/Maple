// Compatibility landing page. Read-only recovery of earlier device notes.
const tool=new URLSearchParams(location.search).get("pane");
if(["memory","stock","market","capture"].includes(tool))document.querySelector("#continue-tool").href="/?tool="+tool;
const status=t=>document.querySelector("#legacy-status").textContent=t;
document.querySelector("#legacy-export").onclick=async()=>{
 try{
  const rows=await new Promise((resolve,reject)=>{
   const request=indexedDB.open("fsi-intelligence-fictional-v1");
   request.onupgradeneeded=()=>{request.transaction.abort();resolve([]);};
   request.onerror=()=>reject(Error("Device note database unavailable."));
   request.onsuccess=()=>{const db=request.result;if(!db.objectStoreNames.contains("notes")){db.close();resolve([]);return;}
    const read=db.transaction("notes","readonly").objectStore("notes").getAll();
    read.onsuccess=()=>{db.close();resolve(read.result);};read.onerror=()=>{db.close();reject(read.error);};
   };
  });
  if(!rows.length)return status("No older pending notes found in this browser.");
  const url=URL.createObjectURL(new Blob([JSON.stringify({exportedAt:new Date().toISOString(),notes:rows},null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="fsi-pending-notes.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status(rows.length+" note(s) exported. Originals retained.");
 }catch(e){status("Export unavailable: "+e.message);}
};
