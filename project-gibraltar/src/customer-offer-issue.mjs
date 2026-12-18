// Customer purchase-application / issue layer.
// Deliberately a separate module from customer-offer-gate.mjs: it imports the
// gate's pure evaluation logic but never modifies it, so this file can change
// independently of whoever owns the approval/gate side.
//
// Flow: a customer can only issue a purchase application once evaluateOffer()
// says the current approval is live, matches the current stock fingerprint,
// and hasn't expired. The application snapshots the approved terms at the
// moment of issue, so a later change or expiry of the approval never rewrites
// what the customer was actually told. Nothing here takes payment; this is a
// "reserve & invoice" capture for the team to action manually.

import { evaluateOffer, loadOfferSource } from "./customer-offer-gate.mjs";

const nonempty = (v) => typeof v === "string" && v.trim().length > 0;
const validEmail = (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const STATUSES = ["submitted", "contacted", "confirmed", "cancelled"];

export async function issuePurchaseApplication(db, brand, id, customer, now = Date.now()) {
  if (!["hangcha", "logisnext"].includes(brand)) return { error: "Unknown brand" };
  if (typeof id !== "string" || !id || id.length > 100) return { error: "Unknown stock machine" };

  const source = await loadOfferSource(db, brand, id);
  if (!source) return { error: "Unknown stock machine" };

  const approval = await db
    .prepare("SELECT * FROM gibraltar_customer_offer_approvals_v1 WHERE brand=?1 AND stock_id=?2")
    .bind(brand, id)
    .first();

  const gate = evaluateOffer(source, approval, now);
  if (!gate.commercialTermsApproved || !gate.approvedTerms) {
    return { error: "This machine is not currently available to buy", checks: gate.checks };
  }

  if (!nonempty(customer?.name)) return { error: "Name is required" };
  if (!validEmail(customer?.email)) return { error: "A valid email is required" };

  const existing = await db
    .prepare(
      "SELECT id FROM gibraltar_customer_purchase_applications_v1 WHERE brand=?1 AND stock_id=?2 AND status!='cancelled'"
    )
    .bind(brand, id)
    .first();
  if (existing) return { error: "This machine already has an active purchase application" };

  const applicationId = crypto.randomUUID();
  const createdAt = new Date(now).toISOString();
  const terms = gate.approvedTerms;

  await db
    .prepare(
      `INSERT INTO gibraltar_customer_purchase_applications_v1
       (id, created_at, brand, stock_id, model, source_fingerprint, approval_ref, approved_terms,
        customer_name, customer_email, customer_phone, customer_company, notes, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'submitted')`
    )
    .bind(
      applicationId,
      createdAt,
      brand,
      id,
      source.model,
      source.fingerprint,
      approval.approval_ref,
      JSON.stringify(terms),
      customer.name.trim(),
      customer.email.trim(),
      nonempty(customer?.phone) ? customer.phone.trim() : null,
      nonempty(customer?.company) ? customer.company.trim() : null,
      nonempty(customer?.notes) ? customer.notes.trim() : null
    )
    .run();

  return { ok: true, reference: applicationId, createdAt, terms };
}

export async function listPurchaseApplications(db) {
  const { results } = await db
    .prepare(
      `SELECT id, created_at, brand, stock_id, model, customer_name, customer_email,
              customer_phone, customer_company, notes, status, approved_terms
       FROM gibraltar_customer_purchase_applications_v1
       ORDER BY created_at DESC`
    )
    .all();
  return results.map((r) => ({ ...r, approved_terms: JSON.parse(r.approved_terms) }));
}

export async function updatePurchaseApplicationStatus(db, id, status) {
  if (typeof id !== "string" || !id) return { error: "Missing id" };
  if (!STATUSES.includes(status)) return { error: "Invalid status" };
  const r = await db
    .prepare("UPDATE gibraltar_customer_purchase_applications_v1 SET status=?1 WHERE id=?2")
    .bind(status, id)
    .run();
  if (!r.meta.changes) return { error: "Unknown application id" };
  return { ok: true };
}

export async function activeApplicationStockIds(db) {
  const { results } = await db
    .prepare("SELECT brand, stock_id FROM gibraltar_customer_purchase_applications_v1 WHERE status!='cancelled'")
    .all();
  return results;
}
