"""Build a local-only mapped pilot from a user-requested Overture extract.
Never reads CI exports, credentials, or production customer records."""
import argparse,json,os,tempfile
from pathlib import Path
from atlas_fusion import build_fusion
def main():
    p=argparse.ArgumentParser()
    p.add_argument("places");p.add_argument("directory")
    a=p.parse_args()
    home=Path(a.directory).resolve()
    file=Path(a.places)
    if file.stat().st_size>150_000_000:raise ValueError("Map extract too large")
    src=json.loads(file.read_text(encoding="utf-8"))
    if src.get("type")!="FeatureCollection" or not isinstance(src.get("features"),list):raise ValueError("Invalid map extract")
    company=home/"atlas-real.json"
    # No legal catalogue supplied: explicit placeholder date, no legal match suggestions.
    c={"format":"fsi-atlas-v1","sourceDate":"1970-01-01","count":0,"records":[]}
    if company.is_file():
        if company.stat().st_size>35_000_000:raise ValueError("Company catalogue too large")
        c=json.loads(company.read_text(encoding="utf-8"))
    result=build_fusion(c,src["features"])
    if not 0<result["count"]<=10000:raise ValueError("Missing or oversized mapped catalogue")
    payload=json.dumps(result,ensure_ascii=False,separators=(",",":")).encode("utf-8")
    if len(payload)>15_000_000:raise ValueError("Mapped catalogue exceeds size bound")
    fd,name=tempfile.mkstemp(prefix="atlas-refresh-",dir=home)
    try:
        with os.fdopen(fd,"wb") as f:f.write(payload)
        os.replace(name,home/"atlas-fusion.json")
    finally:
        if os.path.exists(name):os.unlink(name)
    print("Atlas mapped trial ready:",result["count"],"regional mapped businesses; Companies House catalogue", "supplied" if company.is_file() else "not supplied",flush=True)
if __name__=="__main__":main()
