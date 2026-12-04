"""Research-only diagnostics and deterministic 100-site coverage benchmark.
No CRM writes, contact requests or claims of independently verified accuracy."""
import argparse, collections, hashlib, json, math, re
from pathlib import Path
from urllib.parse import urlsplit
from atlas_reconcile import reconcile, name_key, BOX
from overture_industrial import scan, normalize
from atlas_research import phone, website, unique, build_research
def host(value):
    if not isinstance(value,str):return ""
    try:
        u=urlsplit(value.strip())
        if u.scheme not in ("http","https") or not u.hostname or u.username or u.password:return ""
        if not re.fullmatch(r"[a-zA-Z0-9.-]+",u.hostname) or "." not in u.hostname:return ""
        return u.hostname.lower().removeprefix("www.")
    except ValueError:return ""
def website_diagnostic(properties):
    raw=properties.get("websites")
    if not isinstance(raw,list) or not raw:return "missing"
    hosts={host(v) for v in raw if host(v)}
    if not hosts:return "invalid"
    if len(hosts)>1:return "multiple_domains"
    if unique(raw,website):return "accepted"
    if any(website(v) for v in raw):return "multiple_https_same_domain"
    return "http_only"
def distance(a,b):
    rad=math.pi/180
    return 6371000*math.hypot((a["longitude"]-b["longitude"])*rad*math.cos((a["latitude"]+b["latitude"])*rad/2),(a["latitude"]-b["latitude"])*rad)
def names(p):
    n=p.get("names") or {}
    vals=[n.get("primary")] if isinstance(n,dict) else []
    if isinstance(n,dict):
        for r in n.get("rules") or []:
            if isinstance(r,dict) and r.get("variant") in ("alternate","official","short"):vals.append(r.get("value"))
    return {name_key(v) for v in vals if name_key(v)}
def sample_sites(sites):
    # Reproducible sector-stratified sample, no cherry-picking known contacts.
    buckets=collections.defaultdict(list)
    for s in sites:buckets[s["sector"]].append(s)
    for rows in buckets.values():rows.sort(key=lambda s:hashlib.sha256(("atlas-v1:"+s["id"]).encode()).hexdigest())
    out=[]
    while len(out)<100 and any(buckets.values()):
        for k in sorted(buckets):
            if buckets[k] and len(out)<100:out.append(buckets[k].pop(0))
    return out
def osm_rows(path):
    import osmium
    out=[]
    class Collector(osmium.SimpleHandler):
        def add(self,obj,lon,lat):
            if not (BOX[0]<=lon<=BOX[2] and BOX[1]<=lat<=BOX[3]):return
            t=obj.tags;keys={name_key(t.get(k)) for k in ("name","official_name","alt_name","short_name") if name_key(t.get(k))}
            if not keys:return
            ph={phone(t.get(k)) for k in ("phone","contact:phone") if phone(t.get(k))}
            sites={host(t.get(k)) for k in ("website","contact:website") if host(t.get(k))}
            if not ph and not sites:return
            out.append({"names":keys,"longitude":lon,"latitude":lat,"phones":ph,"domains":sites})
        def node(self,n):
            if n.location.valid():self.add(n,n.location.lon,n.location.lat)
        def way(self,w):
            if not any(w.tags.get(k) for k in ("phone","contact:phone","website","contact:website")):return
            pts=[(n.lon,n.lat) for n in w.nodes if n.location.valid()]
            if pts:self.add(w,sum(p[0] for p in pts)/len(pts),sum(p[1] for p in pts)/len(pts))
    Collector().apply_file(str(path),locations=True,idx="flex_mem")
    return out
def audit(catalogue,features,osm):
    sites=scan(features,BOX)["records"];links={x["siteId"]:x for x in reconcile(catalogue,features)["rows"]}
    props={};duplicates=set()
    for f in features:
        s=normalize(f,BOX)
        if s:
            if s["id"] in props:duplicates.add(s["id"])
            props[s["id"]]=f["properties"]
    accepted={x["placeId"]:x for x in build_research(catalogue,features)["records"]}
    source_index=collections.defaultdict(list)
    for row in osm:
        for key in row["names"]:source_index[key].append(row)
    diag=collections.Counter();sample=sample_sites(sites);counts=collections.Counter()
    for s in sites:
        p=props[s["id"]];diag["all_"+website_diagnostic(p)]+=1
        if links[s["id"]]["researchStatus"]=="name_district_sector_agree":diag["matched_"+website_diagnostic(p)]+=1
    for s in sample:
        p=props[s["id"]];current=accepted.get(s["id"],{})
        counts["current_phone"]+=bool(current.get("phone"));counts["current_website"]+=bool(current.get("website"))
        rawphone=unique(p.get("phones"),phone);rawdomains={host(x) for x in (p.get("websites") or []) if host(x)}
        # Independent source candidates, exact normalized name + <=100m. Conflicts retained as unknown.
        candidates={id(r):r for k in names(p) for r in source_index[k] if distance(s,r)<=100}
        phones=set().union(*(r["phones"] for r in candidates.values())) if candidates else set()
        domains=set().union(*(r["domains"] for r in candidates.values())) if candidates else set()
        if s["id"] in duplicates:phones=set();domains=set();rawphone="";rawdomains=set()
        counts["osm_name_location_match"]+=bool(candidates)
        counts["overture_raw_phone"]+=bool(rawphone);counts["overture_raw_single_domain"]+=len(rawdomains)==1
        counts["osm_single_phone"]+=len(phones)==1;counts["osm_single_domain"]+=len(domains)==1
        counts["phone_agreement"]+=bool(rawphone and phones=={rawphone})
        counts["phone_conflict"]+=bool(rawphone and phones and phones!={rawphone})
        counts["website_agreement"]+=bool(len(rawdomains)==1 and domains==rawdomains)
        counts["website_conflict"]+=bool(rawdomains and domains and domains!=rawdomains)
        counts["combined_phone_candidate"]+=len(phones|({rawphone} if rawphone else set()))==1
        counts["combined_domain_candidate"]+=len(domains|rawdomains)==1
        counts["legal_identity_match"]+=links[s["id"]]["researchStatus"]=="name_district_sector_agree"
    return {"sampleSize":len(sample),"sampleSectors":dict(collections.Counter(s["sector"] for s in sample)),"websiteExclusions":dict(diag),"coverage":dict(counts),"osmRegionalContactObjects":len(osm),"firstPartyVerified":0}
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("catalogue");p.add_argument("places");p.add_argument("osm");a=p.parse_args()
    c=json.loads(Path(a.catalogue).read_text(encoding="utf-8"));f=json.loads(Path(a.places).read_text(encoding="utf-8"))
    result=audit(c,f["features"],osm_rows(a.osm));assert result["sampleSize"]==100
    print("MAPLE ATLAS 100 SITE SOURCE BENCHMARK "+json.dumps(result,sort_keys=True),flush=True)
