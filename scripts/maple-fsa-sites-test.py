from importlib.machinery import SourceFileLoader
from pathlib import Path
m=SourceFileLoader("fsa",str(Path(__file__).with_name("maple-fsa-sites.py"))).load_module()
def row(id,name,kind,address,pc="SA11 4SR",authority="Neath Port Talbot",rating="5"):
    return f"<EstablishmentDetail><FHRSID>{id}</FHRSID><BusinessName>{name}</BusinessName><BusinessType>{kind}</BusinessType><AddressLine1>{address}</AddressLine1><PostCode>{pc}</PostCode><LocalAuthorityName>{authority}</LocalAuthorityName><RatingValue>{rating}</RatingValue></EstablishmentDetail>"
xml="<root>"+row(1,"Factory","Manufacturers/packers","Unit 1 Industrial Estate")+row(2,"Shop","Retailers - other","Industrial Estate")+row(3,"Home","Manufacturers/packers","Flat 2 Industrial Estate")+row(4,"Wrong region","Manufacturers/packers","Industrial Estate","CH1 1AA")+row(5,"No inspection","Manufacturers/packers","Industrial Estate",rating="AwaitingInspection")+row(6,"Cottage","Manufacturers/packers","12 Street")+row(7,"Wrong authority","Manufacturers/packers","Industrial Estate",authority="Cardiff")+"</root>"
r=m.extract(xml.encode(),"neath port talbot",{"SA11"})
assert len(r)==1 and r[0]["id"]=="fsa:1" and "phone" not in r[0]
print("FSA_GATE_TEST passed: industrial-only, correct territory, excludes residential, no fabricated contacts")
