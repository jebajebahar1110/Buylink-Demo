import { translations } from '../../localization/translations';
import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import type { Screen } from '../../types/navigation';
import ShopAdvancesPanel from './ShopAdvancesPanel';
import { ActiveFilterChips, EmptyResultsReset } from '../../components/SearchFilterControls';
import { formatCents, parseCents, sumCents } from '../../services/financialAmounts';
import type {
  BackendShopLiability,
  BackendShopPaymentTransaction,
  SubmitShopPaymentInput,
  ShopFinancialSummary,
} from '../../types/payments';

type Shared = {
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: (
    title: string,
    back: Screen
  ) => React.ReactNode;
  renderBottomNavigation: (
    screen:
      | 'dashboard'
      | 'products'
      | 'purchasingCycles'
      | 'myPurchaseOrders'
      | 'profile'
  ) => React.ReactNode;
  setScreen: (screen: Screen) => void;
};

type Props = Shared & {
  paymentInstructionsOpen: boolean;
  setPaymentInstructionsOpen: React.Dispatch<
    React.SetStateAction<boolean>
  >;
  paymentOrderFilter: string | null;
  onClearOrderFilter?: () => void;
  backScreen: Screen;
  onViewPaymentHistory: () => void;
  obligations?: BackendShopLiability[];
  financialSummary: ShopFinancialSummary | null;
  obligationsLoadError: boolean;
  paymentLoadError: boolean;
  summaryLoadError?: boolean;
  onRetry: () => void;
  onRefresh?: () => void;
  payments?: {
    id: string;
    amount: number;
    paymentAmount?: string;
    status: 'Received' | 'Pending' | 'Failed';
    allocations?: BackendShopPaymentTransaction['allocations'];
  }[];
  isLoadingPayments?: boolean;
  onSubmitPayment?: (input: SubmitShopPaymentInput) => Promise<void>;
  isSubmittingPayment?: boolean;
  canReadAdvances: boolean;
  canSubmitAdvance: boolean;
};

const formatLkr = (val: string | number | undefined | null) => {
  return formatCents(parseCents(val));
};

export default function PaymentInformationScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  setScreen,
  paymentInstructionsOpen,
  setPaymentInstructionsOpen,
  paymentOrderFilter,
  onClearOrderFilter,
  backScreen,
  onViewPaymentHistory,
  obligations = [],
  financialSummary,
  obligationsLoadError,
  paymentLoadError,
  summaryLoadError = false,
  onRetry,
  onRefresh,
  payments = [],
  isLoadingPayments = false,
  onSubmitPayment,
  isSubmittingPayment = false,
  canReadAdvances,
  canSubmitAdvance,
}: Props) {
  const [showAdvances, setShowAdvances] = useState(false);
  const filteredObligations = useMemo(() => {
    if (!paymentOrderFilter) return obligations;
    return obligations.filter(o => String(o.purchase_order_id) === paymentOrderFilter);
  }, [obligations, paymentOrderFilter]);
  const totals = useMemo(() => {
    return {
      liability: sumCents(filteredObligations.map(o => o.total_liability)),
      paid: sumCents(filteredObligations.map(o => o.total_paid_amount)),
      outstanding: sumCents(filteredObligations.map(o => o.outstanding_amount)),
    };
  }, [filteredObligations]);

  const payableObligations = useMemo(
    () => filteredObligations.filter(o => { const value = parseCents(o.outstanding_amount); return value !== null && value > 0n; }),
    [filteredObligations]
  );

  const pendingVerificationAmount = useMemo(() => {
    const pending = payments.filter(payment => payment.status === 'Pending');
    if (paymentOrderFilter === null) {
      return sumCents(pending.map(payment => payment.paymentAmount ?? payment.amount));
    }
    if (pending.some(payment => !Array.isArray(payment.allocations))) return null;
    const liabilityIds = new Set(filteredObligations.map(liability => String(liability.id)));
    return sumCents(pending
      .flatMap(payment => payment.allocations ?? [])
      .filter(allocation => liabilityIds.has(String(allocation.shop_po_liability_id)))
      .map(allocation => allocation.allocated_amount));
  }, [payments, paymentOrderFilter, filteredObligations]);

  const apiLoadError = obligationsLoadError || paymentLoadError || summaryLoadError;
  const summaryUnavailable = !apiLoadError && (
    !financialSummary ||
    financialSummary.liability.status !== 'available' ||
    financialSummary.payment_guidance?.status !== 'available'
  );
  const financialDataInvalid = apiLoadError || summaryUnavailable || totals.liability === null || totals.paid === null || totals.outstanding === null || pendingVerificationAmount === null;
  const filteredLiabilityIds = useMemo(
    () => new Set(filteredObligations.map(liability => String(liability.id))),
    [filteredObligations]
  );
  const grossPendingRows = useMemo(() => {
    const source = financialSummary?.gross_pending?.status === 'available'
      ? financialSummary.gross_pending.by_liability
      : financialSummary?.pending.status === 'available'
      ? financialSummary.pending.by_liability
      : null;
    if (!source) return null;
    return paymentOrderFilter === null
      ? source
      : source.filter(row => filteredLiabilityIds.has(row.shop_po_liability_id));
  }, [financialSummary, paymentOrderFilter, filteredLiabilityIds]);
  const reversalEntries = useMemo(() => {
    if (financialSummary?.reversal_evidence.status !== 'available' || !financialSummary.reversal_evidence.entries) {
      return null;
    }
    return paymentOrderFilter === null
      ? financialSummary.reversal_evidence.entries
      : financialSummary.reversal_evidence.entries.filter(row => filteredLiabilityIds.has(row.shop_po_liability_id));
  }, [financialSummary, paymentOrderFilter, filteredLiabilityIds]);
  const remainingPayable = totals.outstanding === null || pendingVerificationAmount === null ? null :
    (totals.outstanding > pendingVerificationAmount ? totals.outstanding - pendingVerificationAmount : 0n);

  const [selectedLiabilityId, setSelectedLiabilityId] = useState<string>('');
  const [transactionNumber, setTransactionNumber] = useState<string>('');
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<
    'BANK_TRANSFER' | 'CHEQUE' | 'CASH'
  >('BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [remarks, setRemarks] = useState<string>('');

  const effectiveSelectedLiabilityId = payableObligations.some(
    o => String(o.id) === selectedLiabilityId
  )
    ? selectedLiabilityId
    : payableObligations.length > 0
      ? String(payableObligations[0].id)
      : '';

  const activeLiability = payableObligations.find(
    o => String(o.id) === effectiveSelectedLiabilityId
  );

  const handleSubmit = async () => {
    if (financialDataInvalid) {
      Alert.alert('Payment unavailable', 'Financial data is unavailable or invalid.');
      return;
    }
    if (!onSubmitPayment) {
      Alert.alert(t.paymentUi1, 'Payment submission handler is unavailable.');
      return;
    }
    if (!activeLiability) {
      Alert.alert('No Outstanding Liability', 'There is no outstanding PO balance to pay.');
      return;
    }
    const txn = transactionNumber.trim();
    if (!txn) {
      Alert.alert('Validation Error', 'Please enter a transaction number.');
      return;
    }
    if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(paymentAmount)) {
      Alert.alert('Validation Error', 'Enter an amount with at most two decimal places.');
      return;
    }
    const amountCents = parseCents(paymentAmount);
    const liabilityCents = parseCents(activeLiability.outstanding_amount);
    const maxOutstanding = liabilityCents === null || remainingPayable === null ? null :
      (liabilityCents < remainingPayable ? liabilityCents : remainingPayable);
    if (amountCents === null || amountCents <= 0n) {
      Alert.alert('Validation Error', 'Please enter a valid payment amount greater than 0.');
      return;
    }
    if (maxOutstanding === null || amountCents > maxOutstanding) {
      Alert.alert(
        'Amount Exceeds Remaining Balance',
        `Payment amount cannot exceed unreserved remaining balance (${formatCents(maxOutstanding)}).`
      );
      return;
    }
    const dateTrimmed = paymentDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateTrimmed)) {
      Alert.alert('Validation Error', 'Please enter payment date in YYYY-MM-DD format.');
      return;
    }

    const [whole, fraction = ''] = paymentAmount.split('.');
    const formattedAmount = `${whole}.${fraction.padEnd(2, '0')}`;
    await onSubmitPayment({
      transaction_number: txn,
      payment_amount: formattedAmount,
      payment_method: paymentMethod,
      payment_reference: paymentReference.trim() || undefined,
      payment_date: dateTrimmed,
      remarks: remarks.trim() || undefined,
      allocations: [
        {
          shop_po_liability_id: String(activeLiability.id),
          allocated_amount: formattedAmount,
        },
      ],
    });
    setTransactionNumber('');
    setPaymentAmount('');
    setPaymentReference('');
    setRemarks('');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(
        t.paymentUi1,
        backScreen
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
        refreshControl={
          <RefreshControl
            refreshing={isLoadingPayments}
            onRefresh={() => {
              onClearOrderFilter?.();
              if (onRefresh) onRefresh();
              else onRetry();
            }}
          />
        }
      >
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 4 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t.refreshLabel}
            onPress={() => {
              onClearOrderFilter?.();
              if (onRefresh) onRefresh();
              else onRetry();
            }}
          >
            <Text style={styles.requestLink}>↻ {t.refreshLabel}</Text>
          </TouchableOpacity>
        </View>
        {paymentOrderFilter !== null && onClearOrderFilter && (
          <ActiveFilterChips
            filters={[{
              key: 'order',
              label: `${t.paymentOrderLabel} ${paymentOrderFilter}`,
              accessibilityLabel: `${t.clearFilter}: ${paymentOrderFilter}`,
              onRemove: onClearOrderFilter,
            }]}
            resetLabel={t.resetFilters}
          />
        )}
        {!isLoadingPayments && paymentLoadError && (
          <Text style={styles.requestMuted} accessibilityRole="button" onPress={onRetry}>
            {t.integrationPaymentError} {t.integrationRetry}
          </Text>
        )}
        {!isLoadingPayments && summaryLoadError && (
          <Text style={styles.requestMuted} accessibilityRole="button" onPress={onRetry}>
            Unable to load financial summary. {t.integrationRetry}
          </Text>
        )}
        {!isLoadingPayments && !apiLoadError && grossPendingRows?.map(row => (
          <Text key={row.shop_po_liability_id} style={styles.requestMuted}>
            Gross pending (un-netted) for liability {row.shop_po_liability_id}: {formatLkr(row.amount)}
          </Text>
        ))}
        {!isLoadingPayments && !apiLoadError && reversalEntries?.map(row => (
          <Text key={row.reversal_id} style={styles.requestMuted}>
            Reversal {row.reversal_id} (Payment #{row.shop_payment_transaction_id}), liability {row.shop_po_liability_id}: {formatLkr(row.reversal_amount)}
            {' '}on allocation {row.shop_payment_allocation_id} (Original: {formatLkr(row.original_allocation_amount)})
          </Text>
        ))}
        {canReadAdvances && (
          <>
            <TouchableOpacity accessibilityRole="button" onPress={() => setShowAdvances(value => !value)}>
              <Text style={styles.requestLink}>{showAdvances ? 'Hide shop advances' : 'View shop advances'}</Text>
            </TouchableOpacity>
            {showAdvances && (
              <ShopAdvancesPanel
                styles={styles}
                canSubmit={canSubmitAdvance}
                purchaseOrderFilter={paymentOrderFilter}
              />
            )}
          </>
        )}
        <View style={styles.deliveryHero}>
          <Text style={{ fontSize: 36 }}>
            ▣
          </Text>

          <Text style={styles.requestTitle}>
            {t.paymentUi2}
          </Text>

          <Text style={styles.deliveryHeroTitle}>
            {isLoadingPayments ? t.integrationLoading : apiLoadError || financialDataInvalid ? t.serviceUnavailable : formatCents(totals.outstanding)}
          </Text>

          <Text style={styles.deliveryHeroSubtitle}>
            {isLoadingPayments
              ? null
              : apiLoadError
              ? 'Financial data request failed'
              : financialDataInvalid
              ? (financialSummary?.liability.reason || 'Complete liability totals are unavailable.')
              : (totals.outstanding ?? 0n) > 0n
              ? 'Outstanding Balance Due'
              : filteredObligations.length > 0
              ? 'All Liabilities Settled'
              : 'No Payment Liabilities'}
          </Text>
        </View>

        <View style={styles.requestCard}>
          <Text style={styles.requestSectionTitle}>
            {t.paymentUi5}
          </Text>

          {isLoadingPayments ? (
            <ActivityIndicator size="small" color="#1B4D3E" style={{ marginVertical: 8 }} />
          ) : obligationsLoadError ? (
            <Text style={styles.requestMuted} accessibilityRole="button" onPress={onRetry}>
              {t.integrationObligationError} {t.integrationRetry}
            </Text>
          ) : apiLoadError ? (
            <Text style={styles.requestMuted} accessibilityRole="button" onPress={onRetry}>
              Unable to load complete financial summary. {t.integrationRetry}
            </Text>
          ) : financialDataInvalid ? (
            <>
              <Text style={styles.requestTitle}>
                Total Liability: Unavailable
              </Text>
              <Text style={styles.requestMuted}>
                Verified Paid: Unavailable
              </Text>
              <Text style={styles.requestMuted}>
                Outstanding: Unavailable
              </Text>
              <Text style={styles.requestMuted}>
                {financialSummary?.liability.reason || 'Complete liability and payment guidance cannot be verified.'}
              </Text>
              <Text style={styles.requestLink} accessibilityRole="button" onPress={onRetry}>
                {t.integrationRetry}
              </Text>
            </>
          ) : filteredObligations.length === 0 ? (
            paymentOrderFilter !== null && obligations.length > 0 && onClearOrderFilter ? (
              <EmptyResultsReset
                message="No payment obligations found for your shop."
                messageStyle={styles.requestMuted}
                resetFiltersLabel={t.resetFilters}
                onResetFilters={onClearOrderFilter}
              />
            ) : (
              <Text style={styles.requestMuted}>
                No payment obligations found for your shop.
              </Text>
            )
          ) : (
            <>
              <Text style={styles.requestMuted}>
                {paymentOrderFilter !== null
                  ? `${t.paymentOrderLabel} ${paymentOrderFilter}`
                  : `Active PO Liabilities: ${filteredObligations.length}`}
              </Text>
              <Text style={styles.requestTitle}>
                Total Liability: {formatCents(totals.liability)}
              </Text>
              <Text style={styles.requestMuted}>
                Verified Paid: {formatCents(totals.paid)}
              </Text>
              <Text style={[styles.requestTitle, { color: (totals.outstanding ?? 0n) > 0n ? '#B45309' : '#15803D' }]}>
                Outstanding: {formatCents(totals.outstanding)}
              </Text>
              {(pendingVerificationAmount ?? 0n) > 0n && (
                <>
                  <Text style={[styles.requestMuted, { color: '#B45309' }]}>
                    Pending Verification: {formatCents(pendingVerificationAmount)}
                  </Text>
                  <Text style={styles.requestTitle}>
                    Remaining Payable: {formatCents(remainingPayable)}
                  </Text>
                </>
              )}

              {filteredObligations.map(ob => (
                <View
                  key={ob.id}
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTopWidth: 1,
                    borderTopColor: '#E2E8F0',
                  }}
                >
                  <Text style={styles.requestTitle}>
                    PO #{ob.purchase_order_id} ({ob.status})
                  </Text>
                  <Text style={styles.requestMuted}>
                    Liability: {formatLkr(ob.total_liability)} | Paid: {formatLkr(ob.total_paid_amount)} | Due: {formatLkr(ob.outstanding_amount)}
                  </Text>
                </View>
              ))}
            </>
          )}
        </View>

        {!isLoadingPayments && !obligationsLoadError && !financialDataInvalid && !paymentLoadError && payableObligations.length > 0 && remainingPayable === 0n && (pendingVerificationAmount ?? 0n) > 0n && (
          <View style={styles.requestInfoBox}>
            <Text style={styles.requestTitle}>
              Payment Pending Verification
            </Text>
            <Text style={styles.requestMuted}>
              {formatCents(pendingVerificationAmount)} is currently awaiting Finance Officer verification. Duplicate payment submission is disabled until verification completes.
            </Text>
          </View>
        )}

        {!isLoadingPayments && !obligationsLoadError && !financialDataInvalid && !paymentLoadError && payableObligations.length > 0 && remainingPayable !== null && remainingPayable > 0n && (
          <View style={styles.requestCard}>
            <Text style={styles.requestSectionTitle}>
              Submit Shop Payment
            </Text>

            {payableObligations.length > 1 && (
              <View style={{ marginBottom: 8 }}>
                <Text style={styles.requestMuted}>Select Purchase Order</Text>
                <View style={styles.requestRow}>
                  {payableObligations.map(ob => {
                    const active = String(ob.id) === effectiveSelectedLiabilityId;
                    return (
                      <TouchableOpacity
                        key={ob.id}
                        style={[
                          styles.deliveryTypeButton,
                          active && styles.deliveryTypeActive,
                        ]}
                        onPress={() => setSelectedLiabilityId(String(ob.id))}
                      >
                        <Text
                          style={[
                            styles.deliveryTypeText,
                            active && { color: '#FFFFFF' },
                          ]}
                        >
                          PO #{ob.purchase_order_id}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <Text style={styles.requestMuted}>Payment Method</Text>
            <View style={[styles.requestRow, { marginBottom: 8 }]}>
              {(['BANK_TRANSFER', 'CHEQUE', 'CASH'] as const).map(method => (
                <TouchableOpacity
                  key={method}
                  style={[
                    styles.deliveryTypeButton,
                    paymentMethod === method && styles.deliveryTypeActive,
                  ]}
                  onPress={() => setPaymentMethod(method)}
                >
                  <Text
                    style={[
                      styles.deliveryTypeText,
                      paymentMethod === method && { color: '#FFFFFF' },
                    ]}
                  >
                    {method === 'BANK_TRANSFER'
                      ? 'Bank'
                      : method === 'CHEQUE'
                      ? 'Cheque'
                      : 'Cash'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.requestMuted}>Transaction Number *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. TXN-2026-001"
              placeholderTextColor="#71869A"
              value={transactionNumber}
              onChangeText={setTransactionNumber}
            />

            <Text style={styles.requestMuted}>
              Amount (LKR) * — Guidance max (subject to backend validation): {formatLkr(activeLiability?.outstanding_amount)}
            </Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              placeholder="e.g. 600.00"
              placeholderTextColor="#71869A"
              value={paymentAmount}
              onChangeText={setPaymentAmount}
            />

            <Text style={styles.requestMuted}>Payment Date (YYYY-MM-DD) *</Text>
            <TextInput
              style={styles.input}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#71869A"
              value={paymentDate}
              onChangeText={setPaymentDate}
            />

            <Text style={styles.requestMuted}>Payment Reference (Optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Slip / Reference number"
              placeholderTextColor="#71869A"
              value={paymentReference}
              onChangeText={setPaymentReference}
            />

            <Text style={styles.requestMuted}>Remarks (Optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Optional notes"
              placeholderTextColor="#71869A"
              value={remarks}
              onChangeText={setRemarks}
            />

            <TouchableOpacity
              style={[
                styles.requestPrimary,
                isSubmittingPayment && { opacity: 0.6 },
              ]}
              disabled={isSubmittingPayment}
              onPress={handleSubmit}
            >
              <Text style={styles.requestPrimaryText}>
                {isSubmittingPayment ? 'Submitting Payment...' : 'Submit Payment'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.requestCard}>
          <Text style={styles.requestSectionTitle}>
            {t.paymentUi9}
          </Text>

          <Text style={styles.requestMuted}>
            {t.paymentUi10}
          </Text>

          <Text style={styles.requestMuted}>
            {t.paymentUi11}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.requestPrimary}
          onPress={() =>
            setPaymentInstructionsOpen(
              previous => !previous
            )
          }
        >
          <Text style={styles.requestPrimaryText}>
            {t.paymentUi12}{' '}
            {paymentInstructionsOpen ? '⌃' : '→'}
          </Text>
        </TouchableOpacity>

        {paymentInstructionsOpen && (
          <View style={styles.requestInfoBox}>
            <Text style={styles.requestTitle}>
              {t.paymentUi13}
            </Text>

            <Text style={styles.requestMuted}>
              {t.paymentUi14}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.requestPrimary}
          onPress={onViewPaymentHistory}
        >
          <Text style={styles.requestPrimaryText}>
            {t.paymentUi15}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.deliveryOutlineButton}
          onPress={() => setScreen('contact')}
        >
          <Text style={styles.deliveryOutlineText}>
            {t.paymentUi16}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}
