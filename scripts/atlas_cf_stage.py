"""Manual Cloudflare catalogue recovery. Pin official source; verify, stage, never publish."""
import os, subprocess, sys, tempfile
from pathlib import Path

from atlas_cf_preflight import ACCOUNT, DATABASE, main as preflight
SOURCE_URL="https://www.arcgis.com/sharing/rest/content/items/c30935856807445cb57da840abf54b29/data"
# Observed on official HTTPS download in the disposable runner, 2026-12-04.
# This is a reproducibility pin, not an independently published ONS signature.
SOURCE_SHA256="a67733d8fc3b9b88426ae7b6b0c65ef1388e81a811638619ac481f2e0c1a42e8"
SOURCE_MONTH="2026-11"
def main():
    if os.environ.get("WORKERS_CI")!="1" or os.environ.get("ATLAS_FREE_PLAN_CONFIRMED")!="yes":
        sys.exit("Manual Cloudflare recovery requires confirmed Free plan")
    token=os.environ.get("ATLAS_D1_IMPORT_TOKEN")
    if not token:sys.exit("Import credential not configured")
    preflight()
    # Fail before downloading source data if the exact build credential cannot write D1.
    subprocess.run([sys.executable,"scripts/atlas_cf_write_probe.py"],check=True,timeout=90)
    base={k:v for k,v in os.environ.items() if k not in {"ATLAS_D1_IMPORT_TOKEN","CLOUDFLARE_API_TOKEN","GROQ_API_KEY","GITHUB_TOKEN"}}
    with tempfile.TemporaryDirectory(prefix="maple-atlas-recovery-") as d:
        root=Path(d)
        base.update(ATLAS_CF_RECOVERY="stage-only",ATLAS_RECOVERY_TEMP=d,TMPDIR=d,ONSPD_ARCHIVE_URL=SOURCE_URL,ONSPD_ARCHIVE_SHA256=SOURCE_SHA256,ONSPD_MONTH=SOURCE_MONTH)
        def run(cmd,env=base,timeout=900):
            subprocess.run(cmd,env=env,check=True,timeout=timeout)
        run(["python3","scripts/atlas_cloud_test.py"],timeout=60)
        run(["python3","scripts/atlas_cloud_ons.py"],timeout=300)
        run(["python3","scripts/atlas_cloud_recover.py","--ons-csv",str(root/"onspd.csv"),"--ons-month",SOURCE_MONTH,"--ons-sha256",(root/"onspd.sha256").read_text().strip(),"--output",str(root/"atlas.json"),"--territory-version-file",str(root/"territory-version")],timeout=600)
        run(["node","scripts/atlas_cloud_pack.mjs",str(root/"atlas.json"),(root/"territory-version").read_text().strip(),str(root/"atlas-cloud.json")],timeout=60)
        stage_env={**base,"CLOUDFLARE_ACCOUNT_ID":ACCOUNT,"ATLAS_D1_DATABASE_ID":DATABASE,"CLOUDFLARE_API_TOKEN":token}
        run(["python3","scripts/atlas_cloud_stage.py",str(root/"atlas-cloud.json")],env=stage_env,timeout=300)
    print("Cloudflare staging finished. Source data discarded. No publication, deployment or AI.",flush=True)
if __name__=="__main__":main()
