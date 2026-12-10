import { translations } from '../../localization/translations';
import React from 'react';
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import Header from '../../components/Header';
import type { PurchaseRequest } from './RequestDetailsScreen';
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
  onMoqStatus: () => void;
  bottomNavigation: React.ReactNode;
};

export default function ConsolidatedDemandScreen({
  t,
  styles,
  myRequests,
  selectedRequestRef,
  consolidationRuns = [],
  isLoadingConsolidation = false,
  consolidationError = null,
  onBack,
  onMoqStatus,
  bottomNavigation,
}: Props) {
    const request = myRequests.find(item => item.reference === selectedRequestRef);
    const latestRun = consolidationRuns[0];
    const consolidatedItems = latestRun?.items || [];

    return (
      <SafeAreaView style={styles.safeArea}>
        <Header title={t.pur109} onBack={onBack} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
          <View style={styles.requestInfoBox}>
            <Text style={styles.requestTitle}>
              {latestRun
                ? `Association Consolidation Run #${latestRun.run_number} (${latestRun.status})`
                : t.pur103}
            </Text>
            <Text style={styles.requestMuted}>
              {latestRun
                ? 'Association-wide consolidated demand is shown separately from your shop contribution below.'
                : 'Association-wide consolidation has not been completed for this cycle yet.'}
            </Text>
          </View>

          <Text style={styles.requestSectionTitle}>Association Consolidated Totals</Text>
          {isLoadingConsolidation ? (
            <ActivityIndicator size="small" color="#1B4D3E" style={{ marginVertical: 12 }} />
          ) : consolidationError ? (
            <View style={styles.requestCard}>
              <Text style={styles.requestMuted}>{consolidationError}</Text>
            </View>
          ) : consolidatedItems.length > 0 ? (
            consolidatedItems.map(item => {
              const unitLabel = item.product?.unit?.abbreviation || item.product?.unit?.unit_code || 'units';
              return (
              <View key={item.id} style={styles.requestCard}>
                <View style={styles.requestRow}>
                  <Text style={styles.requestTitle}>
                    {item.product?.product_name || `Product #${item.product_id}`}
                  </Text>
                  <Text style={styles.requestStatus}>{item.status}</Text>
                </View>
                <Text style={styles.requestMuted}>
                  Total Requested: {item.total_requested_quantity} {unitLabel} | Eligible: {item.eligible_quantity} {unitLabel}
                </Text>
                {Number(item.rejected_quantity) > 0 && (
                  <Text style={styles.requestMuted}>
                    Rejected: {item.rejected_quantity} {unitLabel}
                  </Text>
                )}
              </View>
              );
            })
          ) : (
            <View style={styles.requestCard}>
              <Text style={styles.requestMuted}>
                No association-wide consolidation records available yet for this cycle.
              </Text>
            </View>
          )}

          <Text style={styles.requestSectionTitle}>Your Shop Contribution</Text>
          {request ? request.items.map(item => (
            <View key={item.id} style={styles.requestCard}>
              <View style={styles.requestRow}>
                <Text style={styles.requestTitle}>{item.name}</Text>
                <Text style={styles.requestAmount}>{item.quantity} {item.unitCode || 'units'}</Text>
              </View>
              <Text style={styles.requestMuted}>
                Shop Request: {request.reference} ({request.status})
              </Text>
            </View>
          )) : <Text style={styles.requestMuted}>{t.pur107}</Text>}

          <TouchableOpacity style={styles.requestPrimary} onPress={onMoqStatus}>
            <Text style={styles.requestPrimaryText}>{t.pur108}</Text>
          </TouchableOpacity>
        </ScrollView>
        {bottomNavigation}
      </SafeAreaView>
    );
}
