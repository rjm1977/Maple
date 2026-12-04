"""Read-only identity/site reconciliation. Never creates a legal or physical-site link."""
import argparse, collections, json, re, time, unicodedata, os
from datetime import datetime, timezone
from pathlib import Path
from overture_industrial import scan, normalize, BOXES
BOX=next(iter(BOXES.values()))
SUFFIX=re.compile(r"\s+(?:limited|ltd|plc|llp)\.?$",re.I)
DISTRICT=re.compile(r"^([A-Z]{1,2}\d[A-Z0-9]?)\s*\d[A-Z]{2}$")
def name_key(name):
    if not isinstance(name,str):return ""
    s=unicodedata.normalize("NFKC",name).casefold().strip()
    s=SUFFIX.sub("",s)
    # Keep word boundaries, punctuation and accents; do not fuzzy-match or strip trading names.
    return " ".join(s.split()) if any(c.isalnum() for c in s) else ""
def site_districts(feature):
    p=feature.get("properties") or {}
    addresses=p.get("addresses")
    if not isinstance(addresses,list):return set()
    out=set()
    for a in addresses:
        if not isinstance(a,dict) or a.get("country") not in (None,"GB"):continue
        postcode=a.get("postcode")
        if not isinstance(postcode,str):continue
        m=DISTRICT.fullmatch(postcode.strip().upper())
        if m:out.add(m[1])
    return out
def industry(code):
    if not isinstance(code,str) or not re.fullmatch(r"\d{5}",code):return None
    n=int(code[:2])
    if 10<=n<=33:return "manufacturing"
    if n==46:return "wholesale"
    if n==38:return "waste"
    if code in {"49410","52101","52102","52103","52219","52241","52242","52243","52290"}:return "logistics"
    return None
def reconcile(catalogue,features):
    if catalogue.get("format")!="fsi-atlas-v1" or not isinstance(catalogue.get("records"),list) or len(catalogue["records"])>100000 or catalogue["count"]!=len(catalogue["records"]):raise ValueError("Invalid catalogue")
    index=collections.defaultdict(list);numbers=set()
    for r in catalogue["records"]:
        n=r.get("companyNumber");k=name_key(r.get("name"))
        if not isinstance(n,str) or not re.fullmatch(r"[A-Z0-9]{8}",n) or n in numbers or not k or not isinstance(r.get("sicCodes"),list) or r.get("premisesVerified") is not False:raise ValueError("Invalid company identity")
        numbers.add(n);index[k].append(r)
    eligible=scan(features,BOX)["records"]
    # Track all address variants for the same source ID; conflicting districts cannot support a link.
    districts=collections.defaultdict(set)
    for f in features:
        p=normalize(f,BOX)
        if p:districts[p["id"]].update(site_districts(f))
    rows=[];metrics=collections.Counter();legal_counts=collections.Counter()
    for site in eligible:
        candidates=index.get(name_key(site["name"]),[])
        ds=districts[site["id"]]
        metric="no_exact_name"
        number=None
        if len(candidates)>1:metric="ambiguous_legal_name"
        elif len(candidates)==1:
            r=candidates[0]
            if len(ds)!=1:metric="name_only_missing_or_conflicting_district"
            elif r["registeredOfficeDistrict"] not in ds:metric="district_disagrees"
            elif site["sector"] not in {industry(c) for c in r["sicCodes"]}:metric="sector_disagrees"
            else:
                metric="name_district_sector_agree"
                number=r["companyNumber"];legal_counts[number]+=1
        metrics[metric]+=1
        rows.append({"siteId":site["id"],"researchStatus":metric,"suggestedCompanyNumber":number,"premisesVerified":False,"legalIdentityVerified":False,"requiresHumanReview":True})
    assert sum(metrics.values())==len(eligible)
    return {"sites":len(eligible),"companies":len(numbers),"categories":dict(metrics),"companiesWithMultipleSuggestedSites":sum(n>1 for n in legal_counts.values()),"siteDistrictAvailable":sum(len(districts[r["id"]])==1 for r in eligible),"rows":rows}
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("catalogue");p.add_argument("places");p.add_argument("--geo-export");a=p.parse_args()
    if Path(a.catalogue).stat().st_size>35_000_000 or Path(a.places).stat().st_size>150_000_000:raise ValueError("Input bound exceeded")
    catalogue=json.loads(Path(a.catalogue).read_text(encoding="utf-8"));places=json.loads(Path(a.places).read_text(encoding="utf-8"))
    if places.get("type")!="FeatureCollection" or not isinstance(places.get("features"),list):raise ValueError("Invalid places")
    start=time.monotonic();r=reconcile(catalogue,places["features"])
    assert r["sites"]>0 and r["companies"]>10000
    assert all(not x["premisesVerified"] and not x["legalIdentityVerified"] and x["requiresHumanReview"] for x in r["rows"])
    print("MAPLE ATLAS RECONCILIATION "+json.dumps({**{k:v for k,v in r.items() if k!="rows"},"seconds":round(time.monotonic()-start,3)},sort_keys=True),flush=True)
    if a.geo_export:
        path=Path(a.geo_export).resolve()
        if os.environ.get("GITHUB_ACTIONS")!="true" or not path.is_relative_to(Path(os.environ["RUNNER_TEMP"]).resolve()):raise ValueError("Research export confined to runner temp")
        sites=scan(places["features"],BOX)["records"]
        links={x["siteId"]:x for x in r["rows"]}
        records=[{**site,**{k:v for k,v in links[site["id"]].items() if k!="siteId"}} for site in sites]
        if len(records)>10000:raise ValueError("Map catalogue limit")
        payload={"format":"fsi-atlas-geo-v1","source":"Overture Maps Places","retrievedDate":datetime.now(timezone.utc).date().isoformat(),"companySnapshotDate":catalogue["sourceDate"],"bounds":list(BOX),"count":len(records),"records":records}
        path.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
        print("MAPLE ATLAS GEO EXPORT",len(records),"sites",path.stat().st_size,"bytes")
    print("MAPLE ATLAS RECONCILIATION PASSED: suggestions only; no identity or site verified; no CRM writes")
