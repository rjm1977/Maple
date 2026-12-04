"""Bounded Overture Places research pilot. No CRM mutation, contacts or raw company records in logs."""
import argparse, collections, json, math, re, sys
from pathlib import Path
BOXES={"Neath-Swansea-Port Talbot":(-4.06,51.55,-3.64,51.72)}
PATTERNS={
 "manufacturing":r"(?:manufactur(?:er|ing)|factory|metal_fabrication|machine_shop|steel_mill|industrial_engineering|engineering_manufacturing)",
 "logistics":r"(?:warehouse|warehousing|distribution_center|distribution_centre|logistics|freight|trucking_company|storage_and_warehousing)",
 "wholesale":r"(?:wholesale|wholesaler|building_materials_supplier|lumber_yard|timber_merchant)",
 "waste":r"(?:recycling_center|recycling_centre|waste_management|scrap_metal|waste_transfer_station)"
}
def classify(tags):
    for sector,p in PATTERNS.items():
        if any(re.search(r"(?:^|_)"+p+r"(?:_|$)",x) for x in tags):return sector
    return None
def normalize(feature,box):
    if not isinstance(feature,dict):return None
    p=feature.get("properties") or {};g=feature.get("geometry") or {}
    if not isinstance(p,dict) or not isinstance(g,dict):return None
    if g.get("type")!="Point":return None
    xy=g.get("coordinates")
    if not isinstance(xy,list) or len(xy)!=2 or not all(type(v) in (int,float) and math.isfinite(v) for v in xy):return None
    lon,lat=xy
    if not(box[0]<=lon<=box[2] and box[1]<=lat<=box[3]):return None
    identity=p.get("id") or feature.get("id")
    names=p.get("names") or {}
    name=names.get("primary") if isinstance(names,dict) else None
    if not isinstance(identity,str) or not re.fullmatch(r"[a-zA-Z0-9_-]{8,100}",identity) or not isinstance(name,str) or not name.strip() or len(name)>180:return None
    confidence=p.get("confidence")
    if type(confidence) not in (int,float) or not math.isfinite(confidence) or not .7<=confidence<=1:return None
    status=p.get("operating_status")
    if status not in (None,"open"):return None
    taxonomy=p.get("taxonomy") or {}
    primary=taxonomy.get("primary") if isinstance(taxonomy,dict) else None
    basic=p.get("basic_category")
    tags=[x.lower() for x in (primary,basic) if isinstance(x,str)]
    sector=classify(tags)
    if not sector:return None
    if re.fullmatch(r"(?:warehouse|factory|industrial estate|unit\s*\d+|depot|manufacturing|logistics)",name.strip(),re.I):return None
    return {"id":identity,"name":name.strip(),"sector":sector,"category":primary or basic,"longitude":lon,"latitude":lat,"sourceConfidence":confidence,"operatingStatus":status or "unknown","premisesVerified":False,"buyingIntent":"Unknown"}
def scan(features,box):
    records={};conflicts=set();scanned=0;categories=collections.Counter();raw_categories=collections.Counter()
    for f in features:
        scanned+=1
        if scanned>100000:raise ValueError("Regional feature limit exceeded")
        if isinstance(f,dict):
            p=f.get("properties") or {}
            if isinstance(p,dict):
                t=p.get("taxonomy") or {};cat=t.get("primary") if isinstance(t,dict) else None
                if isinstance(cat,str):raw_categories[cat]+=1
        r=normalize(f,box)
        if not r:continue
        k=r["id"]
        if k in conflicts:continue
        if k in records and records[k]!=r:conflicts.add(k);records.pop(k);continue
        records[k]=r
    for r in records.values():categories[r["sector"]]+=1
    return {"scanned":scanned,"retained":len(records),"conflicts":len(conflicts),"sectors":dict(categories),"topCategories":dict(raw_categories.most_common(12)),"records":list(records.values())}
def main():
    p=argparse.ArgumentParser();p.add_argument("input");a=p.parse_args();path=Path(a.input)
    if path.stat().st_size>150_000_000:raise ValueError("Extract exceeds 150 MB")
    with path.open(encoding="utf-8") as f:data=json.load(f)
    if data.get("type")!="FeatureCollection" or not isinstance(data.get("features"),list):raise ValueError("Unexpected Overture export")
    r=scan(data["features"],next(iter(BOXES.values())))
    print("MAPLE OVERTURE LIVE "+json.dumps({k:v for k,v in r.items() if k!="records"},sort_keys=True),flush=True)
    assert r["scanned"]>0 and r["retained"]>0,"No actual relevant mapped sites obtained"
    print("MAPLE OVERTURE LIVE PASSED: actual source points, not verified occupiers or confirmed needs")
if __name__=="__main__":main()
