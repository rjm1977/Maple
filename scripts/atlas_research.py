"""Build listed-only contact evidence from the existing Overture/Companies House reconciliation."""
import argparse, collections, json, re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from atlas_reconcile import reconcile, name_key, site_districts, BOX
from overture_industrial import normalize
def website(value):
    if not isinstance(value,str) or len(value)>550:return ""
    try:
        u=urlsplit(value)
        if u.scheme not in ("http","https") or not u.hostname or u.username or u.password:return ""
        if not re.fullmatch(r"[a-zA-Z0-9.-]+",u.hostname) or "." not in u.hostname:return ""
        return value if u.scheme=="https" else ""
    except ValueError:return ""
def phone(value):
    if not isinstance(value,str) or not re.fullmatch(r"(?:0|\+44)[\d ()-]{7,22}",value):return ""
    n=re.sub(r"[^0-9+]","",value)
    # Public fixed-line business candidates only; do not collect mobile numbers.
    if n.startswith("+44"):n="0"+n[3:]
    return n if re.fullmatch(r"0[123]\d{9}",n) else ""
def unique(values,fn):
    if not isinstance(values,list):return ""
    out={v for x in values if (v:=fn(x))}
    return next(iter(out)) if len(out)==1 else ""
def address(p,district):
    out=set()
    for a in p.get("addresses") or []:
        if not isinstance(a,dict) or a.get("country") not in (None,"GB"):continue
        pc=a.get("postcode")
        if not isinstance(pc,str) or not re.fullmatch(re.escape(district)+r"\s*\d[A-Z]{2}",pc.strip().upper()):continue
        parts=[a.get(k) for k in ("freeform","locality")]
        parts=[v.strip() for v in parts if isinstance(v,str) and v.strip() and len(v)<150]
        if not parts:continue
        s=", ".join(dict.fromkeys(parts+[pc.strip().upper()]))
        if len(s)<=240:out.add(s)
    return next(iter(out)) if len(out)==1 else ""
def build_research(catalogue,features):
    links=reconcile(catalogue,features)["rows"]
    matches=collections.defaultdict(list)
    for link in links:
        if link["researchStatus"]=="name_district_sector_agree":matches[link["suggestedCompanyNumber"]].append(link["siteId"])
    lookup=collections.defaultdict(list)
    for f in features:
        n=normalize(f,BOX)
        if n:lookup[n["id"]].append((n,f["properties"]))
    companies={c["companyNumber"]:c for c in catalogue["records"]}
    rows=[]
    for number,ids in matches.items():
        # Multiple premises or inconsistent source duplicates are not collapsed.
        if len(ids)!=1 or len(lookup[ids[0]])!=1:continue
        site,p=lookup[ids[0]][0];c=companies[number]
        ph=unique(p.get("phones"),phone);url=unique(p.get("websites"),website);addr=address(p,c["registeredOfficeDistrict"])
        if not (ph or url or addr):continue
        rows.append({"companyNumber":number,"name":c["name"],"district":c["registeredOfficeDistrict"],"placeId":site["id"],"phone":ph,"website":url,"site":addr,"status":"listed","source":"Overture Maps Places","premisesVerified":False})
    return {"format":"atlas-research-v1","companySnapshotDate":catalogue["sourceDate"],"retrievedDate":datetime.now(timezone.utc).date().isoformat(),"records":rows}
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("catalogue");p.add_argument("places");a=p.parse_args()
    if Path(a.catalogue).stat().st_size>35_000_000 or Path(a.places).stat().st_size>150_000_000:raise ValueError("Input bound exceeded")
    c=json.loads(Path(a.catalogue).read_text(encoding="utf-8"));f=json.loads(Path(a.places).read_text(encoding="utf-8"))
    r=build_research(c,f["features"])
    print("MAPLE ATLAS CONTACT COVERAGE "+json.dumps({"matchedBusinesses":len(r["records"]),"phone":sum(bool(x["phone"]) for x in r["records"]),"website":sum(bool(x["website"]) for x in r["records"]),"site":sum(bool(x["site"]) for x in r["records"])}))
