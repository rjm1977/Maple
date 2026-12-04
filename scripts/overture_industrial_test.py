from overture_industrial import normalize,scan,BOXES
from copy import deepcopy
import time
box=next(iter(BOXES.values()))
def feature(i,category="metal_fabrication",**props):
    return {"type":"Feature","geometry":{"type":"Point","coordinates":[-3.8,51.65]},"properties":{"id":f"fictional-{i}","names":{"primary":f"Fictional Industrial {i} Ltd"},"taxonomy":{"primary":category},"confidence":.9,"operating_status":"open","emails":["not-retained@example.invalid"],**props}}
rows=[feature(i) for i in range(50000)]
rows.extend([rows[0],feature(1,category="warehouse"),feature(50001,category="restaurant"),feature(50002,confidence=.4),feature(50003,operating_status="permanently_closed"),feature(50004,names={"primary":"Warehouse"}),None,{"geometry":{"type":"Point","coordinates":[-2,51.65]},"properties":rows[0]["properties"]}])
t=time.monotonic();r=scan(rows,box)
assert r["retained"]==49999 and r["conflicts"]==1,r.keys()
assert all(not x["premisesVerified"] and x["buyingIntent"]=="Unknown" and "emails" not in x for x in r["records"])
assert normalize(feature(123456,category="warehouse",operating_status=None),box)["operatingStatus"]=="unknown"
assert normalize(feature(123457,category="warehouse",operating_status="temporarily_closed"),box) is None
print("MAPLE OVERTURE FIXTURE PASSED",r["scanned"],r["retained"],"seconds",round(time.monotonic()-t,3))
