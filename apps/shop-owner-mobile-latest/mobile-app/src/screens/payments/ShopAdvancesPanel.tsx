import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { formatCents, parseCents } from '../../services/financialAmounts';
import { PaymentService } from '../../services/paymentService';
import type { ShopAdvance, SubmitAdvancePaymentInput } from '../../types/payments';

const PAGE_SIZE = 20;

type ShopAdvanceRow = ShopAdvance & {
  verified_paid_amount?: string | number | null;
};

type Props = {
  styles: any;
  canSubmit: boolean;
  purchaseOrderFilter?: string | null;
};

export default function ShopAdvancesPanel({ styles, canSubmit, purchaseOrderFilter = null }: Props) {
  const [rows, setRows] = useState<ShopAdvanceRow[]>([]);
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAllPos, setShowAllPos] = useState(false);
  const [selected, setSelected] = useState<ShopAdvanceRow | null>(null);
  const [method, setMethod] = useState<SubmitAdvancePaymentInput['payment_method']>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [evidence, setEvidence] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState('');
  const submission = useRef(false);

  const normalizedPoFilter = purchaseOrderFilter
    ? purchaseOrderFilter.replace(/^PO-/i, '').trim()
    : null;

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setError('');
        return PaymentService.getAdvances(PAGE_SIZE, offset);
      })
      .then(items => { if (active && items) setRows(items as ShopAdvanceRow[]); })
      .catch(err => { if (active) setError(err.message || 'Unable to load advances.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [offset, reload]);

  async function submit() {
    if (!selected || !canSubmit || submission.current) return;
    const referenceTrimmed = reference.trim();
    const evidenceTrimmed = evidence.trim();
    const amountTrimmed = amount.trim();
    const dateTrimmed = date.trim();

    if (!/^[A-Za-z0-9-]{1,60}$/.test(referenceTrimmed)) {
      setSubmitFeedback('Payment reference must be 1–60 alphanumeric characters or hyphens.');
      return;
    }
    if (!evidenceTrimmed) {
      setSubmitFeedback('Enter the evidence reference.');
      return;
    }
    if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(amountTrimmed)) {
      setSubmitFeedback('Enter a valid amount with at most two decimal places.');
      return;
    }
    const amountCents = parseCents(amountTrimmed);
    const outstandingCents = parseCents(selected.outstanding_advance_amount);
    if (amountCents === null || amountCents <= 0n) {
      setSubmitFeedback('Payment amount must be greater than zero.');
      return;
    }
    if (outstandingCents === null || amountCents > outstandingCents) {
      setSubmitFeedback(
        `Payment amount cannot exceed outstanding advance (${formatCents(outstandingCents)}).`
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateTrimmed)) {
      setSubmitFeedback('Enter payment date in YYYY-MM-DD format.');
      return;
    }
    const [year, month, day] = dateTrimmed.split('-').map(Number);
    const parsedDate = new Date(Date.UTC(year, month - 1, day));
    if (
      parsedDate.getUTCFullYear() !== year ||
      parsedDate.getUTCMonth() !== month - 1 ||
      parsedDate.getUTCDate() !== day
    ) {
      setSubmitFeedback('Enter a valid calendar date in YYYY-MM-DD format.');
      return;
    }

    const [whole, fraction = ''] = amountTrimmed.split('.');
    const formattedAmount = `${whole}.${fraction.padEnd(2, '0')}`;

    submission.current = true;
    setSubmitting(true);
    setSubmitFeedback('');
    try {
      await PaymentService.submitAdvancePayment({
        shop_advance_id: String(selected.id),
        payment_reference_number: referenceTrimmed,
        payment_method: method,
        evidence_reference: evidenceTrimmed,
        payment_amount: formattedAmount,
        payment_date: dateTrimmed,
      });
      setSelected(null);
      setReference('');
      setEvidence('');
      setAmount('');
      setDate('');
      setSubmitFeedback('Advance payment submitted for verification.');
      setReload(value => value + 1);
    } catch (err) {
      setSubmitFeedback(err instanceof Error ? err.message : 'Unable to submit advance payment.');
    } finally {
      submission.current = false;
      setSubmitting(false);
    }
  }

  const visibleRows =
    normalizedPoFilter && !showAllPos
      ? rows.filter(row => String(row.purchase_order_id) === normalizedPoFilter)
      : rows;

  return (
    <View style={styles.requestCard}>
      <View style={styles.requestRow}>
        <Text style={styles.requestTitle}>Shop advances</Text>
        {normalizedPoFilter && (
          <TouchableOpacity accessibilityRole="button" onPress={() => setShowAllPos(value => !value)}>
            <Text style={styles.requestLink}>
              {showAllPos ? `Filter to PO #${normalizedPoFilter}` : 'Show all POs'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      {loading && <Text style={styles.requestMuted}>Loading advances…</Text>}
      {error !== '' && (
        <Text style={styles.requestLink} accessibilityRole="button" onPress={() => setReload(value => value + 1)}>
          {error} Retry
        </Text>
      )}
      {!loading && !error && visibleRows.length === 0 && (
        <Text style={styles.requestMuted}>
          {rows.length > 0 && normalizedPoFilter && !showAllPos
            ? `No advances for PO #${normalizedPoFilter} on this page.`
            : 'No advances on this page.'}
        </Text>
      )}
      {!loading && !error && visibleRows.map(row => {
        const requiredCents = parseCents(row.required_advance_amount);
        const verifiedPaidCents = parseCents(row.verified_paid_amount);
        const outstandingCents = parseCents(row.outstanding_advance_amount);
        const isCurrentPo = Boolean(normalizedPoFilter && String(row.purchase_order_id) === normalizedPoFilter);
        return (
        <View
          key={row.id}
          style={[
            styles.requestCard,
            isCurrentPo && { borderColor: '#078C96', borderWidth: 1.5 },
          ]}
        >
          <Text style={styles.requestTitle}>
            PO #{row.purchase_order_id}{isCurrentPo ? ' (Selected PO)' : ''}
          </Text>
          <Text style={styles.requestMuted}>
            {row.status} · Required {formatCents(requiredCents)} · Verified Paid {formatCents(verifiedPaidCents)} · Outstanding {formatCents(outstandingCents)}
          </Text>
          {canSubmit && outstandingCents !== null && outstandingCents > 0n && (
            <TouchableOpacity accessibilityRole="button" disabled={submitting} onPress={() => {
              setSelected(row);
              setMethod('BANK_TRANSFER');
              setReference('');
              setEvidence('');
              setAmount('');
              setDate('');
              setSubmitFeedback('');
            }}>
              <Text style={styles.requestLink}>Submit payment for advance #{row.id}</Text>
            </TouchableOpacity>
          )}
        </View>
        );
      })}
      {!loading && !error && (offset > 0 || rows.length === PAGE_SIZE) && (
        <View style={styles.requestRow}>
          {offset > 0 && <Text style={styles.requestLink} accessibilityRole="button" onPress={() => setOffset(offset - PAGE_SIZE)}>Previous advances</Text>}
          {rows.length === PAGE_SIZE && <Text style={styles.requestLink} accessibilityRole="button" onPress={() => setOffset(offset + PAGE_SIZE)}>More advances</Text>}
        </View>
      )}
      {selected && canSubmit && (
        <View style={styles.requestCard}>
          <Text style={styles.requestTitle}>Payment for advance #{selected.id}</Text>
          <View style={styles.requestRow}>
            {(['BANK_TRANSFER', 'CASH'] as const).map(value => (
              <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected: method === value }}
                disabled={submitting} style={[styles.historyFilter, method === value && styles.historyFilterActive]} onPress={() => setMethod(value)}>
                <Text style={method === value ? styles.historyFilterTextActive : styles.historyFilterText}>
                  {value === 'CASH' ? 'Cash' : 'Bank transfer'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput accessibilityLabel="Payment reference" placeholder="Payment reference" style={styles.input} value={reference} onChangeText={setReference} maxLength={60} editable={!submitting} />
          <TextInput accessibilityLabel="Evidence reference" placeholder={method === 'CASH' ? 'Association cash receipt number' : 'Transaction proof reference'}
            style={styles.input} value={evidence} onChangeText={setEvidence} maxLength={120} editable={!submitting} />
          <TextInput accessibilityLabel="Payment amount" placeholder="Amount (LKR)" keyboardType="decimal-pad"
            style={styles.input} value={amount} onChangeText={setAmount} editable={!submitting} />
          <TextInput accessibilityLabel="Payment date" placeholder="Payment date (YYYY-MM-DD)" style={styles.input}
            value={date} onChangeText={setDate} maxLength={10} editable={!submitting} />
          <TouchableOpacity accessibilityRole="button" style={styles.requestPrimary} disabled={submitting} onPress={submit}>
            <Text style={styles.requestPrimaryText}>{submitting ? 'Submitting…' : 'Submit advance payment'}</Text>
          </TouchableOpacity>
        </View>
      )}
      {submitFeedback !== '' && <Text accessibilityLiveRegion="polite" style={styles.requestMuted}>{submitFeedback}</Text>}
    </View>
  );
}
