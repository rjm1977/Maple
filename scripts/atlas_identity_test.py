import atlas_identity as a
import json, sqlite3, tempfile, hashlib
from pathlib import Path
allowed={'CF245HJ','SA114DU'}
choose=a.selector(allowed)
def row(n,name,sic='',postcode='CF24 5HJ',status='Active'):
 return dict(CompanyNumber=n, CompanyName=name, CompanyStatus=status, **{'RegAddress.PostCode':postcode,'SICCode.SicText_1':sic})
examples=[row('00000001','Example Floor Covering Ltd','43330 - Floor and wall covering'),row('00000002','Example Retail Ltd','47190 - Retail'),row('00000003','Example Manufacturer Ltd','28220 - Manufacturing'),row('00000004','Example Unclassified Ltd'),row('00000005','Example Inactive Ltd','43330','SA11 4DU','Dissolved')]
selected=[choose(x) for x in examples]
assert all(selected)
assert selected[0]['sicCodes']==['43330'] and selected[3]['sicCodes']==[]
assert selected[4]['companyStatus']=='dissolved'
assert choose(row('00000006','Outside Ltd','43330','CF24 9ZZ')) is None
assert choose(row('INVALID','Bad Ltd')) is None
assert 'postcode' not in json.dumps(selected).lower()
assert a.shard_key('Example Floor Covering')==a.shard_key('EXAMPLE FLOOR COVERING LIMITED')
assert a.shard_key('Éxample')==a.shard_key('Example')
with tempfile.TemporaryDirectory() as d:
 root=Path(d);dbfile=root/'identity.sqlite'
 with sqlite3.connect(dbfile) as db:
  db.executescript('CREATE TABLE records(number TEXT PRIMARY KEY,district TEXT,payload TEXT,conflict INT);CREATE TABLE manifest(source_date TEXT,parts INT,scanned INT,matched INT,malformed INT);')
  db.execute('INSERT INTO manifest VALUES(?,?,?,?,?)',('2026-12-01',1,5,5,0))
  db.executemany('INSERT INTO records VALUES(?,?,?,0)',[(r['companyNumber'],r['registeredOfficeDistrict'],json.dumps(r)) for r in selected])
 result=a.pack(dbfile,root/'out','onspd-2026-11-0123456789abcdef')
 m=json.loads((root/'out/manifest.json').read_text());assert m['recordCount']==5 and result['shards']==1
 key=a.shard_key('Example Floor Covering');raw=(root/'out'/f'{key}.json').read_bytes()
 assert hashlib.sha256(raw).hexdigest()==m['shards'][key]['sha256']
 assert json.loads(raw)['records'][0]==['00000001','Example Floor Covering Ltd','CF24','active',['43330']]
 try:a.pack(dbfile,root/'out','onspd-2026-11-0123456789abcdef');raise AssertionError('overwrite')
 except ValueError:pass
 a.MAX_SHARD_BYTES=10
 try:a.pack(dbfile,root/'too-big','onspd-2026-11-0123456789abcdef');raise AssertionError('oversize')
 except ValueError:pass
 assert not (root/'too-big').exists()
print('14 synthetic identity-bank assertions passed')
