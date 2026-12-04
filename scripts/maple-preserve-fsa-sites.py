"""Preserve previous public industrial site source without re-fetching 19 authority feeds."""
import json,os,re,sys
from pathlib import Path
from urllib.request import urlopen,Request
URL="https://maple-fusion-pilot.rjmaple.workers.dev/atlas-sites.json"
if os.environ.get("WORKERS_CI")!="1" or os.environ.get("ATLAS_FREE_PLAN_CONFIRMED")!="yes":sys.exit("Manual Free build only")
with urlopen(Request(URL,headers={"User-Agent":"Maple verified public site preservation"}),timeout=20) as r:
    if r.status!=200 or r.geturl()!=URL:raise ValueError("Public source changed")
    raw=r.read(1000001)
if len(raw)>1000000:raise ValueError("Size bound")
data=json.loads(raw)
if data.get("format")!="maple-fsa-industrial-v1" or data.get("count")!=230 or data.get("authorities")!=19 or len(data.get("districts",{}))!=71:raise ValueError("Unexpected site snapshot")
seen=set()
for d,rows in data["districts"].items():
    for r in rows:
        id=r["id"]
        if not re.fullmatch(r"fsa:[1-9]\d{0,12}",id) or id in seen or r.get("district")!=d or r.get("url")!="https://ratings.food.gov.uk/business/"+id[4:] or "phone" in r or r.get("evidenceType")!="fsa-industrial":raise ValueError("Invalid public site")
        seen.add(id)
if len(seen)!=230:raise ValueError("Count mismatch")
(Path(__file__).resolve().parents[1]/"cloud/fusion/assets/atlas-sites.json").write_bytes(raw)
print("PRESERVED_FSA_SITES",len(seen),"records",flush=True)
