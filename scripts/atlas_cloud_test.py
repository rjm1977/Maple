"""Exercise actual packing/staging code against SQLite, without touching live resources."""
import copy,io,json,sqlite3,subprocess,tempfile,unittest
from pathlib import Path
from atlas_cloud_recover import territory,selector
from atlas_cloud_stage import stage,validate
ROOT=Path(__file__).resolve().parents[1]
VERSION="onspd-2026-11-0123456789abcdef"
class Local:
    def __init__(self):
        self.db=sqlite3.connect(":memory:");self.db.row_factory=sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript((ROOT/"cloud/fusion/migrations/0004_atlas_catalogue.sql").read_text());self.writes=0
    def batch(self,statements):
        before=self.db.total_changes
        with self.db:
            out=[[dict(x) for x in self.db.execute(q,args).fetchall()] for q,args in statements]
        self.writes+=self.db.total_changes-before
        return out
    def query(self,q,args=()):return self.batch([(q,args)])[0]
def record(i,d="SA11",sic="52101"):
    return dict(companyNumber=f"{i:08d}",name=f"Fixture {i} Ltd",registeredOfficeDistrict=d,sicCodes=[sic],premisesVerified=False,buyingIntent="Unknown")
def pack(records,date="2026-12-01"):
    with tempfile.TemporaryDirectory() as tmp:
        src=Path(tmp)/"input.json";out=Path(tmp)/"pages.json"
        src.write_text(json.dumps(dict(format="fsi-atlas-v1",sourceDate=date,count=len(records),records=records)))
        subprocess.run(["node",str(ROOT/"scripts/atlas_cloud_pack.mjs"),str(src),VERSION,str(out)],check=True,capture_output=True)
        return json.loads(out.read_text())
class Tests(unittest.TestCase):
    def test_territory(self):
        allowed=territory(io.StringIO("pcds,oslaua,doterm\nSA11 1AA,W06000012,\nSA11 1AB,W06000003,\nSA11 1AC,W06000012,202411\nBS1 1AA,E06000023,\nBS1 1AB,E06000020,\nSA11 1AD,W06000012,\nSA11 1AD,W06000003,\n"))
        self.assertEqual(allowed,{"SA111AA","BS11AA"})
        row={"CompanyName":"Fixture Limited","CompanyNumber":"12345678","CompanyStatus":"Active","RegAddress.PostCode":"SA11 1AA","SICCode.SicText_1":"52101 - Warehousing"}
        self.assertEqual(selector(allowed)(row)["registeredOfficeDistrict"],"SA11")
        self.assertIsNone(selector(allowed)(dict(row,**{"RegAddress.PostCode":"SA11 1AB"})))
    def test_ons_november_2026_schema(self):
        header="pcd7,pcd8,pcds,doterm,lad26cd\n"
        data=header+"SA111AA,SA11 1AA,SA11 1AA,,W06000012\nSA111AB,SA11 1AB,SA11 1AB,,W06000003\nSA111AC,SA11 1AC,SA11 1AC,202611,W06000012\n"
        self.assertEqual(territory(io.StringIO(data)),{"SA111AA"})
        with self.assertRaises(ValueError):
            territory(io.StringIO("pcds,doterm,lad26cd,oslaua\nSA11 1AA,,W06000012,W06000003\n"))
    def test_scale_and_idempotency(self):
        districts=["SA"+str(i) for i in range(1,20)]+["CF"+str(i) for i in range(10,49)]+["NP"+str(i) for i in range(4,27)]+["BS"+str(i) for i in range(1,37)]
        records=[record(i+1,districts[i%len(districts)]) for i in range(19577)]
        m=pack(records);validate(m);db=Local()
        a=stage(db,m,True);self.assertEqual(a["records"],19577)
        self.assertLess(a["meteredWrites"],1200)
        before=db.writes;b=stage(db,m,True)
        self.assertEqual(b["insertedPages"],0);self.assertEqual(db.writes,before)
        q=db.query("EXPLAIN QUERY PLAN SELECT payload FROM atlas_catalogue_page WHERE snapshot=? AND district=? AND page=0",(m["snapshot"],"SA11"))
        self.assertTrue(any("PRIMARY KEY" in x["detail"] for x in q))
        print("ATLAS SCALE",json.dumps({"fixtureRecords":a["records"],"pages":a["pages"],"sqliteLogicalWrites":a["meteredWrites"],"repeatLogicalWrites":db.writes-before,"queryPlan":q}),flush=True)
    def test_rank(self):
        m=pack([record(1,sic="46900"),record(2,sic="52101"),record(3,sic="25110")])
        self.assertEqual([r["companyNumber"] for r in json.loads(m["pages"][0]["payload"])],["00000002","00000003","00000001"])
    def test_failure_atomicity(self):
        db=Local();a=pack([record(1)]);stage(db,a,True)
        b=pack([record(2)],"2026-12-02")
        db.query("INSERT INTO atlas_catalogue_manifest(snapshot,source_date,territory_version,record_count,page_count,created_at) VALUES(?,?,?,?,?,?)",(b["snapshot"],b["sourceDate"],b["territoryVersion"],1,1,"test"))
        with self.assertRaises(sqlite3.IntegrityError):db.query("UPDATE atlas_catalogue_manifest SET status='ready' WHERE snapshot=?",(b["snapshot"],))
        with self.assertRaises(sqlite3.IntegrityError):db.query("UPDATE atlas_catalogue_current SET snapshot=? WHERE id=1",(b["snapshot"],))
        self.assertEqual(db.query("SELECT snapshot FROM atlas_catalogue_current")[0]["snapshot"],a["snapshot"])
        stage(db,b,True)
        with self.assertRaises(ValueError):stage(db,a,True)
        with self.assertRaises(sqlite3.IntegrityError):db.query("UPDATE atlas_catalogue_page SET payload=payload WHERE snapshot=?",(b["snapshot"],))
        corrupt=copy.deepcopy(b);corrupt["pages"][0]["payload"]="[]"
        with self.assertRaises(ValueError):validate(corrupt)
    def test_duplicate_rejected(self):
        with self.assertRaises(subprocess.CalledProcessError):pack([record(1),record(1,"SA12")])
if __name__=="__main__":unittest.main(verbosity=2)
