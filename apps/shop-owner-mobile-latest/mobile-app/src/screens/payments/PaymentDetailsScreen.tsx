import { translations } from '../../localization/translations';
import React from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TouchableOpacity,
} from 'react-native';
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
  orderId: string;
  purchaseOrderIds: string[];
  transactionNumber?: string;
  verifiedAt?: string | null;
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
      | 'profile'
  ) => React.ReactNode;
  setScreen: (screen: Screen) => void;
};

type Props = Shared & {
  samplePayments: Payment[];
  selectedPaymentId: string;
  setSelectedOrderId: (
    value: string
  ) => void;
  paymentOrderFilter: string | null;
  onOpenRelatedOrder: (
    orderId: string
  ) => void;
};

export default function PaymentDetailsScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  setScreen,
  samplePayments,
  selectedPaymentId,
  paymentOrderFilter,
  onOpenRelatedOrder,
}: Props) {
  const payment = samplePayments.find(
    item =>
      item.id === selectedPaymentId &&
      (
        paymentOrderFilter === null ||
        item.purchaseOrderIds.includes(paymentOrderFilter)
      )
  );

  const displayValue = (
    value: unknown,
    fallback: string
  ): string => {
    return typeof value === 'string' && value.trim()
      ? value
      : fallback;
  };

  const relatedOrderId = paymentOrderFilter ?? payment?.purchaseOrderIds[0] ?? '';

  const amountCents = payment
    ? parseCents(payment.paymentAmount !== undefined ? payment.paymentAmount : payment.amount)
    : null;

  const statusLabels = {
    Received: t.paymentUi31,
    Pending: t.paymentUi32,
    Failed: t.paymentUi33,
  };

  const headingLabels = {
    Received: t.paymentUi34,
    Pending: t.paymentUi35,
    Failed: t.paymentUi36,
  };

  const statusLabel = payment
    ? statusLabels[payment.status] ??
      t.catUnavailable
    : t.catUnavailable;

  const headingLabel = payment
    ? headingLabels[payment.status] ??
      t.paymentUi5
    : t.paymentUi5;

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(
        t.paymentUi5,
        'paymentHistory'
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
      >
        {payment ? (
          <>
            <View style={styles.deliveryHero}>
              <Text style={{ fontSize: 38 }}>
                {payment.status === 'Received'
                  ? '✓'
                  : '▣'}
              </Text>

              <Text style={styles.requestTitle}>
                {headingLabel}
              </Text>

              <Text style={styles.deliveryHeroTitle}>
                {amountCents !== null
                  ? formatCents(amountCents)
                  : t.paymentUi3}
              </Text>

              <Text style={styles.deliveryHeroSubtitle}>
                {displayValue(
                  payment.date,
                  t.catUnavailable
                )}
              </Text>
            </View>

            <View style={styles.requestCard}>
              <Text style={styles.requestSectionTitle}>
                {t.paymentUi21}
              </Text>

              {(
                [
                  [t.paymentUi22, payment.transactionNumber || payment.id],
                  [t.paymentUi23, payment.method],
                  [
                    t.paymentUi24,
                    payment.transactionRef,
                  ],
                  [t.paymentUi25, payment.date],
                  [t.paymentUi26, statusLabel],
                  ...(payment.verifiedAt ? [['Verified At', payment.verifiedAt] as const] : []),
                ] as const
              ).map(([label, value], index) => (
                <View
                  key={`${label}-${index}`}
                  style={styles.historyDetailRow}
                >
                  <Text style={styles.requestMuted}>
                    {label}
                  </Text>

                  <Text
                    style={[
                      styles.requestTitle,
                      {
                        flex: 1,
                        textAlign: 'right',
                      },
                    ]}
                  >
                    {displayValue(
                      value,
                      t.catUnavailable
                    )}
                  </Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[
                styles.requestCard,
                relatedOrderId === '' && {
                  opacity: 0.5,
                },
              ]}
              disabled={relatedOrderId === ''}
              onPress={() => {
                if (!relatedOrderId) return;

                onOpenRelatedOrder(
                  relatedOrderId
                );
              }}
            >
              <Text style={styles.requestSectionTitle}>
                {t.paymentUi27}
              </Text>

              <Text style={styles.requestLink}>
                {relatedOrderId
                  ? `PO-${relatedOrderId} ›`
                  : t.catUnavailable}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={styles.requestMuted}>
            {t.paymentUi28}
          </Text>
        )}

        <TouchableOpacity
          style={styles.requestPrimary}
          onPress={() =>
            setScreen('paymentHistory')
          }
        >
          <Text style={styles.requestPrimaryText}>
            {t.paymentUi29}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}
