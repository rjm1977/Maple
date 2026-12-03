import csv, tempfile, time, zipfile
from pathlib import Path
from companies_house_filter import read_file
start=time.monotonic()
with tempfile.TemporaryDirectory() as d:
    f=Path(d)/"sample.csv"
    fields=["CompanyName","CompanyNumber","CompanyStatus","RegAddress.PostCode","RegAddress.AddressLine1","SICCode.SicText_1"]
    with f.open("w",newline="",encoding="utf-8") as out:
        w=csv.DictWriter(out,fields);w.writeheader()
        for i in range(100000):
            w.writerow(dict(zip(fields,[f"Fictional Company {i} Ltd",f"{i:08d}","Active" if i%5!=0 else "Dissolved","SA11 1AA" if i%2==0 else "SW1A 1AA","Private address omitted","25110 - Manufacture of metal structures" if i%3!=0 else "62012 - Software development"])))
    z=Path(d)/"sample.zip"
    with zipfile.ZipFile(z,"w",zipfile.ZIP_DEFLATED) as out:out.write(f,"sample.csv")
    r=read_file(z,10000)
    assert r["scanned"]==100000 and r["matchingRows"]==26667 and r["returned"]==10000 and r["possiblyTruncated"],r.keys()
    assert all(not x["premisesVerified"] and x["buyingIntent"]=="Unknown" and "address" not in x and "registeredOfficeDistrict" in x for x in r["records"])
    print("MAPLE CH BULK PROTOTYPE", {k:v for k,v in r.items() if k!="records"}, "fictional records; seconds",round(time.monotonic()-start,2))
