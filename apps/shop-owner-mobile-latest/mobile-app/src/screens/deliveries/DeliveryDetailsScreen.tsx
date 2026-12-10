import { translations } from '../../localization/translations';
import type { Screen } from '../../types/navigation';
import React from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TouchableOpacity,
} from 'react-native';

type Props = {
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: (
    title: string,
    back: Screen
  ) => React.ReactNode;
  renderBottomNavigation: (
    screen: 'dashboard' | 'products' | 'purchasingCycles' | 'profile'
  ) => React.ReactNode;
  demoDeliveries: any[];
  setSelectedDeliveryId: (value: string) => void;
  setScreen: (value: any) => void;
  selectedDeliveryId: string;
  confirmedDeliveryIds: string[];
  issueType: 'Missing Products' | 'Damaged Products';
  setIssueType: (
    value: 'Missing Products' | 'Damaged Products'
  ) => void;
  issueSelectedProducts: string[];
  setIssueSelectedProducts: React.Dispatch<
    React.SetStateAction<string[]>
  >;
  issueDescription: string;
  setIssueDescription: (value: string) => void;
  setDeliveryIssueReports: React.Dispatch<
    React.SetStateAction<any[]>
  >;
  setSelectedDeliveryIssueId: (value: string) => void;
  selectedDeliveryIssueId: string;
  deliveryIssueReports: any[];
  confirmedReceipt?: {
    id?: number | string;
    received_at?: string;
    items?: Array<{
      id: number | string;
      delivery_batch_item_id: number | string;
      quantity_accepted: string | number;
      quantity_rejected: string | number;
      quantity_damaged: string | number;
      quantity_missing: string | number;
    }>;
  } | null;
  receiptCorrections?: Array<{
    id: number | string;
    correction_number: number;
    corrected_accepted_quantity: string | number;
    corrected_rejected_quantity: string | number;
    correction_reason: string;
    verified_by?: number | string | null;
    corrected_at?: string;
  }>;
  isLoadingConfirmations?: boolean;
};

export default function DeliveryDetailsScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  demoDeliveries,
  setScreen,
  selectedDeliveryId,
  confirmedDeliveryIds,
  setIssueType,
  setIssueSelectedProducts,
  setIssueDescription,
  confirmedReceipt = null,
  receiptCorrections = [],
  isLoadingConfirmations = false,
}: Props) {
  const delivery = demoDeliveries.find(
    item => item.id === selectedDeliveryId
  );

  const isConfirmed = Boolean(
    delivery?.isConfirmed ||
    confirmedDeliveryIds.includes(selectedDeliveryId) ||
    confirmedReceipt
  );

  const deliveryItems = Array.isArray(delivery?.items)
    ? delivery.items
    : [];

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
      {renderFlowHeader(t.deliveryUi15, 'myDeliveries')}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
      >
        {delivery ? (
          <View style={styles.requestCard}>
            <Text style={styles.requestTitle}>
              {delivery.id}
            </Text>

            <Text style={styles.requestMuted}>
              {t.deliveryUi7}{' '}
              {displayValue(
                delivery.orderId,
                t.catUnavailable
              )}
            </Text>

            <Text style={styles.requestMuted}>
              {t.deliveryUi8}{' '}
              {displayValue(
                delivery.supplier,
                t.catUnavailable
              )}
            </Text>

            <Text style={styles.requestMuted}>
              {t.deliveryUi16}{' '}
              {displayValue(
                delivery.status,
                t.deliveryUi5
              )}
            </Text>

            <Text style={styles.requestMuted}>
              {t.deliveryUi17}{' '}
              {displayValue(
                delivery.expected,
                t.catUnavailable
              )}
            </Text>

            <Text style={styles.requestMuted}>
              {t.deliveryUi18}{' '}
              {displayValue(
                delivery.tracking,
                t.catUnavailable
              )}
            </Text>

            <Text style={styles.requestSectionTitle}>
              {t.deliveryUi19}
            </Text>

            {deliveryItems.length === 0 ? (
              <Text style={styles.requestMuted}>
                {t.catUnavailable}
              </Text>
            ) : (
              deliveryItems.map(
                (item: {
                  product: string;
                  quantity: number;
                  unitCode?: string;
                  batchItemId?: number | string;
                }, index: number) => {
                  const unitLabel = item.unitCode || t.deliveryUi20;
                  const receiptLine = confirmedReceipt?.items?.find(
                    ri =>
                      item.batchItemId !== undefined &&
                      String(ri.delivery_batch_item_id) === String(item.batchItemId)
                  );
                  return (
                    <View
                      key={`${item.product}-${index}`}
                      style={styles.orderItemRow}
                    >
                      <Text style={styles.requestTitle}>
                        {item.product}
                      </Text>

                      <Text style={styles.requestMuted}>
                        {item.quantity} {unitLabel}
                      </Text>

                      {receiptLine && (
                        <Text style={styles.requestMuted}>
                          Accepted: {receiptLine.quantity_accepted} · Rejected: {receiptLine.quantity_rejected} · Damaged: {receiptLine.quantity_damaged} · Missing: {receiptLine.quantity_missing}
                        </Text>
                      )}
                    </View>
                  );
                }
              )
            )}

            {isLoadingConfirmations && (
              <Text style={styles.requestMuted}>
                {t.integrationLoading}
              </Text>
            )}

            {!isLoadingConfirmations && receiptCorrections.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.requestSectionTitle}>
                  Receipt Correction History
                </Text>
                {receiptCorrections.map(corr => (
                  <View key={String(corr.id)} style={styles.orderItemRow}>
                    <Text style={styles.requestTitle}>
                      Correction #{corr.correction_number} · {corr.verified_by ? 'Verified' : 'Pending Verification'}
                    </Text>
                    <Text style={styles.requestMuted}>
                      Accepted: {corr.corrected_accepted_quantity} · Rejected: {corr.corrected_rejected_quantity}
                    </Text>
                    <Text style={styles.requestMuted}>
                      {corr.correction_reason}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : (
          <Text style={styles.requestMuted}>
            {t.deliveryUi21}
          </Text>
        )}

        {isConfirmed ? (
          <>
            <View style={styles.requestInfoBox}>
              <Text style={styles.requestTitle}>
                ✓ Delivery Receipt Confirmed
              </Text>
              <Text style={styles.requestMuted}>
                Receipt #{confirmedReceipt?.id ?? delivery?.id} recorded for Purchasing Officer invoice eligibility review.
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.requestPrimary,
                !delivery && { opacity: 0.5 },
              ]}
              disabled={!delivery}
              onPress={() => {
                if (!delivery) return;
                setIssueType('Missing Products');
                setIssueSelectedProducts([]);
                setIssueDescription('');
                setScreen('reportDeliveryIssue');
              }}
            >
              <Text style={styles.requestPrimaryText}>
                {t.deliveryUi13}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={[
              styles.requestPrimary,
              !delivery && { opacity: 0.5 },
            ]}
            disabled={!delivery}
            onPress={() => {
              if (!delivery) return;
              setScreen('confirmDelivery');
            }}
          >
            <Text style={styles.requestPrimaryText}>
              {t.deliveryUi22}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.confirmationBackButton}
          onPress={() => setScreen('paymentInformation')}
        >
          <Text style={styles.confirmationBackText}>
            {t.deliveryUi23}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.confirmationBackButton}
          onPress={() => setScreen('myDeliveries')}
        >
          <Text style={styles.confirmationBackText}>
            {t.deliveryUi24}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}