from atlas_reconcile import reconcile,name_key
def company(i,name,postcode="SA11",sic="25110"):
    return {"companyNumber":f"{i:08d}","name":name,"registeredOfficeDistrict":postcode,"sicCodes":[sic],"premisesVerified":False}
def site(i,name,postcode="SA11 1AA",category="metal_fabrication",addresses=None):
    return {"type":"Feature","geometry":{"type":"Point","coordinates":[-3.8,51.65]},"properties":{"id":f"fixture-site-{i}","names":{"primary":name},"taxonomy":{"primary":category},"confidence":.9,"operating_status":"open","addresses":addresses if addresses is not None else [{"country":"GB","postcode":postcode}]}}
companies=[company(1,"Fictional A Ltd"),company(2,"Fictional B Limited"),company(3,"Fictional B PLC"),company(4,"Fictional C Ltd","SA1"),company(5,"Fictional D Ltd","SA11","49410"),company(6,"Fictional E Ltd"),company(7,"Fictional F Ltd")]
places=[site(1,"Fictional A"),site(2,"Fictional B"),site(3,"Fictional C"),site(4,"Fictional D"),site(5,"Fictional E",postcode=""),site(6,"Fictional F",addresses=[{"country":"GB","postcode":"SA11 1AA"},{"country":"GB","postcode":"SA1 1AA"}]),site(7,"Unrelated"),site(8,"Fictional A")]
r=reconcile({"format":"fsi-atlas-v1","count":len(companies),"records":companies},places)
assert r["categories"]=={"name_district_sector_agree":2,"ambiguous_legal_name":1,"district_disagrees":1,"sector_disagrees":1,"name_only_missing_or_conflicting_district":2,"no_exact_name":1},r["categories"]
assert r["companiesWithMultipleSuggestedSites"]==1
assert all(x["requiresHumanReview"] and not x["premisesVerified"] and not x["legalIdentityVerified"] for x in r["rows"])
assert all(x["suggestedCompanyNumber"] is None for x in r["rows"] if x["researchStatus"]!="name_district_sector_agree")
assert name_key("AB Engineering Ltd")!=name_key("A B Engineering Ltd")
assert name_key("A & B Limited")!=name_key("A and B Limited")
# 100k legal identities, 10k mapped sites, linear index rather than pairwise scan.
companies=[company(i,f"Fictional Business {i} Ltd") for i in range(100000)]
places=[site(i,f"Fictional Business {i}") for i in range(10000)]
import time
t=time.monotonic();r=reconcile({"format":"fsi-atlas-v1","count":len(companies),"records":companies},places)
assert r["categories"]=={"name_district_sector_agree":10000}
print("MAPLE ATLAS RECONCILIATION STRESS",r["companies"],r["sites"],"seconds",round(time.monotonic()-t,3))
