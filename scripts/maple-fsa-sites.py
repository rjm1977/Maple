"""One regional official-source snapshot, not a per-search API call. Store only industrial premises."""
import json,re,os,sys,time,xml.etree.ElementTree as ET
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request,urlopen
AUTH={"neath port talbot","swansea","bridgend","cardiff","carmarthenshire","newport","caerphilly","rhondda cynon taf","powys","pembrokeshire","blaenau gwent","merthyr tydfil","torfaen","monmouthshire","vale of glamorgan","the vale of glamorgan","bristol, city of","bristol","south gloucestershire","herefordshire, county of","herefordshire","ceredigion"}
IND=re.compile(r"\b(?:industrial estate|industrial park|trading estate|business park|enterprise park|distribution cent(?:re|er)|warehouse|factory|industrial unit)\b",re.I)
PC=re.compile(r"^((?:SA|CF|NP|BS|HR|LD)\d{1,2}[A-Z]?)\s*(\d[A-Z]{2})$")
TYPES={"manufacturers/packers":"Food production","distributors/transporters":"Food distribution"}
HEADERS={"Accept":"application/json","x-api-version":"2","accept-language":"en-GB","User-Agent":"Maple Atlas regional public source snapshot"}
def fetch(url,max_bytes,headers=HEADERS):
    u=urlsplit(url)
    if u.scheme!="https" or u.hostname not in {"api.ratings.food.gov.uk","ratings.food.gov.uk"} or u.username or u.password:raise ValueError("Unexpected official FSA URL")
    with urlopen(Request(url,headers=headers),timeout=20) as r:
        if urlsplit(r.geturl()).scheme!="https" or urlsplit(r.geturl()).hostname not in {"api.ratings.food.gov.uk","ratings.food.gov.uk"}:raise ValueError("Unexpected redirect")
        raw=r.read(max_bytes+1)
    if len(raw)>max_bytes:raise ValueError("Source size bound")
    return raw
def extract(raw,authority,allowed_districts):
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():raise ValueError("Unexpected XML declarations")
    xml=ET.fromstring(raw)
    rows=[]
    for e in xml.iter("EstablishmentDetail"):
        get=lambda k:(e.findtext(k) or "").strip()
        typ=TYPES.get(get("BusinessType").lower())
        pc=PC.fullmatch(get("PostCode").upper())
        if not typ or not pc or pc[1] not in allowed_districts:continue
        if get("LocalAuthorityName").lower() not in AUTH or get("LocalAuthorityName").lower()!=authority:continue
        address=", ".join(dict.fromkeys(get("AddressLine"+str(i)) for i in range(1,5) if get("AddressLine"+str(i))))
        name=get("BusinessName");id=get("FHRSID")
        if not IND.search(address) or not 1<=len(name)<=180 or not re.fullmatch(r"[1-9]\d{0,12}",id) or len(address)>240:continue
        # Never retain residential-only addresses or individual contact details.
        if re.search(r"\b(?:flat|apartment|private dwelling|home address)\b",address,re.I):continue
        rating=get("RatingValue").lower()
        if rating in {"exempt","awaitinginspection","awaiting inspection","awaiting publication"}:continue
        postcode=pc[1]+" "+pc[2]
        rows.append({"id":"fsa:"+id,"name":name,"district":pc[1],"postcode":postcode,"address":address+", "+postcode,"url":"https://ratings.food.gov.uk/business/"+id,"evidenceType":"fsa-industrial","activity":typ,"signal":"FSA public establishment listing at an industrial address. Current operation and contact still need confirmation.","priority":9 if typ=="Food distribution" else 8,"identityHold":False,"guidance":{"product":"Electric counterbalance, pallet trucks or fleet servicing","question":"How do you handle incoming goods and finished pallets, and who looks after the equipment?"}})
    return rows
def main():
    if os.environ.get("WORKERS_CI")!="1" or os.environ.get("ATLAS_FREE_PLAN_CONFIRMED")!="yes":sys.exit("Manual public source build only")
    assets=Path(__file__).resolve().parents[1]/"cloud/fusion/assets"
    manifest=json.loads((assets/"atlas-knowledge/manifest.json").read_text());districts=set(manifest["districts"])
    data=json.loads(fetch("https://api.ratings.food.gov.uk/Authorities",2_000_000))
    authorities=[a for a in data["authorities"] if str(a.get("Name","")).strip().lower() in AUTH]
    if not 14<=len(authorities)<=22:raise ValueError("Unexpected regional authority coverage")
    groups={};seen=set();failed=[];successful=0
    for a in authorities:
        key=a["Name"].strip().lower()
        try:
            file=a["FileName"]
            if not re.fullmatch(r"https://ratings\.food\.gov\.uk/OpenDataFiles/FHRS\d+en-GB\.xml",file,re.I):raise ValueError("Unexpected FSA file URL")
            rows=extract(fetch(file,25_000_000,{"User-Agent":HEADERS["User-Agent"],"Accept":"application/xml"}),key,districts)
            successful+=1
            for row in rows:
                if row["id"] in seen:continue
                seen.add(row["id"]);groups.setdefault(row["district"],[]).append(row)
        except Exception as e:failed.append({"authority":key,"reason":type(e).__name__})
        time.sleep(.25)
    if successful<10 or len(seen)<20:raise ValueError("Insufficient FSA source evidence; refuse release")
    result={"format":"maple-fsa-industrial-v1","retrievedDate":datetime.now(timezone.utc).date().isoformat(),"source":"Food Standards Agency","attribution":"Open Government Licence v3.0","authorities":successful,"failedAuthorities":failed,"count":len(seen),"districts":groups}
    raw=json.dumps(result,ensure_ascii=False,separators=(",",":"))
    if len(raw.encode())>1_000_000:raise ValueError("FSA asset size bound")
    (assets/"atlas-sites.json").write_text(raw,encoding="utf-8")
    print("FSA_INDUSTRIAL_READY",json.dumps({"records":len(seen),"districts":len(groups),"authorities":successful,"failed":failed}),flush=True)
if __name__=="__main__":main()
