"""Site-first Atlas export: contact evidence belongs to the mapped place, not its suggested legal identity."""
import argparse, collections, json, re
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import urlsplit
from atlas_reconcile import reconcile,site_districts,BOX
from overture_industrial import scan,normalize
from atlas_research import phone,unique,address,website
from atlas_contact_audit import host,sample_sites
def website_candidate(values):
    if not isinstance(values,list):return ("","")
    hosts={host(v) for v in values if host(v)}
    if len(hosts)!=1:return ("","")
    domain=next(iter(hosts))
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?\.[a-z]{2,63}",domain):return ("","")
    if any(not p or p.startswith("-") or p.endswith("-") for p in domain.split(".")):return ("","")
    links=sorted({website(v) for v in values if website(v) and host(v)==domain},key=lambda v:(len(v),v))
    return domain,links[0] if links else ""
def build_fusion(catalogue,features):
    links={r["siteId"]:r for r in reconcile(catalogue,features)["rows"]}
    sites=scan(features,BOX)["records"]
    props=collections.defaultdict(list)
    for f in features:
        n=normalize(f,BOX)
        if n:props[n["id"]].append(f)
    rows=[]
    for s in sites:
        variants=props[s["id"]]
        ds=set().union(*(site_districts(f) for f in variants))
        district=next(iter(ds)) if len(ds)==1 else ""
        # A duplicated source ID with different contact evidence is not merged.
        projections=set()
        for f in variants:
            p=f["properties"];domain,url=website_candidate(p.get("websites"))
            projections.add((unique(p.get("phones"),phone),domain,url,address(p,district) if district else ""))
        ph,domain,url,addr=next(iter(projections)) if len(projections)==1 else ("","","","")
        link=links[s["id"]]
        rows.append({**s,**{k:v for k,v in link.items() if k!="siteId"},"district":district,"phone":ph,"domain":domain,"website":url,"site":addr})
    return {"format":"atlas-fusion-v1","source":"Overture Maps Places","retrievedDate":datetime.now(timezone.utc).date().isoformat(),"companySnapshotDate":catalogue["sourceDate"],"bounds":list(BOX),"count":len(rows),"records":rows}
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("catalogue");p.add_argument("places");p.add_argument("output");a=p.parse_args()
    if Path(a.catalogue).stat().st_size>35_000_000 or Path(a.places).stat().st_size>150_000_000:raise ValueError("Input too large")
    c=json.loads(Path(a.catalogue).read_text(encoding="utf-8"));f=json.loads(Path(a.places).read_text(encoding="utf-8"))
    payload=build_fusion(c,f["features"]);sample=sample_sites(payload["records"])
    assert len(sample)==100
    print("ATLAS FUSION REAL COVERAGE "+json.dumps({"sites":payload["count"],"sample":len(sample),"phone":sum(bool(r["phone"]) for r in sample),"domain":sum(bool(r["domain"]) for r in sample),"httpsListed":sum(bool(r["website"]) for r in sample),"address":sum(bool(r["site"]) for r in sample),"unlinked":sum(not r["suggestedCompanyNumber"] for r in sample),"verified":0}),flush=True)
    Path(a.output).write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
