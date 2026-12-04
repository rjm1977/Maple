"""Explicit public asset build. Independent of the failed D1 import; no database access."""
import os, subprocess, sys, tempfile, shutil, json
from pathlib import Path
from atlas_cf_stage import SOURCE_URL, SOURCE_SHA256, SOURCE_MONTH
def main():
    if os.environ.get("WORKERS_CI")!="1" or os.environ.get("ATLAS_FREE_PLAN_CONFIRMED")!="yes":
        sys.exit("Manual Cloudflare public catalogue build requires confirmed Free plan")
    root=Path(__file__).resolve().parents[1]
    output=root/"cloud/fusion/assets/atlas-knowledge"
    # Deliberately narrow process environment. No import token, AI token or deployment credential.
    base={k:os.environ[k] for k in ("PATH","HOME","LANG","LC_ALL","SSL_CERT_FILE","SSL_CERT_DIR","REQUESTS_CA_BUNDLE","WORKERS_CI") if k in os.environ}
    with tempfile.TemporaryDirectory(prefix="maple-public-knowledge-") as d:
        temp=Path(d)
        base.update(ATLAS_CF_RECOVERY="static-public",ATLAS_RECOVERY_TEMP=d,TMPDIR=d,ONSPD_ARCHIVE_URL=SOURCE_URL,ONSPD_ARCHIVE_SHA256=SOURCE_SHA256,ONSPD_MONTH=SOURCE_MONTH)
        def run(cmd,timeout):
            subprocess.run(cmd,cwd=root,env=base,check=True,timeout=timeout)
        run(["python3","scripts/atlas_cloud_ons.py"],300)
        run(["python3","scripts/atlas_cloud_recover.py","--ons-csv",str(temp/"onspd.csv"),"--ons-month",SOURCE_MONTH,"--ons-sha256",(temp/"onspd.sha256").read_text().strip(),"--output",str(temp/"atlas.json"),"--territory-version-file",str(temp/"territory-version")],600)
        generated=temp/"public"
        run(["node","scripts/atlas-static-pack.mjs",str(temp/"atlas.json"),(temp/"territory-version").read_text().strip(),str(generated)],60)
        m=json.loads((generated/"manifest.json").read_text())
        if m["recordCount"]<10000 or m["districts"].get("SA11",{}).get("count",0)<50:
            sys.exit("Unexpected regional coverage; refuse upload")
        if sorted(x.name for x in output.iterdir())!=["manifest.json"] or json.loads((output/"manifest.json").read_text()).get("format")!="maple-public-unpublished":
            sys.exit("Expected clean public asset placeholder")
        shutil.rmtree(output)
        shutil.copytree(generated,output)
        # Only filtered public data placed in the deployment directory. Raw archives stay temporary.
    print("Public catalogue prepared for standard Worker version upload; no D1 writes or AI requests.",flush=True)
if __name__=="__main__":main()
