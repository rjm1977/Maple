"""Stage a content-addressed Atlas snapshot; never activate incomplete or older data.
No automatic deploy. D1 access uses a restricted secret, not a repository value.
"""
import argparse,datetime,hashlib,json,os,re,urllib.request
from pathlib import Path
try:
    from .atlas_cloud_runtime import recovery_path
except ImportError:
    from atlas_cloud_runtime import recovery_path
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(",",":"))
def validate(m):
    if m.get("format")!="atlas-cloud-v1" or not re.fullmatch(r"[a-f0-9]{64}",m["snapshot"]) or not re.fullmatch(r"onspd-20\d{2}-\d{2}-[a-f0-9]{16}",m["territoryVersion"]):raise ValueError("Bad manifest")
    date=datetime.date.fromisoformat(m["sourceDate"])
    if date>datetime.date.today():raise ValueError("Future source date")
    pages=m["pages"]
    if not 1<=len(pages)==m["pageCount"]<=10000:raise ValueError("Bad page count")
    seen=set();last={};keys=set();order=[]
    for p in pages:
        d=p["district"];n=p["page"];payload=p["payload"];rows=json.loads(payload)
        if not re.fullmatch(r"(?:SA|CF|NP|BS|HR|LD)\d{1,2}[A-Z]?",d) or not isinstance(n,int) or n!=last.get(d,-1)+1 or len(payload.encode())>65536 or sha(payload)!=p["digest"] or not 1<=len(rows)==p["recordCount"]<=32:raise ValueError("Bad page")
        last[d]=n;keys.add((d,n));order.append([d,n,len(rows),p["digest"]])
        for row in rows:
            k=row["companyNumber"]
            if not re.fullmatch(r"[A-Z0-9]{8}",k) or k in seen or row["registeredOfficeDistrict"]!=d or row["premisesVerified"] is not False or row["buyingIntent"]!="Unknown":raise ValueError("Bad or repeated company identity")
            seen.add(k)
    if not 1<=len(seen)==m["recordCount"]<=100000 or sha(compact([m["sourceDate"],m["territoryVersion"],order]))!=m["snapshot"]:raise ValueError("Manifest digest/count mismatch")
    return m
class D1:
    def __init__(self):
        if os.environ.get("ATLAS_FREE_PLAN_CONFIRMED")!="yes":raise ValueError("Free plan not confirmed; refusing cloud import")
        account=os.environ["CLOUDFLARE_ACCOUNT_ID"];database=os.environ["ATLAS_D1_DATABASE_ID"]
        if not re.fullmatch(r"[a-f0-9]{32}",account) or not re.fullmatch(r"[a-f0-9-]{36}",database):raise ValueError("Invalid destination")
        self.url=f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"
        self.token=os.environ["CLOUDFLARE_API_TOKEN"]
        self.writes=0
    def batch(self,statements):
        if len(statements)>12 or self.writes+4*len(statements)>40000:raise ValueError("Import budget reached")
        req=urllib.request.Request(self.url,data=compact({"batch":[{"sql":q,"params":[str(x) if x is not None else None for x in args]} for q,args in statements]}).encode(),headers={"Authorization":"Bearer "+self.token,"Content-Type":"application/json"},method="POST")
        with urllib.request.urlopen(req,timeout=45) as response:
            result=json.load(response)
        if not result.get("success") or len(result["result"])!=len(statements):raise RuntimeError("D1 batch not confirmed")
        for r in result["result"]:
            if not r.get("success"):raise RuntimeError("D1 statement failed")
            self.writes+=int(r["meta"]["rows_written"])
            if int(r["meta"].get("size_after",0))>250_000_000 or self.writes>40000:raise RuntimeError("Import limit reached")
        return [r["results"] for r in result["result"]]
    def query(self,sql,args=()):return self.batch([(sql,args)])[0]
def stage(db,m,publish=False):
    validate(m)
    s=m["snapshot"]
    expected=(m["sourceDate"],m["territoryVersion"],m["recordCount"],m["pageCount"])
    active=db.query("SELECT m.source_date FROM atlas_catalogue_current c JOIN atlas_catalogue_manifest m ON m.snapshot=c.snapshot WHERE c.id=1")
    if active and active[0]["source_date"]>expected[0]:raise ValueError("Older snapshot rejected before writes")
    saved=db.query("SELECT * FROM atlas_catalogue_manifest WHERE snapshot=?",(s,))
    if not saved:
        db.query("INSERT INTO atlas_catalogue_manifest(snapshot,source_date,territory_version,record_count,page_count,created_at) VALUES(?,?,?,?,?,?)",(s,*expected,datetime.datetime.now(datetime.timezone.utc).isoformat()))
        saved=db.query("SELECT * FROM atlas_catalogue_manifest WHERE snapshot=?",(s,))
    row=saved[0]
    if tuple(row[k] for k in ("source_date","territory_version","record_count","page_count"))!=expected:raise ValueError("Stored manifest mismatch")
    remote=[]
    for offset in range(0,m["pageCount"]+500,500):
        rows=db.query("SELECT district,page,digest,record_count FROM atlas_catalogue_page WHERE snapshot=? ORDER BY district,page LIMIT 500 OFFSET ?",(s,offset))
        remote.extend(rows)
        if len(rows)<500:break
    if len(remote)>m["pageCount"]:raise ValueError("Unexpected remote pages")
    existing={(p["district"],p["page"]):(p["digest"],p["record_count"]) for p in remote}
    pending=[]
    for p in m["pages"]:
        k=(p["district"],p["page"]);v=(p["digest"],p["recordCount"])
        if k in existing:
            if existing.pop(k)!=v:raise ValueError("Stored page conflict")
        else:pending.append(p)
    if existing or (row["status"]=="ready" and pending):raise ValueError("Unexpected or missing page")
    for start in range(0,len(pending),12):
        db.batch([("INSERT INTO atlas_catalogue_page(snapshot,district,page,record_count,digest,payload) VALUES(?,?,?,?,?,?)",(s,p["district"],p["page"],p["recordCount"],p["digest"],p["payload"])) for p in pending[start:start+12]])
    # Independently verify every stored page, not just counts.
    for start in range(0,len(m["pages"]),12):
        batch=m["pages"][start:start+12]
        checked=db.batch([("SELECT digest,payload,record_count FROM atlas_catalogue_page WHERE snapshot=? AND district=? AND page=?",(s,p["district"],p["page"])) for p in batch])
        for p,rows in zip(batch,checked):
            if len(rows)!=1 or rows[0]["digest"]!=p["digest"] or sha(rows[0]["payload"])!=p["digest"] or rows[0]["record_count"]!=p["recordCount"]:raise ValueError("Readback verification failed")
    if row["status"]!="ready":
        db.query("UPDATE atlas_catalogue_manifest SET status='ready' WHERE snapshot=?",(s,))
    if publish:
        db.query("INSERT INTO atlas_catalogue_current(id,snapshot) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot WHERE atlas_catalogue_current.snapshot<>excluded.snapshot",(s,))
        current=db.query("SELECT snapshot FROM atlas_catalogue_current WHERE id=1")
        if not current or current[0]["snapshot"]!=s:raise RuntimeError("Publication not confirmed")
    return {"snapshot":s,"records":m["recordCount"],"pages":m["pageCount"],"insertedPages":len(pending),"published":publish,"meteredWrites":db.writes}
def main():
    p=argparse.ArgumentParser();p.add_argument("manifest");p.add_argument("--publish",action="store_true");a=p.parse_args()
    path=recovery_path(a.manifest)
    if os.environ.get("WORKERS_CI")=="1" and a.publish:raise ValueError("Cloudflare recovery is stage-only; separate publication required")
    print(compact(stage(D1(),json.loads(path.read_text()),a.publish)),flush=True)
if __name__=="__main__":main()
