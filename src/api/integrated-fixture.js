// One fictional account in the isolated Vercel Preview. No sample insertion into the live CRM.
export function integratedFixture(empty, now=new Date()){
 const companyId="fsi-example-cwm",siteId="fsi-example-neath",opportunityId="fsi-example-sale";
 const createdAt=now.toISOString(),dueDate=createdAt.slice(0,10);
 const linked={companyId,siteId,createdAt};
 const label="[TEST ONLY] Cwm Valley Logistics";
 return {...structuredClone(empty),
  companies:[{id:companyId,name:label,companyName:label,recordType:"prospect",type:"prospect",status:"prospect",industry:"Distribution",town:"Neath",source:"Fictional Preview",createdAt}],
  sites:[{companyId,createdAt,id:siteId,name:"Neath depot",town:"Neath",lat:51.66,lng:-3.80},{companyId,createdAt,id:"fsi-example-swansea",name:"Swansea depot",town:"Swansea",lat:51.62,lng:-3.93}],
  contacts:[{...linked,id:"fsi-example-contact",name:"Morgan Example",jobTitle:"Depot supervisor",isPrimary:true}],
  opportunities:[{...linked,id:opportunityId,title:"Replacement electric forklift",kind:"New truck sale",stage:"Prospecting",status:"open",quantity:1,estimateKnown:false}],
  tasks:[{...linked,id:"fsi-example-call",opportunityId,title:"Call Morgan about the replacement forklift",type:"call",dueDate,status:"open"}]};
}
