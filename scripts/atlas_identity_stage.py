"""Stage only the reviewed identity bank, never overwrite Maple Atlas assets.
Input: flat output of atlas_identity.pack. Output: new, isolated static asset tree."""
import argparse, hashlib, json, re, shutil, tempfile
from pathlib import Path

def stage(source, destination):
    source, destination = Path(source).resolve(), Path(destination).resolve()
    if destination.exists() or destination.is_relative_to(source) or source.is_relative_to(destination):
        raise ValueError('Separate new destination required')
    raw=(source/'manifest.json').read_bytes()
    if len(raw)>65536: raise ValueError('Manifest too large')
    m=json.loads(raw)
    snapshot=m.get('snapshot','')
    if m.get('format')!='atom-regional-identity-v1' or not re.fullmatch(r'[a-f0-9]{64}',snapshot):
        raise ValueError('Invalid manifest')
    shards=m.get('shards')
    if not isinstance(shards,dict) or not 1<=len(shards)<=256 or any(not re.fullmatch(r'[a-f0-9]{2}',k) for k in shards):
        raise ValueError('Invalid shard index')
    if {p.name for p in source.iterdir()} != {'manifest.json',*(k+'.json' for k in shards)}:
        raise ValueError('Unexpected input files')
    total=count=0
    for key,meta in shards.items():
        data=(source/(key+'.json')).read_bytes()
        page=json.loads(data)
        if not 1<=len(data)<=2*1024*1024 or len(data)!=meta['bytes'] or hashlib.sha256(data).hexdigest()!=meta['sha256'] or page.get('format')!='atom-regional-identity-v1-shard' or page.get('key')!=key or len(page.get('records',[]))!=meta['count']:
            raise ValueError('Shard integrity failure')
        total+=len(data);count+=meta['count']
    if count!=m['recordCount'] or not 1<=count<=600000 or total>96*1024*1024:
        raise ValueError('Catalogue cap or count mismatch')
    destination.parent.mkdir(parents=True,exist_ok=True)
    temp=Path(tempfile.mkdtemp(prefix='identity-stage-',dir=destination.parent))
    try:
        root=temp/'identity-bank'; version=root/snapshot
        version.mkdir(parents=True)
        (root/'manifest.json').write_bytes(raw)
        for key in shards:
            shutil.copyfile(source/(key+'.json'),version/(key+'.json'))
        temp.rename(destination)
    except Exception:
        shutil.rmtree(temp,ignore_errors=True)
        raise
    return {'snapshot':snapshot,'manifestSha256':hashlib.sha256(raw).hexdigest(),'records':count,'files':len(shards)+1,'shardBytes':total}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('destination');a=p.parse_args()
    print(json.dumps(stage(a.source,a.destination)))
