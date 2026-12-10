import { translations } from '../../localization/translations';
import React from 'react';
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import Header from '../../components/Header';
import type { PurchaseRequest } from './MyRequestsScreen';
import type { BackendConsolidationRun } from '../../types/purchasing';

type Props = {
  t: typeof translations.en;
  styles: any;
  myRequests: PurchaseRequest[];
  selectedRequestRef: string;
  consolidationRuns?: BackendConsolidationRun[];
  isLoadingConsolidation?: boolean;
  consolidationError?: string | null;
  onBack: () => void;
  onQuotations?: () => void;
  onMyRequests: () => void;
  bottomNavigation: React.ReactNode;
};

export default function MoqStatusScreen({
  t,
  styles,
  consolidationRuns = [],
  isLoadingConsolidation = false,
  consolidationError = null,
  onBack,
  onMyRequests,
  bottomNavigation,
}: Props) {
  const latestRun = consolidationRuns[0];
  const itemsWithMoq = (latestRun?.items || []).filter(
    item => Array.isArray(item.moqEvaluations) && item.moqEvaluations.length > 0
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title={t.pur102} onBack={onBack} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
        <View style={styles.requestInfoBox}>
          <Text style={styles.requestTitle}>{t.pur095}</Text>
          <Text style={styles.requestMuted}>
            {latestRun
              ? `Showing collective MOQ evaluations from Consolidation Run #${latestRun.run_number} (${latestRun.status}). Supplier RFQ and quotation selection are managed by the Association Purchasing Officer.`
              : t.pur096}
          </Text>
        </View>

        {isLoadingConsolidation ? (
          <ActivityIndicator size="small" color="#1B4D3E" style={{ marginVertical: 12 }} />
        ) : consolidationError ? (
          <View style={styles.requestCard}>
            <Text style={styles.requestMuted}>{consolidationError}</Text>
          </View>
        ) : itemsWithMoq.length > 0 ? (
          itemsWithMoq.map(item =>
            (item.moqEvaluations || []).map(ev => {
              const meets = String(ev.evaluation_result).toUpperCase() === 'MEETS_MOQ';
              const unitPrice = ev.supplierAvailability?.indicative_unit_price;
              const currency = ev.supplierAvailability?.currency_code || 'LKR';
              return (
                <View key={`${item.id}-${ev.id}`} style={styles.requestCard}>
                  <View style={styles.requestRow}>
                    <Text style={styles.requestTitle}>
                      {item.product?.product_name || `Product #${item.product_id}`}
                    </Text>
                    <Text style={meets ? styles.requestStatus : styles.requestStatusPending}>
                      {ev.evaluation_result}
                    </Text>
                  </View>
                  <Text style={styles.requestMuted}>
                    Collective Demand: {ev.evaluated_demand_quantity} | Required MOQ: {ev.applicable_moq}
                  </Text>
                  {unitPrice != null && (
                    <Text style={styles.requestMuted}>
                      Indicative Unit Price: {currency} {Number(unitPrice).toLocaleString()}
                    </Text>
                  )}
                </View>
              );
            })
          )
        ) : (
          <View style={styles.requestCard}>
            <Text style={styles.requestMuted}>
              MOQ evaluation has not been completed for this cycle yet.
            </Text>
          </View>
        )}

        <TouchableOpacity style={styles.requestPrimary} onPress={onMyRequests}>
          <Text style={styles.requestPrimaryText}>{t.pur101}</Text>
        </TouchableOpacity>
      </ScrollView>
      {bottomNavigation}
    </SafeAreaView>
  );
}
