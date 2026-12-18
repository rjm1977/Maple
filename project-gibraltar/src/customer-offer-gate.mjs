// Isolated commercial approval layer; never changes source quote records.
// Public projection is an allowlist. No supplier cost, margin, approver,
// internal references, configuration fingerprint, or account data are returned.
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const integer=v=>Number.isSafeInteger(v);
const safeDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return NaN;const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?t:NaN;};
const timestamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(v)&&Number.isFinite(safeDate(v.slice(0,10)))?Date.parse(v):NaN;
const MAX_STOCK_AGE=48*60*60*1000;
const STATUS={STOCK:'confirmed_stock',SHOWROOM:'confirmed_showroom',DUE:'confirmed_incoming'};
const hashText=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
const digest=obj=>hashText(JSON.stringify(obj));
const verifiedDigest=async(text,expected)=>typeof text==='string'&&/^[a-f0-9]{64}$/.test(expected||'')&&await hashText(text)===expected?expected:null;
const reasons={source:'Unit-specific technical evidence required',approval:'Commercial approval required',identity:'Approval does not match this stock configuration',expiration:'Offer approval expired or has invalid validity dates',price:'Approved selling price, delivery cost and VAT treatment required',warranty:'Approved warranty terms and evidence required',availability:'Current allocation and availability confirmation required',delivery:'Confirmed delivery window and terms required'};
export function evaluateOffer(source,approval,now=Date.now()){
  const blocked=[];
  const fail=k=>{if(!blocked.includes(k))blocked.push(k)};
  if(!source||!nonempty(source.model))fail('source');
  if(!/^[a-f0-9]{64}$/.test(source?.technicalDigest||'')||!/^[a-f0-9]{64}$/.test(source?.fingerprint||''))fail('source');
  if(!approval||approval.approval_state!=='approved'||!nonempty(approval.approved_by)||!nonempty(approval.approval_ref))fail('approval');
  if(!approval){
    for(const k of ['price','warranty','availability','delivery'])fail(k);
  } else {
    if(approval.brand!==source?.brand||approval.stock_id!==source?.stockId||approval.model!==source?.model||approval.source_fingerprint!==source?.fingerprint)fail('identity');
    const approvedAt=timestamp(approval.approved_at),expiresAt=timestamp(approval.expires_at);
    if(!Number.isFinite(approvedAt)||!Number.isFinite(expiresAt)||approvedAt>now||expiresAt<=now||expiresAt<=approvedAt)fail('expiration');
    const price=approval.price_ex_vat_pence,delivery=approval.delivery_ex_vat_pence,vat=approval.vat_rate_bps;
    if(!integer(price)||price<=0||price>100_000_000||!integer(delivery)||delivery<0||delivery>100_000_000||!integer(vat)||vat<0||vat>10000||approval.currency!=='GBP')fail('price');
    if(!nonempty(approval.warranty_terms)||!nonempty(approval.warranty_ref)||/\b(?:to (?:be )?confirm(?:ed)?|tbc|unknown|draft|pending)\b/i.test(approval.warranty_terms.trim()))fail('warranty');
    const checked=timestamp(approval.availability_checked_at),valid=timestamp(approval.availability_expires_at);
    if(!STATUS[source?.status]||approval.availability_state!==STATUS[source.status]||!nonempty(approval.availability_ref)||!Number.isFinite(checked)||!Number.isFinite(valid)||checked>now||valid<=now||valid<=checked||now-checked>MAX_STOCK_AGE)fail('availability');
    const earliest=safeDate(approval.delivery_from),latest=safeDate(approval.delivery_to),today=safeDate(new Date(now).toISOString().slice(0,10));
    if(!Number.isFinite(earliest)||!Number.isFinite(latest)||earliest<today||latest<earliest||!nonempty(approval.delivery_terms))fail('delivery');
  }
  const approved=blocked.length===0;
  const result={commercialTermsApproved:approved,customerIssueAllowed:false,purchaseAllowed:false,applicationReviewRequired:true,checks:blocked.map(k=>({key:k,label:reasons[k]}))};
  // The entire approved public offer is intentionally withheld until a separate
  // customer application/issue workflow is implemented and authorised.
  if(approved){
    const price=approval.price_ex_vat_pence,delivery=approval.delivery_ex_vat_pence,vat=approval.vat_rate_bps;
    const net=price+delivery;
    result.approvedTerms={currency:'GBP',machineExVatPence:price,deliveryExVatPence:delivery,vatRateBps:vat,totalExVatPence:net,totalIncVatPence:net+Math.round(net*vat/10000),validUntil:approval.expires_at,availability:approval.availability_state,availabilityCheckedAt:approval.availability_checked_at,deliveryFrom:approval.delivery_from,deliveryTo:approval.delivery_to,deliveryTerms:approval.delivery_terms,warranty:approval.warranty_terms};
  }
  return result;
}
export async function loadOfferSource(db,brand,id){
  if(brand==='hangcha'){
    const r=await db.prepare("SELECT s.id,s.model,s.status,s.category,s.mast,s.forks,s.eta_month,s.capacity,s.reference,s.transmission,s.notes,q.payload_digest technical_digest,q.payload technical_payload FROM stock s LEFT JOIN quote_records q ON q.source_row=s.id WHERE s.id=?1").bind(id).first();
    if(!r)return null;
    const data=[brand,r.id,r.model,r.status,r.category,r.mast,r.forks,r.eta_month,r.capacity,r.reference,r.transmission,r.notes,r.technical_digest||null];
    return {brand,stockId:r.id,model:r.model,status:r.status,technicalDigest:await verifiedDigest(r.technical_payload,r.technical_digest),fingerprint:await digest(data)};
  }
  if(brand==='logisnext'){
    const r=await db.prepare("SELECT s.id,s.model,s.status,s.type,s.payload_digest technical_digest,s.payload technical_payload,p.payload_digest package_digest,p.payload package_payload,p.source_payload_digest package_source_digest FROM logisnext_quote_v27 s LEFT JOIN swft_commercial_quote_packages_v2 p ON p.id=s.id WHERE s.id=?1").bind(id).first();
    if(!r)return null;
    return {brand,stockId:r.id,model:r.model,status:String(r.status).toUpperCase(),technicalDigest:(r.package_source_digest===r.technical_digest&&await verifiedDigest(r.technical_payload,r.technical_digest)&&await verifiedDigest(r.package_payload,r.package_digest))?r.technical_digest:null,fingerprint:await digest([brand,r.id,r.model,r.status,r.type,r.technical_digest||null,r.package_digest||null])};
  }
  return null;
}
export async function customerOfferStatus(db,brand,id){
  if(!['hangcha','logisnext'].includes(brand)||typeof id!=='string'||id.length>100||!id)return null;
  const source=await loadOfferSource(db,brand,id);
  if(!source)return null;
  const approval=await db.prepare("SELECT * FROM gibraltar_customer_offer_approvals_v1 WHERE brand=?1 AND stock_id=?2").bind(brand,id).first();
  const gate=evaluateOffer(source,approval);
  // This existing workspace is still a prototype. It is not an offer delivery
  // endpoint; only negative/positive gate status is exposed, not price/terms.
  const {approvedTerms,...status}=gate;
  return status;
}
