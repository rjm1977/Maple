from atlas_fusion import build_fusion,website_candidate
from atlas_reconcile_test import company,site
assert website_candidate(["http://example.com"])==("example.com","")
assert website_candidate(["http://example.com","https://www.example.com/contact"])==("example.com","https://www.example.com/contact")
assert website_candidate(["https://example.com","https://example.org"])==("","")
c={"format":"fsi-atlas-v1","sourceDate":"2026-12-04","count":1,"records":[company(1,"Different Ltd")]}
f=site(1,"Fictional Works");f["properties"].update({"phones":["01632960444"],"websites":["http://example.com"],"addresses":[{"country":"GB","postcode":"SA11 1AA","freeform":"Fictional Works"}]})
r=build_fusion(c,[f])["records"][0];assert r["suggestedCompanyNumber"] is None and r["phone"]=="01632960444" and r["domain"]=="example.com" and not r["premisesVerified"]
print("ATLAS FUSION SITE-FIRST FIXTURES PASSED")
