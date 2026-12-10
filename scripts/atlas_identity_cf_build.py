"""One manually approved rebuild on the existing free Cloudflare build service."""
import hashlib,json,os,subprocess,sys,tempfile
from pathlib import Path
from atlas_cf_stage import SOURCE_URL,SOURCE_SHA256,SOURCE_MONTH
from atlas_identity_stage import stage
ROOT=Path(__file__).resolve().parents[1]
def main():
    if os.environ.get('WORKERS_CI')!='1' or os.environ.get('ATLAS_FREE_PLAN_CONFIRMED')!='yes' or os.environ.get('ATOM_IDENTITY_BUILD_APPROVED')!='yes':
        raise SystemExit('Approved free Cloudflare build required')
    dest=ROOT/'identity-provider-assets'
    if dest.exists():raise SystemExit('Unexpected existing asset tree')
    # Preserve the known source/territory gate, isolate source data in a temporary folder.
    with tempfile.TemporaryDirectory(prefix='atom-registry-recovery-') as folder:
        temp=Path(folder)
        clean={k:os.environ[k] for k in ('PATH','HOME','LANG','LC_ALL','SSL_CERT_FILE','SSL_CERT_DIR','REQUESTS_CA_BUNDLE','WORKERS_CI') if k in os.environ}
        clean.update(ATLAS_FREE_PLAN_CONFIRMED='yes',ATOM_IDENTITY_BUILD_APPROVED='yes',ATLAS_CF_RECOVERY='static-public',ATLAS_RECOVERY_TEMP=folder,TMPDIR=folder,ONSPD_ARCHIVE_URL=SOURCE_URL,ONSPD_ARCHIVE_SHA256=SOURCE_SHA256,ONSPD_MONTH=SOURCE_MONTH)
        def run(script,args,timeout):
            subprocess.run([sys.executable,str(ROOT/'scripts'/script),*args],cwd=ROOT,env=clean,check=True,timeout=timeout)
        run('atlas_cloud_ons.py',[],300)
        run('atlas_identity.py',['--ons-csv',str(temp/'onspd.csv'),'--ons-month',SOURCE_MONTH,'--ons-sha256',(temp/'onspd.sha256').read_text().strip(),'--output',str(temp/'pack')],600)
        result=stage(temp/'pack',dest)
        manifest=json.loads((dest/'identity-bank'/'manifest.json').read_text())
        # Real acceptance test; never special-case or insert the test company.
        from atlas_identity import shard_key
        key=shard_key('Floor Furnishings Limited')
        shard=dest/'identity-bank'/manifest['snapshot']/(key+'.json')
        matches=[r for r in json.loads(shard.read_text())['records'] if r[0]=='02035005'] if shard.exists() else []
        if len(matches)!=1 or matches[0][2]!='CF24' or '43330' not in matches[0][4]:
            raise ValueError('Floor Furnishings not independently found in the actual official snapshot')
        print('ATOM_REAL_REGIONAL_IDENTITY_READY '+json.dumps({**result,'sourceDate':manifest['sourceDate'],'scanned':manifest['scanned'],'floorFurnishings':matches[0]}),flush=True)
        # Raw national archives are temporary, not published as assets.
if __name__=='__main__':main()
