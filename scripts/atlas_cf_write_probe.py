"""Manual CI transport probe; only a synthetic staging manifest, never publish."""
import json,os,sys,urllib.request,urllib.error
from atlas_cf_preflight import ACCOUNT,DATABASE
from atlas_cloud_stage import compact
ID="b9"*32
URL=f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DATABASE}/query"
def query(body):
    req=urllib.request.Request(URL,data=compact(body).encode(),headers={"Authorization":"Bearer "+os.environ["ATLAS_D1_IMPORT_TOKEN"],"Content-Type":"application/json"},method="POST")
    try:
        with urllib.request.urlopen(req,timeout=20) as response:return json.load(response)
    except urllib.error.HTTPError as e:
        try:
            data=json.loads(e.read(16000))
            print("D1 HTTP",e.code,"error codes",[(x.get("code"),str(x.get("message",""))[:180]) for x in data.get("errors",[])],flush=True)
        except Exception: print("D1 HTTP",e.code,flush=True)
        return None
def main():
    if os.environ.get("WORKERS_CI")!="1" or os.environ.get("ATLAS_FREE_PLAN_CONFIRMED")!="yes":sys.exit("Approved Cloudflare build only")
    check=query({"sql":"SELECT snapshot FROM atlas_catalogue_manifest WHERE snapshot=?","params":[ID]})
    if not check or not check.get("success") or check["result"][0]["results"]:sys.exit("Probe precondition failed")
    statement={"sql":"INSERT INTO atlas_catalogue_manifest(snapshot,source_date,territory_version,record_count,page_count,created_at) VALUES(?,?,?,?,?,?)","params":[ID,"2026-12-04","fixture-write-probe","1","1","2026-12-04T13:10:00Z"]}
    passed=False
    try:
        for label,body in [("batch-string",{"batch":[statement]}),("single-string",statement),("single-number",{**statement,"params":[ID,"2026-12-04","fixture-write-probe",1,1,"2026-12-04T13:10:00Z"]})]:
            result=query(body)
            if result and result.get("success"):
                print("WRITE PROBE PASS",label,flush=True);passed=True;break
            print("WRITE PROBE FAILED",label,flush=True)
    finally:
        cleanup=query({"sql":"DELETE FROM atlas_catalogue_manifest WHERE snapshot=? AND status='staging' AND territory_version='fixture-write-probe'","params":[ID]})
        readback=query({"sql":"SELECT snapshot FROM atlas_catalogue_manifest WHERE snapshot=?","params":[ID]})
        if not readback or readback["result"][0]["results"]:sys.exit("Probe cleanup unconfirmed")
        print("Probe row absent after cleanup",flush=True)
    if not passed:sys.exit("No writable transport confirmed")
if __name__=="__main__":main()
