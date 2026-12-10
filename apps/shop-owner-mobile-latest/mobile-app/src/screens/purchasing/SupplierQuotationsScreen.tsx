import { translations } from '../../localization/translations';
import React from 'react';
import {
  SafeAreaView,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
} from 'react-native';

type Quotation = {
  id: string;
  supplier: string;
  product: string;
  unitPrice: number;
  unit: string;
  validity: string;
  status: string;
};

type Props = {
  t: typeof translations.en;
  styles: any;
  quotations: Quotation[];
  renderFlowHeader: (title: string, back: any) => React.ReactNode;
  renderBottomNavigation: (screen: any) => React.ReactNode;
  onOpenQuotation: (id: string) => void;
  onMyQuestions: () => void;
};

export default function SupplierQuotationsScreen({
  t,
  styles,
  quotations: demoQuotations,
  renderFlowHeader,
  renderBottomNavigation,
  onOpenQuotation,
  onMyQuestions,
}: Props) {
  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.pur006, 'moqStatus')}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
      >
        <View style={styles.requestInfoBox}>
          <Text style={styles.requestTitle}>
            {t.pur006}
          </Text>

          {demoQuotations.length === 0 && (
            <Text style={styles.requestMuted}>
              Supplier RFQ quotations are managed by the Association Purchasing Officer and are not available to Shop Owner accounts. Negotiated unit prices appear on your issued Purchase Orders.
            </Text>
          )}
        </View>

        {demoQuotations.map(quotation => (
          <TouchableOpacity
            key={quotation.id}
            style={styles.requestCard}
            onPress={() => onOpenQuotation(quotation.id)}
          >
            <View style={styles.requestRow}>
              <Text style={styles.requestTitle}>
                {quotation.supplier}
              </Text>

              <Text style={styles.requestStatusPending}>
                {t.pur008}
              </Text>
            </View>

            <Text style={styles.requestMuted}>
              {quotation.id} · {quotation.product}
            </Text>

            <Text style={styles.requestAmount}>
              Rs. {quotation.unitPrice} / {quotation.unit}
            </Text>

            <Text style={styles.requestLink}>
              {t.pur009}
            </Text>
          </TouchableOpacity>
        ))}

        <TouchableOpacity
          style={styles.requestPrimary}
          onPress={() => onMyQuestions()}
        >
          <Text style={styles.requestPrimaryText}>
            {t.pur010}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}