"""Use original official Companies House pipeline with exact live ONS postcode membership.
The source CSV is a verified official ONSPD download in the disposable cloud runner.
Only district, registered company identity and SIC are retained, not home/street addresses.
"""
import argparse,csv,hashlib,json,os,re
from pathlib import Path
import atlas_bulk
from atlas_cloud_runtime import recovery_path
from companies_house_filter import select as original_select
# Existing territory: South/West Wales, Powys, Bristol, South Gloucestershire, Herefordshire.
# Retain existing Atlas postcode prefixes; never silently extend geography.
AUTHORITY_CODES={"W06000008","W06000009","W06000010","W06000011","W06000012","W06000013","W06000014","W06000015","W06000016","W06000018","W06000019","W06000020","W06000021","W06000022","W06000023","W06000024","E06000019","E06000023","E06000025"}
PC=re.compile(r"^(?:SA|CF|NP|BS|HR|LD)\d{1,2}[A-Z]?\d[A-Z]{2}$")
def canonical(s):return "".join((s or "").upper().split())
def territory(stream):
    reader=csv.DictReader(stream)
    names={x.lower().strip():x for x in (reader.fieldnames or [])}
    # November 2026 ONSPD adopted entity-code field names. Accept only the observed
    # LAD column or the previous documented OSLAUA; reject ambiguous schemas.
    lad=[k for k in ("lad26cd","oslaua") if k in names]
    if not {"pcds","doterm"}.issubset(names) or len(lad)!=1:raise ValueError("Unexpected or ambiguous ONSPD fields")
    lad_column=names[lad[0]]
    valid={}; conflicts=set()
    for row in reader:
        pc=canonical(row[names["pcds"]])
        if not PC.fullmatch(pc) or (row[names["doterm"]] or "").strip():continue
        code=(row[lad_column] or "").strip().upper()
        if not re.fullmatch(r"[EW]\d{8}",code):continue
        if pc in valid and valid[pc]!=code:conflicts.add(pc)
        valid[pc]=code
    return frozenset(pc for pc,code in valid.items() if pc not in conflicts and code in AUTHORITY_CODES)
def selector(allowed):
    def choose(row):
        if canonical(row.get("RegAddress.PostCode")) not in allowed:return None
        return original_select(row)
    return choose
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--ons-csv",required=True);p.add_argument("--ons-month",required=True)
    p.add_argument("--ons-sha256",required=True);p.add_argument("--output",required=True)
    p.add_argument("--territory-version-file",required=True)
    a=p.parse_args()
    for f in [a.ons_csv,a.output,a.territory_version_file]:recovery_path(f)
    if not re.fullmatch(r"20\d{2}-(0[1-9]|1[0-2])",a.ons_month):raise ValueError("Invalid ONS release month")
    h=hashlib.sha256()
    with open(a.ons_csv,"rb") as f:
        while chunk:=f.read(1024*1024):h.update(chunk)
    if h.hexdigest()!=a.ons_sha256.lower():raise ValueError("ONSPD hash mismatch")
    with open(a.ons_csv,encoding="utf-8-sig",newline="") as f:allowed=territory(f)
    if len(allowed)<1000:raise ValueError("ONSPD coverage implausibly small")
    version="onspd-"+a.ons_month+"-"+hashlib.sha256((h.hexdigest()+",".join(sorted(AUTHORITY_CODES))).encode()).hexdigest()[:16]
    atlas_bulk.select=selector(allowed)
    atlas_bulk.live(a.output)
    Path(a.territory_version_file).write_text(version,encoding="utf-8")
    print("ATLAS TERRITORY",version,"live eligible postcodes",len(allowed),flush=True)
if __name__=="__main__":main()
