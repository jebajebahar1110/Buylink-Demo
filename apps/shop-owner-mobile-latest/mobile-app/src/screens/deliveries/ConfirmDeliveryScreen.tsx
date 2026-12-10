import { translations } from '../../localization/translations';
import type { Screen } from '../../types/navigation';
import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity, TextInput, Alert } from 'react-native';

export type DeliveryItemQuantityInput = {
  accepted: number;
  rejected: number;
  damaged: number;
};

const THREE_DP_PATTERN = /^\d{1,9}(?:\.\d{1,3})?$/;

function parseThousandths(value: unknown): bigint | null {
  const text = String(value ?? '').trim();
  const match = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(text);
  if (!match) return null;
  return BigInt(match[1]) * 1000n + BigInt((match[2] ?? '').padEnd(3, '0'));
}

function formatThousandths(value: bigint): string {
  const whole = (value / 1000n).toString();
  const frac = (value % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

type ConfirmedReceiptSummary = {
  id?: number | string;
  received_at?: string;
  items?: {
    id: number | string;
    delivery_batch_item_id: number | string;
    quantity_accepted: string | number;
    quantity_rejected: string | number;
    quantity_damaged: string | number;
    quantity_missing: string | number;
  }[];
} | null;

type Props = {
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: (title: string, back: Screen) => React.ReactNode;
  renderBottomNavigation: (screen: 'dashboard' | 'products' | 'purchasingCycles' | 'myPurchaseOrders' | 'profile') => React.ReactNode;
  demoDeliveries: any[];
  setSelectedDeliveryId: (value: string) => void;
  setScreen: (value: any) => void;
  selectedDeliveryId: string;
  confirmedDeliveryIds: string[];
  issueType: 'Missing Products' | 'Damaged Products';
  setIssueType: (value: 'Missing Products' | 'Damaged Products') => void;
  issueSelectedProducts: string[];
  setIssueSelectedProducts: React.Dispatch<React.SetStateAction<string[]>>;
  issueDescription: string;
  setIssueDescription: (value: string) => void;
  setDeliveryIssueReports: React.Dispatch<React.SetStateAction<any[]>>;
  setSelectedDeliveryIssueId: (value: string) => void;
  selectedDeliveryIssueId: string;
  deliveryIssueReports: any[];
  confirmedReceipt?: ConfirmedReceiptSummary;
  onConfirmReceipt?: (
    deliveryId: string,
    itemQuantities?: Record<string, DeliveryItemQuantityInput>
  ) => Promise<void> | void;
  isConfirming?: boolean;
};

export default function ConfirmDeliveryScreen({t, styles, renderFlowHeader, renderBottomNavigation, demoDeliveries, setScreen, selectedDeliveryId, confirmedDeliveryIds, setIssueType, setIssueSelectedProducts, setIssueDescription, confirmedReceipt = null, onConfirmReceipt, isConfirming}: Props) {
  const delivery = demoDeliveries.find(item => item.id === selectedDeliveryId);
  const confirmed = confirmedDeliveryIds.includes(selectedDeliveryId);

  const [quantities, setQuantities] = useState<
    Record<string, { accepted: string; rejected: string; damaged: string }>
  >({});

  useEffect(() => {
    if (!delivery?.items) return;
    let active = true;
    const initial: Record<string, { accepted: string; rejected: string; damaged: string }> = {};
    delivery.items.forEach((item: any) => {
      const key = String(item.batchItemId ?? item.product);
      initial[key] = {
        accepted: String(item.quantity ?? 0),
        rejected: '0',
        damaged: '0',
      };
    });
    Promise.resolve().then(() => {
      if (active) setQuantities(initial);
    });
    return () => { active = false; };
  }, [delivery?.id, delivery?.items]);

  const updateItemField = (
    key: string,
    field: 'accepted' | 'rejected' | 'damaged',
    value: string
  ) => {
    setQuantities(prev => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? { accepted: '0', rejected: '0', damaged: '0' }),
        [field]: value.replace(/[^0-9.]/g, ''),
      },
    }));
  };

  const handleConfirmPress = () => {
    if (!onConfirmReceipt || !delivery) {
      Alert.alert(t.deliveryUi10, t.deliveryUi11);
      return;
    }

    const parsed: Record<string, DeliveryItemQuantityInput> = {};
    for (const item of delivery.items ?? []) {
      const key = String(item.batchItemId ?? item.product);
      const entry = quantities[key] ?? {
        accepted: String(item.quantity ?? 0),
        rejected: '0',
        damaged: '0',
      };
      const acceptedText = entry.accepted.trim();
      const rejectedText = entry.rejected.trim();
      const damagedText = entry.damaged.trim();

      if (
        !THREE_DP_PATTERN.test(acceptedText) ||
        !THREE_DP_PATTERN.test(rejectedText) ||
        !THREE_DP_PATTERN.test(damagedText)
      ) {
        Alert.alert(
          'Invalid Quantities',
          `Quantities for ${item.product} must be non-negative numbers with at most 3 decimal places.`
        );
        return;
      }

      const acceptedT = parseThousandths(acceptedText);
      const rejectedT = parseThousandths(rejectedText);
      const damagedT = parseThousandths(damagedText);
      const dispatchedT = parseThousandths(item.quantity ?? 0);

      if (acceptedT === null || rejectedT === null || damagedT === null) {
        Alert.alert('Invalid Quantities', `Quantities for ${item.product} must be non-negative numbers.`);
        return;
      }
      if (damagedT > rejectedT) {
        Alert.alert('Invalid Quantities', `Damaged quantity for ${item.product} cannot exceed rejected quantity.`);
        return;
      }
      if (dispatchedT === null || acceptedT + rejectedT > dispatchedT) {
        Alert.alert(
          'Invalid Quantities',
          `Accepted + Rejected (${formatThousandths(acceptedT + rejectedT)}) for ${item.product} cannot exceed dispatched quantity (${item.quantity ?? 0}).`
        );
        return;
      }
      parsed[key] = {
        accepted: Number(acceptedText),
        rejected: Number(rejectedText),
        damaged: Number(damagedText),
      };
    }

    onConfirmReceipt(delivery.id, parsed);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.deliveryUi1, 'deliveryDetails')}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
        <View style={styles.deliveryHero}>
          <Text style={styles.deliveryHeroIcon}>✓</Text>
          <Text style={styles.deliveryHeroTitle}>{confirmed ? 'Delivery Receipt Confirmed' : t.deliveryUi3}</Text>
          <Text style={styles.deliveryHeroSubtitle}>{t.deliveryUi4}</Text>
        </View>
        <View style={styles.requestInfoBox}>
          <Text style={styles.requestTitle}>{t.deliveryUi6} {delivery?.id ?? t.deliveryUi5}</Text>
          <Text style={styles.requestMuted}>{t.deliveryUi7} {delivery?.orderId ?? t.deliveryUi5}</Text>
          <Text style={styles.requestMuted}>{t.deliveryUi8} {delivery?.supplier ?? t.deliveryUi5}</Text>
          <Text style={styles.requestMuted}>
            {confirmed
              ? 'This delivery receipt has already been confirmed and cannot be submitted again.'
              : 'Verify received, rejected, and damaged quantities before confirming receipt.'}
          </Text>
        </View>

        {confirmed && delivery?.items?.length > 0 && confirmedReceipt?.items?.length ? (
          <View style={styles.requestCard}>
            <Text style={styles.requestSectionTitle}>Recorded Receipt Quantities</Text>
            {delivery.items.map((item: any) => {
              const key = String(item.batchItemId ?? item.product);
              const unitSuffix = item.unitCode ? ` ${item.unitCode}` : '';
              const receiptLine = confirmedReceipt.items?.find(
                ri => item.batchItemId !== undefined && String(ri.delivery_batch_item_id) === String(item.batchItemId)
              );
              return (
                <View
                  key={key}
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTopWidth: 1,
                    borderTopColor: '#E2E8F0',
                  }}
                >
                  <Text style={styles.requestTitle}>{item.product}</Text>
                  <Text style={styles.requestMuted}>Dispatched: {item.quantity}{unitSuffix}</Text>
                  {receiptLine ? (
                    <Text style={styles.requestMuted}>
                      Accepted: {receiptLine.quantity_accepted}{unitSuffix} · Rejected: {receiptLine.quantity_rejected}{unitSuffix} · Damaged: {receiptLine.quantity_damaged}{unitSuffix} · Missing: {receiptLine.quantity_missing}{unitSuffix}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {!confirmed && delivery?.items?.length > 0 && (
          <View style={styles.requestCard}>
            <Text style={styles.requestSectionTitle}>Verify Received Quantities</Text>
            {delivery.items.map((item: any) => {
              const key = String(item.batchItemId ?? item.product);
              const q = quantities[key] ?? {
                accepted: String(item.quantity ?? 0),
                rejected: '0',
                damaged: '0',
              };
              const unitSuffix = item.unitCode ? ` ${item.unitCode}` : '';
              const dispatchedT = parseThousandths(item.quantity ?? 0);
              const accT = parseThousandths(q.accepted);
              const rejT = parseThousandths(q.rejected);
              const missingLabel =
                dispatchedT !== null && accT !== null && rejT !== null
                  ? accT + rejT <= dispatchedT
                    ? `Missing: ${formatThousandths(dispatchedT - accT - rejT)}${unitSuffix}`
                    : 'Missing: Exceeds dispatched'
                  : 'Missing: —';
              return (
                <View
                  key={key}
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTopWidth: 1,
                    borderTopColor: '#E2E8F0',
                  }}
                >
                  <Text style={styles.requestTitle}>{item.product}</Text>
                  <Text style={styles.requestMuted}>Dispatched: {item.quantity}{unitSuffix}</Text>
                  <Text style={styles.requestMuted}>{missingLabel}</Text>
                  <View style={[styles.requestRow, { gap: 8, marginTop: 6 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.requestMuted}>Accepted</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={q.accepted}
                        onChangeText={val => updateItemField(key, 'accepted', val)}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.requestMuted}>Rejected</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={q.rejected}
                        onChangeText={val => updateItemField(key, 'rejected', val)}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.requestMuted}>Damaged</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={q.damaged}
                        onChangeText={val => updateItemField(key, 'damaged', val)}
                      />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <TouchableOpacity style={[styles.requestPrimary, (confirmed || isConfirming) && { opacity: 0.6 }]}
          disabled={confirmed || !delivery || isConfirming}
          onPress={handleConfirmPress}
        >
          <Text style={styles.requestPrimaryText}>
            {isConfirming ? 'Confirming...' : (confirmed ? 'Receipt Already Confirmed' : t.deliveryUi12)}
          </Text>
        </TouchableOpacity>
        {confirmed && (
          <TouchableOpacity style={styles.deliveryOutlineButton} onPress={() => {
            setIssueType('Missing Products'); setIssueSelectedProducts([]); setIssueDescription('');
            setScreen('reportDeliveryIssue');
          }}>
            <Text style={styles.deliveryOutlineText}>{t.deliveryUi13}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.deliveryOutlineButton} onPress={() => setScreen('paymentInformation')}>
          <Text style={styles.deliveryOutlineText}>{t.deliveryUi14}</Text>
        </TouchableOpacity>
      </ScrollView>
      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}
