import { translations } from '../../localization/translations';
import type { Screen } from '../../types/navigation';
import React, { useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity, TextInput, Alert } from 'react-native';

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

type DeliveryItem = {
  batchItemId?: string | number;
  product: string;
  quantity: number;
  unitCode?: string;
};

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
  renderBottomNavigation: (screen: 'dashboard' | 'products' | 'purchasingCycles' | 'profile') => React.ReactNode;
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
  onSubmitCorrection?: (
    deliveryId: string,
    payload: {
      batchItemId: string;
      correctedAccepted: number;
      correctedRejected: number;
      reason: string;
    }
  ) => Promise<void>;
  isSubmittingCorrection?: boolean;
};

export default function ReportDeliveryIssueScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  demoDeliveries,
  selectedDeliveryId,
  issueType,
  setIssueType,
  issueSelectedProducts,
  setIssueSelectedProducts,
  issueDescription,
  setIssueDescription,
  confirmedReceipt = null,
  onSubmitCorrection,
  isSubmittingCorrection = false,
}: Props) {
  const [correctedAccepted, setCorrectedAccepted] = useState('');
  const [correctedRejected, setCorrectedRejected] = useState('');

  const delivery = demoDeliveries.find(item => item.id === selectedDeliveryId);

  const handleSubmit = async () => {
    if (!delivery) {
      Alert.alert(t.deliveryUi15, t.deliveryUi21);
      return;
    }

    if (issueSelectedProducts.length === 0) {
      Alert.alert(t.deliveryUi48, t.deliveryUi49);
      return;
    }

    const selectedItem = delivery.items.find(
      (item: DeliveryItem) =>
        item.batchItemId != null && String(item.batchItemId) === issueSelectedProducts[0]
    );
    if (!selectedItem) {
      Alert.alert(t.deliveryUi48, t.deliveryUi49);
      return;
    }

    const acceptedText = correctedAccepted.trim();
    const rejectedText = correctedRejected.trim();
    if (!THREE_DP_PATTERN.test(acceptedText) || !THREE_DP_PATTERN.test(rejectedText)) {
      Alert.alert(
        'Invalid Quantities',
        'Please enter valid non-negative corrected accepted and rejected quantities with at most 3 decimal places.'
      );
      return;
    }

    const accT = parseThousandths(acceptedText);
    const rejT = parseThousandths(rejectedText);
    const expectedT = parseThousandths(selectedItem.quantity ?? 0);

    if (accT === null || rejT === null) {
      Alert.alert(
        'Invalid Quantities',
        'Please enter valid non-negative corrected accepted and rejected quantities.'
      );
      return;
    }

    if (expectedT === null || accT + rejT > expectedT) {
      Alert.alert(
        'Quantity Exceeds Dispatched',
        `Corrected Accepted + Rejected (${formatThousandths(accT + rejT)}) cannot exceed dispatched quantity (${selectedItem.quantity ?? 0}).`
      );
      return;
    }

    if (issueDescription.trim().length < 10) {
      Alert.alert(t.deliveryUi50, t.deliveryUi51);
      return;
    }

    if (!onSubmitCorrection) {
      Alert.alert(t.deliveryUi10, 'Correction submission handler is unavailable.');
      return;
    }

    await onSubmitCorrection(delivery.id, {
      batchItemId: String(selectedItem.batchItemId),
      correctedAccepted: Number(acceptedText),
      correctedRejected: Number(rejectedText),
      reason: `[${issueType}] ${issueDescription.trim()}`,
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.deliveryUi41, 'deliveryDetails')}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
        <View style={styles.requestRow}>
          {(['Missing Products', 'Damaged Products'] as const).map(type => (
            <TouchableOpacity key={type} style={[styles.deliveryTypeButton, issueType === type && styles.deliveryTypeActive]}
              onPress={() => setIssueType(type)}>
              <Text style={[styles.deliveryTypeText, issueType === type && { color: '#FFFFFF' }]}>{type === 'Missing Products' ? t.deliveryUi54 : t.deliveryUi55}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.requestSectionTitle}>{t.deliveryUi42}</Text>
        {delivery?.items.map((item: DeliveryItem) => {
          if (item.batchItemId == null) return null;
          const id = String(item.batchItemId);
          const checked = issueSelectedProducts.includes(id);
          const unitLabel = item.unitCode || t.deliveryUi20;
          const receiptLine = confirmedReceipt?.items?.find(
            ri => String(ri.delivery_batch_item_id) === id
          );
          return (
            <TouchableOpacity key={id} style={styles.requestCard} onPress={() => setIssueSelectedProducts(checked ? [] : [id])}>
              <View style={styles.requestRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.requestTitle}>{item.product}</Text>
                  <Text style={styles.requestMuted}>{t.deliveryUi43} {item.quantity} {unitLabel}</Text>
                  <Text style={styles.requestMuted}>
                    {receiptLine
                      ? `Recorded (${unitLabel}) — Accepted: ${receiptLine.quantity_accepted} · Rejected: ${receiptLine.quantity_rejected} · Damaged: ${receiptLine.quantity_damaged} · Missing: ${receiptLine.quantity_missing}`
                      : t.deliveryUi44}
                  </Text>
                </View>
                <Text style={styles.deliveryCheck}>{checked ? '☑' : '☐'}</Text>
              </View>
            </TouchableOpacity>
          );
        })}

        <Text style={styles.requestSectionTitle}>Corrected Quantities</Text>
        <View style={[styles.requestRow, { gap: 8 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.requestMuted}>Corrected Accepted *</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder="e.g. 8"
              placeholderTextColor="#71869A"
              value={correctedAccepted}
              onChangeText={val => setCorrectedAccepted(val.replace(/[^0-9.]/g, ''))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.requestMuted}>Corrected Rejected *</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder="e.g. 2"
              placeholderTextColor="#71869A"
              value={correctedRejected}
              onChangeText={val => setCorrectedRejected(val.replace(/[^0-9.]/g, ''))}
            />
          </View>
        </View>

        <Text style={styles.requestSectionTitle}>{t.deliveryUi45}</Text>
        <TextInput multiline textAlignVertical="top" maxLength={500}
          style={styles.deliveryDescription} placeholder={t.deliveryUi46}
          placeholderTextColor="#71869A" value={issueDescription} onChangeText={setIssueDescription} />
        <Text style={styles.requestMuted}>{issueDescription.length}/500 {t.deliveryUi47}</Text>

        <TouchableOpacity
          style={[styles.requestPrimary, isSubmittingCorrection && { opacity: 0.6 }]}
          disabled={isSubmittingCorrection}
          onPress={handleSubmit}
        >
          <Text style={styles.requestPrimaryText}>
            {isSubmittingCorrection ? 'Submitting Correction...' : t.deliveryUi53}
          </Text>
        </TouchableOpacity>
      </ScrollView>
      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}
