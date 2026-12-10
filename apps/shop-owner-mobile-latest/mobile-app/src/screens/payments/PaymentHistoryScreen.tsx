import { translations } from '../../localization/translations';
import React from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TouchableOpacity,
} from 'react-native';
import { ActiveFilterChips, EmptyResultsReset, MobileActiveFilter } from '../../components/SearchFilterControls';
import { formatCents, parseCents } from '../../services/financialAmounts';
import type { Screen } from '../../types/navigation';

type Payment = {
  id: string;
  amount: number;
  paymentAmount?: string;
  status: 'Received' | 'Pending' | 'Failed';
  date: string;
  method: string;
  transactionRef: string;
  transactionNumber?: string;
  orderId: string;
  purchaseOrderIds: string[];
};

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

type HistoryProps = Shared & {
  samplePayments: Payment[];
  paymentFilter:
    | 'All'
    | 'Received'
    | 'Pending'
    | 'Failed';
  setPaymentFilter: (
    value:
      | 'All'
      | 'Received'
      | 'Pending'
      | 'Failed'
  ) => void;
  setSelectedPaymentId: (
    value: string
  ) => void;
  paymentOrderFilter: string | null;
  onClearOrderFilter?: () => void;
  backScreen: Screen;
  isLoading: boolean;
  loadError: boolean;
  onRetry: () => void;
  onRefresh?: () => void;
  onOpenPaymentInformation?: () => void;
};

export default function PaymentHistoryScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  setScreen,
  samplePayments,
  paymentFilter,
  setPaymentFilter,
  setSelectedPaymentId,
  paymentOrderFilter,
  onClearOrderFilter,
  backScreen,
  isLoading,
  loadError,
  onRetry,
  onRefresh,
  onOpenPaymentInformation,
}: HistoryProps) {
  const relatedPayments =
    paymentOrderFilter !== null
      ? samplePayments.filter(payment => payment.purchaseOrderIds.includes(paymentOrderFilter))
      : samplePayments;

  const visiblePayments = relatedPayments.filter(
    payment =>
      paymentFilter === 'All' ||
      payment.status === paymentFilter
  );

  const filterLabels = {
    All: t.paymentUi30,
    Received: t.paymentUi31,
    Pending: t.paymentUi32,
    Failed: t.paymentUi33,
  };

  const resetAllFilters = () => {
    setPaymentFilter('All');
    onClearOrderFilter?.();
  };

  const handleRefresh = () => {
    resetAllFilters();
    if (onRefresh) onRefresh();
    else onRetry();
  };

  const activeFilters: MobileActiveFilter[] = [
    ...(paymentOrderFilter !== null
      ? [{
          key: 'order',
          label: `${t.paymentOrderLabel} ${paymentOrderFilter}`,
          accessibilityLabel: `${t.clearFilter}: ${paymentOrderFilter}`,
          onRemove: () => onClearOrderFilter?.(),
        }]
      : []),
    ...(paymentFilter !== 'All'
      ? [{
          key: 'status',
          label: filterLabels[paymentFilter] || paymentFilter,
          accessibilityLabel: `${t.clearFilter}: ${filterLabels[paymentFilter] || paymentFilter}`,
          onRemove: () => setPaymentFilter('All'),
        }]
      : []),
  ];

  const displayValue = (
    value: unknown,
    fallback: string
  ): string => {
    return typeof value === 'string' && value.trim()
      ? value
      : fallback;
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(
        t.paymentUi17,
        backScreen
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={handleRefresh} />}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              if (onOpenPaymentInformation) onOpenPaymentInformation();
              else setScreen('paymentInformation');
            }}
          >
            <Text style={styles.requestLink}>{t.paymentUi1} &amp; Advances →</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t.refreshLabel}
            onPress={handleRefresh}
          >
            <Text style={styles.requestLink}>↻ {t.refreshLabel}</Text>
          </TouchableOpacity>
        </View>

        {paymentOrderFilter !== null && (
          <View style={styles.requestInfoBox}>
            <Text style={styles.requestTitle}>
              {t.paymentOrderLabel}{' '}
              {paymentOrderFilter}
            </Text>
          </View>
        )}

        <ActiveFilterChips
          filters={activeFilters}
          resetLabel={t.resetFilters}
          onResetAll={resetAllFilters}
        />

        {!isLoading && !loadError && samplePayments.length === 0 && (
          <Text style={styles.requestMuted}>
            {t.paymentUi18}
          </Text>
        )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginVertical: 15 }}
        >
          {(
            [
              'All',
              'Received',
              'Pending',
              'Failed',
            ] as const
          ).map(filter => (
            <TouchableOpacity
              key={filter}
              onPress={() =>
                setPaymentFilter(filter)
              }
              style={[
                styles.historyFilter,
                paymentFilter === filter &&
                  styles.historyFilterActive,
              ]}
            >
              <Text
                style={
                  paymentFilter === filter
                    ? styles.historyFilterTextActive
                    : styles.historyFilterText
                }
              >
                {filterLabels[filter]}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {visiblePayments.map((payment, index) => {
          const hasValidId =
            typeof payment.id === 'string' &&
            payment.id.trim().length > 0;

          const amountCents = parseCents(
            payment.paymentAmount !== undefined ? payment.paymentAmount : payment.amount
          );

          const statusLabel =
            filterLabels[payment.status] ??
            t.catUnavailable;

          return (
            <TouchableOpacity
              key={`${payment.id}-${index}`}
              style={[
                styles.requestCard,
                !hasValidId && { opacity: 0.5 },
              ]}
              disabled={!hasValidId}
              onPress={() => {
                if (!hasValidId) return;

                setSelectedPaymentId(payment.id);
                setScreen('paymentDetails');
              }}
            >
              <View style={styles.requestRow}>
                <Text style={styles.requestTitle}>
                  ▣{' '}
                  {displayValue(
                    payment.transactionNumber || payment.id,
                    t.catUnavailable
                  )}
                </Text>

                <Text
                  style={
                    payment.status === 'Received'
                      ? styles.requestStatus
                      : styles.requestStatusPending
                  }
                >
                  {statusLabel}
                </Text>
              </View>

              <Text style={styles.requestMuted}>
                {displayValue(
                  payment.date,
                  t.catUnavailable
                )}
              </Text>

              <View style={styles.requestRow}>
                <Text style={styles.requestAmount}>
                  {amountCents !== null
                    ? formatCents(amountCents)
                    : t.catUnavailable}
                </Text>

                <Text style={styles.requestLink}>
                  {t.paymentUi19}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        {isLoading && <Text style={styles.requestMuted}>{t.integrationLoading}</Text>}
        {!isLoading && loadError && (
          <Text style={styles.requestMuted} accessibilityRole="button" onPress={onRetry}>
            {t.integrationPaymentError} {t.integrationRetry}
          </Text>
        )}
        {!isLoading && !loadError && samplePayments.length > 0 &&
          relatedPayments.length === 0 &&
          paymentOrderFilter !== null && (
            <EmptyResultsReset
              message={t.paymentNoRelated}
              messageStyle={styles.requestMuted}
              resetFiltersLabel={onClearOrderFilter ? t.resetFilters : undefined}
              onResetFilters={resetAllFilters}
            />
          )}

        {!isLoading && !loadError && relatedPayments.length > 0 &&
          visiblePayments.length === 0 && (
            <EmptyResultsReset
              message={t.paymentUi20}
              messageStyle={styles.requestMuted}
              resetFiltersLabel={t.resetFilters}
              onResetFilters={resetAllFilters}
            />
          )}
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}
