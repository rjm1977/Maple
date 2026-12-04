"""Download one reviewed, hash-pinned official ONSPD ZIP, not on routine CI."""
import hashlib,os,re,shutil,urllib.request,zipfile
from pathlib import Path
from urllib.parse import urlsplit
from atlas_cloud_runtime import recovery_root

class OfficialRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        u=urlsplit(newurl);h=u.hostname or ""
        if u.scheme!="https" or not (h=="arcgis.com" or h.endswith(".arcgis.com") or h.endswith(".arcgisusercontent.com") or h.endswith(".amazonaws.com") or h=="ons.gov.uk" or h.endswith(".ons.gov.uk") or h=="data.gov.uk" or h.endswith(".data.gov.uk")):raise ValueError("Unapproved official source redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def main():
    root=recovery_root()
    url=os.environ["ONSPD_ARCHIVE_URL"];digest=os.environ["ONSPD_ARCHIVE_SHA256"].lower()
    month=os.environ["ONSPD_MONTH"]
    host=urlsplit(url).hostname or ""
    if urlsplit(url).scheme!="https" or not (host=="ons.gov.uk" or host.endswith(".ons.gov.uk") or host=="data.gov.uk" or host.endswith(".data.gov.uk") or host=="www.arcgis.com" or host.endswith(".arcgis.com")) or not re.fullmatch(r"[a-f0-9]{64}",digest) or not re.fullmatch(r"20\d{2}-(0[1-9]|1[0-2])",month):raise ValueError("Reviewed official URL, month and SHA256 required")
    archive=root/"onspd.zip";out=root/"onspd.csv";h=hashlib.sha256();n=0
    with urllib.request.build_opener(OfficialRedirect()).open(urllib.request.Request(url,headers={"User-Agent":"Maple Atlas official catalogue recovery"}),timeout=120) as r,archive.open("wb") as f:
        if urlsplit(r.geturl()).scheme!="https":raise ValueError("Insecure redirect")
        while chunk:=r.read(1024*1024):
            n+=len(chunk)
            if n>1_500_000_000:raise ValueError("Archive too large")
            h.update(chunk);f.write(chunk)
    if h.hexdigest()!=digest:raise ValueError("Official archive hash mismatch")
    expected="ONSPD_"+__import__("datetime").date.fromisoformat(month+"-01").strftime("%b_%Y").upper()+"_UK.CSV"
    with zipfile.ZipFile(archive) as z:
        members=[x for x in z.infolist() if Path(x.filename).name.upper()==expected]
        if len(members)!=1 or members[0].file_size>3_500_000_000:raise ValueError("Expected single official national CSV")
        with z.open(members[0]) as raw,out.open("wb") as f:shutil.copyfileobj(raw,f,1024*1024)
    archive.unlink()
    h=hashlib.sha256()
    with out.open("rb") as f:
        while chunk:=f.read(1024*1024):h.update(chunk)
    (root/"onspd.sha256").write_text(h.hexdigest())
    print("Verified official ONSPD archive; extracted CSV bytes",out.stat().st_size,flush=True)
if __name__=="__main__":main()
