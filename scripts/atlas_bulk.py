"""Atlas bulk lab: streamed official snapshots, deduplicated SQLite research catalogue, atomic publication.
Never import into CRM or publish raw company data in CI. Python stdlib only."""
import argparse, csv, hashlib, io, json, os, re, sqlite3, tempfile, time, zipfile, resource
from pathlib import Path
from urllib.request import Request, urlopen, build_opener, HTTPRedirectHandler
from urllib.parse import urlparse, urljoin
from html.parser import HTMLParser
from companies_house_filter import select
HOST="download.companieshouse.gov.uk"
CATALOGUE="https://"+HOST+"/"
LIMIT=110_000_000
class SameOrigin(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        u=urlparse(newurl)
        if u.scheme!="https" or u.netloc!=HOST:raise ValueError("Unexpected source redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
class Links(HTMLParser):
    def __init__(self):super().__init__();self.links=[]
    def handle_starttag(self,tag,attrs):
        if tag=="a":
            href=dict(attrs).get("href","")
            u=urlparse(urljoin(CATALOGUE,href))
            if u.scheme=="https" and u.netloc==HOST and re.fullmatch(r"/BasicCompanyData-\d{4}-\d{2}-\d{2}-part\d+_\d+\.zip",u.path) and not u.query:self.links.append(u.path)
def catalogue_parts(raw):
    parser=Links();parser.feed(raw)
    groups={}
    for path in parser.links:
        m=re.fullmatch(r"/BasicCompanyData-(\d{4}-\d{2}-\d{2})-part(\d+)_(\d+)\.zip",path)
        date,n,total=m[1],int(m[2]),int(m[3])
        if 1<=n<=total<=20:groups.setdefault((date,total),{})[n]=path
    valid=[(date,total,parts) for (date,total),parts in groups.items() if set(parts)==set(range(1,total+1))]
    if not valid:raise ValueError("No complete official multipart snapshot in catalogue")
    date,total,parts=max(valid,key=lambda x:x[0])
    if sum(1 for d,_,_ in valid if d==date)!=1:raise ValueError("Ambiguous source snapshot")
    return date,[CATALOGUE.rstrip("/")+parts[i] for i in range(1,total+1)]
def fetch(opener,url,path=None):
    parsed=urlparse(url)
    if parsed.scheme!="https" or parsed.netloc!=HOST:raise ValueError("Unapproved source")
    digest=hashlib.sha256();size=0
    with opener.open(Request(url,headers={"User-Agent":"FSI-Industrial-Atlas-research/1.0","Accept":"*/*"}),timeout=60) as r:
        if r.status!=200:raise ValueError("Source HTTP "+str(r.status))
        if path is None:
            data=r.read(1_000_001)
            if len(data)>1_000_000:raise ValueError("Catalogue too large")
            return data.decode("utf-8")
        with open(path,"wb") as out:
            while chunk:=r.read(1024*1024):
                size+=len(chunk)
                if size>LIMIT:raise ValueError("Part exceeds download bound")
                digest.update(chunk);out.write(chunk)
    return size,digest.hexdigest()
FIELDS=["CompanyName","CompanyNumber","CompanyStatus","RegAddress.PostCode",*[f"SICCode.SicText_{i}" for i in range(1,5)]]
def ingest(db,path):
    scanned=matched=malformed=0
    widths={}
    with zipfile.ZipFile(path) as z:
        members=[m for m in z.infolist() if m.filename.lower().endswith(".csv")]
        if len(members)!=1 or members[0].file_size>1_200_000_000:raise ValueError("Unexpected CSV archive")
        with z.open(members[0]) as raw,io.TextIOWrapper(raw,encoding="utf-8-sig",errors="strict",newline="") as f:
            reader=csv.reader(f,strict=True);header=[h.strip().lstrip("\ufeff") for h in next(reader)]
            if len(set(header))!=len(header) or not set(FIELDS).issubset(header):raise ValueError("Invalid Companies House CSV header")
            indices=[header.index(k) for k in FIELDS]
            for row in reader:
                scanned+=1
                if len(row)!=len(header):
                    # Never realign malformed rows or infer missing fields. Preserve only counts.
                    malformed+=1;delta=len(row)-len(header);widths[delta]=widths.get(delta,0)+1
                    if malformed>100:raise ValueError("Malformed row absolute threshold exceeded")
                    continue
                p=select(dict(zip(FIELDS,(row[i] for i in indices))))
                if not p:continue
                matched+=1
                # Exact source number, never name dedupe; conflicting source rows quarantined.
                key=p["companyNumber"];payload=json.dumps(p,ensure_ascii=False,sort_keys=True,separators=(",",":"))
                before=db.execute("SELECT payload FROM records WHERE number=?",(key,)).fetchone()
                if before is None:
                    db.execute("INSERT INTO records VALUES(?,?,?,0)",(key,p["registeredOfficeDistrict"],payload))
                elif before[0]!=payload:db.execute("UPDATE records SET conflict=1 WHERE number=?",(key,))
    if malformed:
        print("MAPLE ATLAS ROW QUARANTINE",json.dumps({"scanned":scanned,"malformed":malformed,"columnCountDeltas":widths}),flush=True)
        if malformed*10000>scanned:raise ValueError("Malformed row fraction exceeds 0.01 percent")
    return scanned,matched,malformed
def build(paths,output,source_date):
    output=Path(output);output.parent.mkdir(parents=True,exist_ok=True)
    started=time.monotonic();counts=[];fd,tmp=tempfile.mkstemp(prefix="atlas-",suffix=".sqlite",dir=output.parent);os.close(fd)
    try:
        with sqlite3.connect(tmp) as db:
            db.executescript("CREATE TABLE records(number TEXT PRIMARY KEY,district TEXT NOT NULL,payload TEXT NOT NULL,conflict INTEGER NOT NULL);CREATE TABLE manifest(source_date TEXT, parts INTEGER, scanned INTEGER, matched INTEGER, malformed INTEGER);")
            for path in paths:
                scanned,matched,malformed=ingest(db,path);counts.append((scanned,matched,malformed));print("MAPLE ATLAS PART",len(counts),"scanned",scanned,"matched",matched,"malformed",malformed,flush=True)
            if not counts or sum(x[0] for x in counts)==0:raise ValueError("Empty snapshot")
            conflicts=db.execute("SELECT count(*) FROM records WHERE conflict=1").fetchone()[0]
            db.execute("DELETE FROM records WHERE conflict=1")
            db.execute("CREATE INDEX district_number ON records(district,number)")
            db.execute("INSERT INTO manifest VALUES(?,?,?,?,?)",(source_date,len(counts),sum(x[0] for x in counts),sum(x[1] for x in counts),sum(x[2] for x in counts)))
            n=db.execute("SELECT count(*) FROM records").fetchone()[0]
            assert db.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
            district=db.execute("SELECT district FROM records LIMIT 1").fetchone()
            plan=db.execute("EXPLAIN QUERY PLAN SELECT number,payload FROM records WHERE district=? ORDER BY number LIMIT 50",district or ("SA11",)).fetchall()
            assert any("district_number" in str(x) for x in plan)
            q=time.monotonic();db.execute("SELECT number,payload FROM records WHERE district=? ORDER BY number LIMIT 50",district or ("SA11",)).fetchall();query_ms=round((time.monotonic()-q)*1000,2)
        os.replace(tmp,output)
        result={"sourceDate":source_date,"parts":len(counts),"scanned":sum(x[0] for x in counts),"matchedRows":sum(x[1] for x in counts),"uniqueCandidates":n,"quarantined":conflicts,"malformedRows":sum(x[2] for x in counts),"seconds":round(time.monotonic()-started,2),"indexedQueryMs":query_ms,"peakRssMiB":round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,1)}
        print("MAPLE ATLAS BUILD "+json.dumps(result),flush=True);return result
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
def live(export_path=None):
    opener=build_opener(SameOrigin())
    try:
        date,urls=catalogue_parts(fetch(opener,CATALOGUE))
    except ValueError as e:
        # Pinned recovery manifest from the publisher's 3 Dec 2026 published file listing.
        # Never guess a newer month or call a partial set a complete snapshot.
        print("MAPLE ATLAS CATALOGUE UNAVAILABLE",str(e),"; testing published December manifest",flush=True)
        date="2026-12-03"
        urls=[CATALOGUE+f"BasicCompanyData-{date}-part{i}_7.zip" for i in range(1,8)]
    print("MAPLE ATLAS OFFICIAL SNAPSHOT",date,"parts",len(urls),flush=True)
    with tempfile.TemporaryDirectory() as d:
        paths=[]
        for i,url in enumerate(urls):
            p=Path(d)/f"part{i+1}.zip";size,sha=fetch(opener,url,p);print("MAPLE ATLAS DOWNLOAD",i+1,"bytes",size,"sha256",sha,flush=True);paths.append(p)
        r=build(paths,Path(d)/"atlas.sqlite",date)
        assert r["scanned"]>1_000_000 and r["uniqueCandidates"]>0 and r["parts"]==len(urls)
        if export_path:
            from export_atlas import export_atlas
            export_atlas(Path(d)/"atlas.sqlite",export_path)
        print("MAPLE ATLAS LIVE ALL PARTS PROCESSED; explicit malformed and conflicting row exclusions; raw archives discarded; no records published",flush=True)
if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--live",action="store_true");parser.add_argument("--browser-export");args=parser.parse_args()
    if not args.live or os.environ.get("GITHUB_ACTIONS")!="true":raise SystemExit("Live lab only; use build() for local files")
    if args.browser_export and not Path(args.browser_export).resolve().is_relative_to(Path(os.environ["RUNNER_TEMP"]).resolve()):raise SystemExit("Export must stay inside runner temporary directory")
    live(args.browser_export)
