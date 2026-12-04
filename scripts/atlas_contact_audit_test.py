from atlas_contact_audit import website_diagnostic, sample_sites, audit
from atlas_reconcile_test import company,site
assert website_diagnostic({})=="missing"
assert website_diagnostic({"websites":["http://example.com"]})=="http_only"
assert website_diagnostic({"websites":["https://example.com/a","https://www.example.com/b"]})=="multiple_https_same_domain"
assert website_diagnostic({"websites":["https://example.com","https://example.org"]})=="multiple_domains"
assert website_diagnostic({"websites":["https://example.com"]})=="accepted"
c={"format":"fsi-atlas-v1","sourceDate":"2026-12-03","count":1,"records":[company(1,"Fictional A Ltd")]}
f=site(1,"Fictional A");f["properties"].update({"phones":["01632960444"],"websites":["http://example.com"]})
osm=[{"names":{"fictional a"},"longitude":-3.8,"latitude":51.65,"phones":{"01632960444"},"domains":{"example.com"}}]
r=audit(c,[f],osm);assert r["sampleSize"]==1 and r["coverage"]["phone_agreement"]==1 and r["coverage"]["combined_domain_candidate"]==1
assert r["coverage"]["current_website"]==0 and r["firstPartyVerified"]==0
print("ATLAS CONTACT AUDIT FIXTURES PASSED")
