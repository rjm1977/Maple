"""Retain the already uploaded public catalogue; no CH bulk re-download, D1 or secret access."""
import hashlib,json,re,os,sys
from pathlib import Path
from urllib.request import Request,urlopen
ORIGIN="https://maple-fusion-pilot.rjmaple.workers.dev"
SNAPSHOT="01a6119582d0523bb30daa098b0e2d8ceff2296a0b7ac5be3cd22bb5c4b012dc"
def read(path,max_bytes):
    with urlopen(Request(ORIGIN+path,headers={"User-Agent":"Maple public asset preservation/1.0"}),timeout=20) as r:
        if r.geturl()!=ORIGIN+path or r.status!=200:raise ValueError("Unexpected public asset response")
        raw=r.read(max_bytes+1)
    if len(raw)>max_bytes:raise ValueError("Asset exceeds bound")
    return raw
def main():
    if os.environ.get("WORKERS_CI")!="1" or os.environ.get("ATLAS_FREE_PLAN_CONFIRMED")!="yes":sys.exit("Explicit Free build only")
    root=Path(__file__).resolve().parents[1]/"cloud/fusion/assets/atlas-knowledge"
    if sorted(p.name for p in root.iterdir())!=["manifest.json"] or json.loads((root/"manifest.json").read_text()).get("format")!="maple-public-unpublished":raise ValueError("Clean public asset placeholder required")
    raw=read("/atlas-knowledge/manifest.json",65536);m=json.loads(raw)
    if m.get("format")!="maple-public-knowledge-v1" or m.get("snapshot")!=SNAPSHOT or m.get("recordCount")!=17434 or len(m.get("districts",{}))!=144:raise ValueError("Active public snapshot differs")
    version=root/SNAPSHOT;version.mkdir()
    total=0;count=0;numbers=set()
    for d,meta in sorted(m["districts"].items()):
        if not re.fullmatch(r"(?:SA|CF|NP|BS|HR|LD)\d{1,2}[A-Z]?",d):raise ValueError("Invalid district")
        p=read("/atlas-knowledge/"+SNAPSHOT+"/"+d+".json",1048576)
        if len(p)!=meta["bytes"] or hashlib.sha256(p).hexdigest()!=meta["sha256"]:raise ValueError("Asset digest mismatch")
        v=json.loads(p)
        if v.get("format")!="maple-public-district-v1" or v.get("snapshot")!=SNAPSHOT or v.get("district")!=d or len(v.get("records",[]))!=meta["count"]:raise ValueError("Asset structure mismatch")
        for r in v["records"]:
            n=r.get("companyNumber","")
            if not re.fullmatch(r"[A-Z0-9]{8}",n) or n in numbers or r.get("district")!=d or set(r)!={"id","companyNumber","name","district","sicCodes","priority","sourceUrl","guidance"}:raise ValueError("Unexpected public record")
            numbers.add(n)
        (version/(d+".json")).write_bytes(p);count+=meta["count"];total+=len(p)
    if count!=17434 or total!=8483589:raise ValueError("Public asset totals differ")
    (root/"manifest.json").write_bytes(raw)
    print("PRESERVED_PUBLIC_KNOWLEDGE",json.dumps({"records":count,"districts":144,"bytes":total,"snapshot":SNAPSHOT,"D1Writes":0}),flush=True)
if __name__=="__main__":main()
