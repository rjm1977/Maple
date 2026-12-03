"""Offline Companies House bulk research prototype. Input official CSV or ZIP, no network or CRM writes."""
import argparse, csv, io, json, re, zipfile
from pathlib import Path
PREFIXES={"SA","CF","NP","BS","HR","LD"}
def select(row):
    number=(row.get("CompanyNumber") or "").strip().upper()
    name=(row.get("CompanyName") or "").strip()
    status=(row.get("CompanyStatus") or "").strip().lower()
    postcode=(row.get("RegAddress.PostCode") or "").strip().upper()
    match=re.fullmatch(r"([A-Z]{1,2})\d[A-Z0-9]?\s*\d[A-Z]{2}",postcode)
    if not re.fullmatch(r"[A-Z0-9]{8}",number) or not name or status!="active" or not match or match[1] not in PREFIXES:return None
    codes=[]
    for i in range(1,5):
        code=re.match(r"^\s*(\d{5})(?:\s|$)",row.get(f"SICCode.SicText_{i}") or "")
        if code:
            v=code[1]
            if 10<=int(v[:2])<=33 or v[:2] in {"38","46"} or v in {"49410","52101","52102","52103","52219","52241","52242","52243","52290"}:codes.append(v)
    if not codes:return None
    return {"companyNumber":number,"name":name[:180],"registeredOfficeDistrict":postcode.replace(" ","")[:-3],"sicCodes":sorted(set(codes)),"sourceUrl":"https://find-and-update.company-information.service.gov.uk/company/"+number,"premisesVerified":False,"buyingIntent":"Unknown"}
def filter_csv(stream,limit=10000):
    reader=csv.DictReader(stream);reader.fieldnames=[x.strip().lstrip("\ufeff") for x in (reader.fieldnames or [])]
    required={"CompanyName","CompanyNumber","CompanyStatus","RegAddress.PostCode","SICCode.SicText_1"}
    if not required.issubset(reader.fieldnames):raise ValueError("Unexpected Companies House schema")
    count=matched=0;rows=[];seen=set()
    for row in reader:
        count+=1;p=select(row)
        if p:
            matched+=1
            if len(rows)<limit and p["companyNumber"] not in seen:rows.append(p);seen.add(p["companyNumber"])
    return {"scanned":count,"matchingRows":matched,"returned":len(rows),"possiblyTruncated":matched>len(rows),"records":rows}
def read_file(path,limit):
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            members=[m for m in z.infolist() if m.filename.lower().endswith(".csv")]
            if len(members)!=1 or members[0].file_size>3_000_000_000:raise ValueError("Use one official CSV archive, maximum 3GB uncompressed")
            with z.open(members[0]) as f,io.TextIOWrapper(f,encoding="utf-8-sig",errors="strict",newline="") as stream:return filter_csv(stream,limit)
    with open(path,encoding="utf-8-sig",newline="") as stream:return filter_csv(stream,limit)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("input");p.add_argument("output");p.add_argument("--limit",type=int,default=10000);a=p.parse_args()
    if not 1<=a.limit<=10000:raise ValueError("Limit 1-10000")
    result=read_file(a.input,a.limit);Path(a.output).write_text(json.dumps(result,ensure_ascii=False),encoding="utf-8");print({k:v for k,v in result.items() if k!="records"})
