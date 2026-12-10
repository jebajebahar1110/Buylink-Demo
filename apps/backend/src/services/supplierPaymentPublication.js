'use strict';

// SQL fragments use fixed aliases and no request-controlled text. Missing, inconsistent,
// or truncated allocation evidence produces NULL, which cannot match a publication.
const allocationJoins = ' FROM supplier_payment_allocations a' +
  ' JOIN supplier_invoices i ON i.id=a.supplier_invoice_id' +
  ' JOIN purchase_orders o ON o.id=i.purchase_order_id AND o.supplier_organization_id=i.supplier_organization_id' +
  ' JOIN rfqs f ON f.id=o.rfq_id JOIN purchasing_cycles c ON c.id=f.purchasing_cycle_id' +
  ' JOIN areas ar ON ar.id=c.area_id ';
const sortedEvidence = "GROUP_CONCAT(SHA2(JSON_ARRAY(a.id,a.supplier_invoice_id,a.allocated_amount," +
  "o.id,i.supplier_organization_id,ar.association_id),256) ORDER BY a.id SEPARATOR '')";
const allocationHash = '(SELECT CASE WHEN COUNT(*)>0' +
  ' AND COUNT(*)=(SELECT COUNT(*) FROM supplier_payment_allocations all_a WHERE all_a.supplier_payment_transaction_id=p.id)' +
  ' AND SUM(i.supplier_organization_id=p.supplier_organization_id AND ar.association_id=v.association_id)=COUNT(*)' +
  ' AND MIN(a.allocated_amount)>0 AND SUM(a.allocated_amount)=p.payment_amount' +
  ' AND OCTET_LENGTH(' + sortedEvidence + ')=COUNT(*)*64 THEN SHA2(' + sortedEvidence + ',256) END' +
  allocationJoins + 'WHERE a.supplier_payment_transaction_id=p.id)';
const paymentEvidence = 'SHA2(CONCAT(JSON_ARRAY(p.supplier_organization_id,p.payment_number,p.payment_amount,' +
  'p.payment_method,p.payment_date,p.payment_status,p.verified_at,p.verified_by,v.association_id),' + allocationHash + '),256)';
const verifiedPayment = "p.payment_status='VERIFIED' AND p.verified_at IS NOT NULL AND YEAR(p.verified_at)>0 AND v.association_id IS NOT NULL";
const verifierJoin = ' JOIN users v ON v.id=p.verified_by ';
const publishedPayments = ' FROM supplier_payment_transactions p' + verifierJoin +
  'JOIN supplier_payment_publications pub ON pub.payment_id=p.id AND pub.publication_hash=' + paymentEvidence + ' ';
const publishedScope = 'p.supplier_organization_id=:org AND ' + verifiedPayment;

module.exports = { allocationJoins, paymentEvidence, verifiedPayment, verifierJoin, publishedPayments, publishedScope };
