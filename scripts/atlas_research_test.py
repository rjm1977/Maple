from atlas_research import build_research
from atlas_reconcile_test import company,site
c={"format":"fsi-atlas-v1","sourceDate":"2026-12-03","count":3,"records":[company(1,"Fictional A Ltd"),company(2,"Fictional B Ltd"),company(3,"Fictional C Ltd")]}
a=site(1,"Fictional A");a["properties"].update({"phones":["+441632960444"],"websites":["https://example.com"],"addresses":[{"country":"GB","postcode":"SA11 1AA","freeform":"Fictional works"}]})
b=site(2,"Fictional B");b["properties"].update({"phones":["07123456789"],"websites":["javascript:alert(1)"]})
d=site(3,"Fictional C");d["properties"]["phones"]=["01632960444"]
e=site(4,"Fictional C");e["properties"]["phones"]=["01632960445"]
r=build_research(c,[a,b,d,e]);assert len(r["records"])==1
x=r["records"][0];assert x["phone"]=="01632960444" and x["website"]=="https://example.com" and x["site"]=="Fictional works, SA11 1AA"
assert x["status"]=="listed" and x["premisesVerified"] is False
print("MAPLE ATLAS RESEARCH EXTRACTION PASSED")
