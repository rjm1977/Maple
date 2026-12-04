"""One manually triggered, bounded Cloudflare build. Audit dependencies and pin public source archive.
No production writes, no deploy, no AI. Source files discarded before exit."""
import csv,hashlib,json,os,subprocess,sys,tempfile,urllib.request,urllib.error,zipfile
from pathlib import Path
from urllib.parse import urlsplit
from atlas_cf_preflight import ITEM,read_json
from atlas_bulk import catalogue_parts,fetch,SameOrigin,CATALOGUE
from atlas_cloud_recover import territory

def audit():
    result=subprocess.run(["npm","audit","--omit=dev","--json"],capture_output=True,text=True,timeout=60)
    j=json.loads(result.stdout)
    if "error" in j:raise ValueError("npm advisory service unavailable")
    for name,v in j.get("vulnerabilities",{}).items():
        print("ADVISORY",json.dumps({"name":name,"severity":v["severity"],"direct":v.get("isDirect"),"range":v.get("range"),"fix":v.get("fixAvailable"),"via":[{"title":x.get("title"),"url":x.get("url"),"range":x.get("range")} if isinstance(x,dict) else x for x in v.get("via",[])]}),flush=True)
    print("AUDIT TOTALS",json.dumps(j.get("metadata",{}).get("vulnerabilities",{})),flush=True)

class OfficialDownload(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        u=urlsplit(newurl);h=u.hostname or ""
        if u.scheme!="https" or not (h=="arcgis.com" or h.endswith(".arcgis.com") or h.endswith(".arcgisusercontent.com") or h.endswith(".amazonaws.com") or h.endswith(".ons.gov.uk")):raise ValueError("Unapproved source redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def source():
    meta=read_json("https://www.arcgis.com/sharing/rest/content/items/"+ITEM+"?f=json")
    if meta.get("id")!=ITEM or meta.get("access")!="public" or "November 2026" not in meta.get("title","") or "Postcode Directory" not in meta.get("title",""):raise ValueError("Unexpected source metadata")
    url="https://www.arcgis.com/sharing/rest/content/items/"+ITEM+"/data"
    h=hashlib.sha256();n=0
    with tempfile.TemporaryDirectory(prefix="maple-verified-source-") as d:
        archive=Path(d)/"onspd.zip"
        with urllib.request.build_opener(OfficialDownload()).open(urllib.request.Request(url,headers={"User-Agent":"Maple Atlas official catalogue recovery"}),timeout=90) as r, archive.open("wb") as out:
            while chunk:=r.read(1024*1024):
                n+=len(chunk)
                if n>500_000_000:raise ValueError("Archive exceeded audit bound")
                h.update(chunk);out.write(chunk)
        with zipfile.ZipFile(archive) as z:
            members=[x for x in z.infolist() if Path(x.filename).name.upper()=="ONSPD_NOV_2026_UK.CSV"]
            if len(members)!=1 or members[0].file_size>3_500_000_000:raise ValueError("Expected national CSV absent")
            import io
            with z.open(members[0]) as raw,io.TextIOWrapper(raw,encoding="utf-8-sig",newline="") as f:fields=next(csv.reader(f))
            print("ONSPD HEADER",json.dumps(fields),flush=True)
            print("ONSPD OBSERVED ARCHIVE",json.dumps({"url":url,"sha256":h.hexdigest(),"bytes":n,"month":"2026-11"}),flush=True)
            with z.open(members[0]) as raw,io.TextIOWrapper(raw,encoding="utf-8-sig",newline="") as f:allowed=territory(f)
            if len(allowed)<1000:raise ValueError("Territory too small")
        print("ONSPD OBSERVED PIN",json.dumps({"url":url,"sha256":h.hexdigest(),"bytes":n,"eligiblePostcodes":len(allowed),"month":"2026-11"}),flush=True)
    opener=urllib.request.build_opener(SameOrigin())
    manifests=[]
    for page in (CATALOGUE+"en_output.html",CATALOGUE):
        try:manifests.append(catalogue_parts(fetch(opener,page)))
        except (ValueError,OSError):pass
    if not manifests:raise ValueError("No complete Companies House release")
    date,parts=max(manifests,key=lambda m:m[0])
    print("COMPANIES HOUSE RELEASE",date,"parts",len(parts),flush=True)
if __name__=="__main__":
    if os.environ.get("WORKERS_CI")!="1" and os.environ.get("GITHUB_ACTIONS")!="true":sys.exit("Disposable cloud CI only")
    audit()
    source()
    print("Source audit complete. No production writes or AI calls.",flush=True)
