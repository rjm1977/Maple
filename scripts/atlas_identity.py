"""ATOM identity bank. Reuse Maple bulk reader and exact ONS territory, never industrial filtering.
No customer data, street addresses, commercial scores, live uploads or automatic schedules."""
import argparse, hashlib, json, os, re, sqlite3, tempfile, unicodedata
from pathlib import Path

FORMAT = 'atom-regional-identity-v1'
MAX_RECORDS = 600_000
MAX_SHARD_BYTES = 2 * 1024 * 1024
MAX_TOTAL_BYTES = 96 * 1024 * 1024
DISTRICT = re.compile(r'(?:SA|CF|NP|BS|HR|LD)\d{1,2}[A-Z]?')
NUMBER = re.compile(r'[A-Z0-9]{8}')

def canonical(s):
    return ''.join((s or '').upper().split())

def name_key(s):
    return re.sub(r'[^A-Z0-9]', '', unicodedata.normalize('NFKD', s).upper())

def shard_key(name):
    prefix = name_key(name)[:3]
    return hashlib.sha256((prefix if len(prefix) == 3 else 'short').encode('ascii')).hexdigest()[:2]

def selector(allowed):
    def choose(row):
        number = (row.get('CompanyNumber') or '').strip().upper()
        name = (row.get('CompanyName') or '').strip()
        status = (row.get('CompanyStatus') or '').strip().lower()[:80] or None
        postcode = canonical(row.get('RegAddress.PostCode'))
        if postcode not in allowed or not NUMBER.fullmatch(number) or not 1 <= len(name) <= 180 or not DISTRICT.fullmatch(postcode[:-3]):
            return None
        codes = set()
        for i in range(1, 5):
            match = re.match(r'^\s*(\d{5})(?:\s|$)', row.get(f'SICCode.SicText_{i}') or '')
            if match:
                codes.add(match[1])
        return {'companyNumber': number, 'name': name, 'registeredOfficeDistrict': postcode[:-3], 'companyStatus': status, 'sicCodes': sorted(codes)}
    return choose

def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode('utf-8')

def pack(database, output, territory_version):
    output = Path(output)
    if output.exists():
        raise ValueError('Output must not exist')
    if not re.fullmatch(r'onspd-\d{4}-\d{2}-[a-f0-9]{16}', territory_version):
        raise ValueError('Invalid territory version')
    groups = {}
    with sqlite3.connect(Path(database).resolve().as_uri() + '?mode=ro', uri=True) as db:
        date, parts, scanned, matched, malformed = db.execute('SELECT source_date,parts,scanned,matched,malformed FROM manifest').fetchone()
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', date):
            raise ValueError('Invalid date')
        count = db.execute('SELECT count(*) FROM records').fetchone()[0]
        if not 1 <= count <= MAX_RECORDS:
            raise ValueError('Identity record cap exceeded')
        for number, district, payload, conflict in db.execute('SELECT number,district,payload,conflict FROM records ORDER BY number'):
            r = json.loads(payload)
            if conflict or number != r['companyNumber'] or district != r['registeredOfficeDistrict'] or not NUMBER.fullmatch(number) or not DISTRICT.fullmatch(district):
                raise ValueError('Invalid or conflicting identity')
            groups.setdefault(shard_key(r['name']), []).append([number,r['name'],district,r['companyStatus'],r['sicCodes']])
    meta = {}
    data = {}
    total = 0
    for key, rows in sorted(groups.items()):
        raw = encode({'format': FORMAT + '-shard', 'key': key, 'records': rows})
        total += len(raw)
        if len(raw) > MAX_SHARD_BYTES or total > MAX_TOTAL_BYTES:
            raise ValueError('Identity asset budget exceeded')
        data[key] = raw
        meta[key] = {'count':len(rows),'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()}
    if sum(v['count'] for v in meta.values()) != count:
        raise ValueError('Count mismatch')
    manifest = {'format':FORMAT,'sourceDate':date,'territoryVersion':territory_version,'recordCount':count,'scanned':scanned,'malformedRows':malformed,'shards':meta,'scope':'All sectors and statuses present in source within existing ONS territory; registered-office district only; dated evidence','attribution':'Contains public sector information licensed under the Open Government Licence v3.0.'}
    snapshot = hashlib.sha256(encode(manifest)).hexdigest()
    manifest['snapshot'] = snapshot
    output.mkdir(parents=True)
    try:
        for key, raw in data.items():
            (output / (key + '.json')).write_bytes(raw)
            if hashlib.sha256((output / (key + '.json')).read_bytes()).hexdigest() != meta[key]['sha256']:
                raise ValueError('Readback mismatch')
        (output / 'manifest.json').write_bytes(encode(manifest))
    except Exception:
        import shutil
        shutil.rmtree(output)
        raise
    return {'snapshot':snapshot,'records':count,'shards':len(data),'bytes':total,'largestShard':max(map(len,data.values()))}

def live(ons_csv, ons_month, ons_sha256, output):
    # Existing approved disposable-runner gate and official source transport.
    import atlas_bulk
    from atlas_cloud_recover import territory, AUTHORITY_CODES
    from atlas_cloud_runtime import recovery_path
    if os.environ.get('ATLAS_FREE_PLAN_CONFIRMED') != 'yes' or os.environ.get('ATOM_IDENTITY_BUILD_APPROVED') != 'yes':
        raise SystemExit('Free-plan and identity-build approval required')
    ons_csv, output = recovery_path(ons_csv), recovery_path(output)
    if output.exists() or not re.fullmatch(r'\d{4}-\d{2}', ons_month):
        raise ValueError('Invalid output or source month')
    with ons_csv.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    if digest != ons_sha256.lower():
        raise ValueError('ONSPD hash mismatch')
    with ons_csv.open(encoding='utf-8-sig', newline='') as stream:
        allowed = territory(stream)
    if len(allowed) < 1000:
        raise ValueError('Territory implausibly small')
    version = 'onspd-' + ons_month + '-' + hashlib.sha256((digest + ','.join(sorted(AUTHORITY_CODES))).encode()).hexdigest()[:16]
    opener = atlas_bulk.build_opener(atlas_bulk.SameOrigin())
    manifests = []
    for page in (atlas_bulk.CATALOGUE+'en_output.html', atlas_bulk.CATALOGUE):
        try:
            manifests.append(atlas_bulk.catalogue_parts(atlas_bulk.fetch(opener,page)))
        except (ValueError, OSError):
            pass
    if not manifests:
        raise ValueError('No complete official snapshot')
    date, urls = max(manifests, key=lambda m:m[0])
    with tempfile.TemporaryDirectory(dir=output.parent) as folder:
        paths=[]
        for i,url in enumerate(urls):
            path=Path(folder)/f'part{i+1}.zip'
            size,sha=atlas_bulk.fetch(opener,url,path)
            print('Official part',i+1,size,sha,flush=True)
            paths.append(path)
        old_select=atlas_bulk.select
        try:
            atlas_bulk.select=selector(allowed)
            database=Path(folder)/'identity.sqlite'
            result=atlas_bulk.build(paths,database,date)
        finally:
            atlas_bulk.select=old_select
        if result['scanned']<1_000_000 or result['parts']!=len(urls) or result['uniqueCandidates']<17_434:
            raise ValueError('Unexpected snapshot coverage')
        print(json.dumps(pack(database,output,version)),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--ons-csv',required=True);p.add_argument('--ons-month',required=True);p.add_argument('--ons-sha256',required=True);p.add_argument('--output',required=True)
    a=p.parse_args();live(a.ons_csv,a.ons_month,a.ons_sha256,a.output)
