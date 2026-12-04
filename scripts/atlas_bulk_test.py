import csv, json, sqlite3, tempfile, zipfile
from pathlib import Path
from atlas_bulk import build,catalogue_parts,FIELDS
def fixture(path,start,end,extra=()):
    import io
    buf=io.StringIO(newline="");writer=csv.writer(buf);writer.writerow(FIELDS+["RegAddress.AddressLine1"])
    for i in range(start,end):
        writer.writerow([f'Fictional "quoted", Company {i} Ltd',f"{i:08d}","Active","SA11 1AA" if i%2==0 else "SW1A 1AA","25110 - Manufacture of metal structures","","","","Never published\nSecond line"])
    writer.writerows(extra)
    with zipfile.ZipFile(path,"w",zipfile.ZIP_DEFLATED) as z:z.writestr("records.csv",buf.getvalue().encode("utf-8-sig"))
with tempfile.TemporaryDirectory() as d:
    root=Path(d);a=root/"a.zip";b=root/"b.zip";out=root/"atlas.sqlite"
    fixture(a,0,500000);fixture(b,500000,1000000,extra=[['Different name Ltd','00000002','Active','SA11 1AA','25110 - Manufacture','','','','omit'],["malformed","row"]])
    r=build([a,b],out,"fixture")
    assert r["scanned"]==1000002 and r["uniqueCandidates"]==499999 and r["quarantined"]==1 and r["malformedRows"]==1,r
    with sqlite3.connect(out) as db:
        p=json.loads(db.execute("SELECT payload FROM records WHERE number='00000004'").fetchone()[0])
        assert p["registeredOfficeDistrict"]=="SA11" and not p["premisesVerified"] and p["buyingIntent"]=="Unknown" and "Never published" not in json.dumps(p)
    original=out.stat().st_size
    bad=root/"broken.zip";bad.write_bytes(b"broken")
    try:build([a,bad],out,"invalid")
    except zipfile.BadZipFile:pass
    else:raise AssertionError("Corrupt snapshot accepted")
    excessive=root/"excessive.zip";fixture(excessive,0,10,extra=[["malformed","row"]])
    try:build([excessive],out,"invalid")
    except ValueError as e:assert "fraction" in str(e)
    else:raise AssertionError("Excessive malformed rows accepted")
    assert out.stat().st_size==original
    with sqlite3.connect(out) as db:assert db.execute("SELECT source_date FROM manifest").fetchone()[0]=="fixture"
    html='<a href="BasicCompanyData-2026-12-03-part1_2.zip">1</a><a href="BasicCompanyData-2026-12-03-part2_2.zip">2</a><a href="BasicCompanyData-2026-12-04-part1_2.zip">incomplete</a><a href="https://evil.example/BasicCompanyData-2026-12-05-part1_1.zip">bad</a>'
    assert catalogue_parts(html)[0]=="2026-12-03"
    print("MAPLE ATLAS MILLION-ROW GATE PASSED: multi-part, quoted CSV, conflict quarantine, indexed lookup, failed refresh preserves old snapshot")
