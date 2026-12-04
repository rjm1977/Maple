"""Export a previously built Atlas SQLite catalogue into a bounded browser research file."""
import argparse,json,sqlite3,os,tempfile
from pathlib import Path
def export_atlas(database,output):
    with sqlite3.connect(Path(database).resolve().as_uri()+"?mode=ro",uri=True) as db:
        date,malformed=db.execute("SELECT source_date,malformed FROM manifest").fetchone()
        count=db.execute("SELECT count(*) FROM records").fetchone()[0]
        if count>100000:raise ValueError("Browser catalogue limit exceeded")
        records=[json.loads(row[0]) for row in db.execute("SELECT payload FROM records ORDER BY number")]
    data={"format":"fsi-atlas-v1","sourceDate":date,"malformedRows":malformed,"count":count,"records":records}
    text=json.dumps(data,ensure_ascii=False,separators=(",",":"))
    if len(text.encode("utf-8"))>35_000_000:raise ValueError("Browser catalogue size limit")
    path=Path(output);fd,tmp=tempfile.mkstemp(dir=path.parent,prefix="atlas-export-")
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:f.write(text)
        os.replace(tmp,path)
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
    print("MAPLE ATLAS EXPORT",count,"records",len(text.encode("utf-8")),"bytes")
    return data
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("database");p.add_argument("output");a=p.parse_args();export_atlas(a.database,a.output)
