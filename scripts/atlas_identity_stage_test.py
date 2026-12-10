from atlas_identity_stage import stage
from pathlib import Path
import tempfile,json,hashlib
with tempfile.TemporaryDirectory() as d:
 p=Path(d);src=p/'pack';src.mkdir();out=p/'staged';snap='a'*64
 data=json.dumps({'format':'atom-regional-identity-v1-shard','key':'27','records':[['00000001','Floor Fixture Limited','CF24','active',['43330']]]}).encode();(src/'27.json').write_bytes(data)
 m={'format':'atom-regional-identity-v1','snapshot':snap,'recordCount':1,'shards':{'27':{'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'count':1}}};raw=json.dumps(m).encode();(src/'manifest.json').write_bytes(raw)
 r=stage(src,out);assert r['manifestSha256']==hashlib.sha256(raw).hexdigest();assert (out/'identity-bank'/snap/'27.json').read_bytes()==data;assert (out/'identity-bank/manifest.json').read_bytes()==raw
 def reject(fn):
  try:fn()
  except ValueError:return
  raise AssertionError('not rejected')
 reject(lambda:stage(src,out));(src/'extra.json').write_text('{}');reject(lambda:stage(src,p/'extra-out'));(src/'extra.json').unlink();(src/'27.json').write_bytes(data+b' ');reject(lambda:stage(src,p/'tampered'));assert not (p/'tampered').exists();reject(lambda:stage(src,src/'inside'))
 print('8 asset staging assertions passed')
