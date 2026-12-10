import { translations } from '../../localization/translations';
import React from 'react';
import { SafeAreaView, StatusBar, View, Text, TouchableOpacity, ScrollView } from 'react-native';

type Cycle = { id: number; name: string; startDate: string; endDate: string; fullDate: string; active: boolean; status?: string };

type ExistingCycleRequest = {
  reference: string;
  cycleId: number;
  status: string;
  createdAt: string;
};

type Props = {
  t: typeof translations.en;
  styles: any;
  purchasingCycleList: Cycle[];
  selectedCycle: number;
  existingRequest?: ExistingCycleRequest | null;
  onOpenExistingRequest?: (reference: string) => void;
  onBack: () => void;
  onViewProducts: () => void;
  bottomNavigation: React.ReactNode;
};
export default function CycleDetailsScreen({ t, styles, purchasingCycleList, selectedCycle, existingRequest, onOpenExistingRequest, onBack, onViewProducts, bottomNavigation }: Props) {
const C = { teal: '#078C96' };

  const cycle = purchasingCycleList.find(item => item.id === selectedCycle);
  if (!cycle) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Text style={{ textAlign: 'center', marginTop: 30 }}>{t.pur022}</Text>
        <TouchableOpacity onPress={() => onBack()}>
          <Text style={{ textAlign: 'center', color: C.teal, marginTop: 12 }}>{t.pur023}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const cycleStatus = cycle.status || (cycle.active ? 'OPEN' : 'CLOSED');
  const canCreateRequest = cycle.active && (!existingRequest || existingRequest.status === 'Draft');

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.cycleHeader}>
        <TouchableOpacity style={styles.cycleBackButton} onPress={() => onBack()}>
          <Text style={styles.cycleBackArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.cycleHeaderTitle}>{t.pur024}</Text>
        <View style={{ width: 35 }} />
      </View>
      <ScrollView contentContainerStyle={styles.cycleDetailsScroll} showsVerticalScrollIndicator={false}>
        <View style={styles.cycleDetailsCard}>
          <Text style={styles.cycleDetailsTitle}>{cycle.name}</Text>
          <View style={[styles.cycleActiveBadge, { alignSelf: 'flex-start', marginLeft: 0, marginTop: 10, backgroundColor: cycle.active ? '#12B76A' : '#71869A' }]}>
            <Text style={styles.cycleActiveBadgeText}>{cycleStatus}</Text>
          </View>
          <View style={styles.cycleDetailsDivider} />
          <Text style={styles.cycleDetailsLabel}>{t.pur025}</Text>
          <Text style={styles.cycleDetailsValue}>{cycle.startDate}</Text>
          <Text style={styles.cycleDetailsLabel}>{t.pur026}</Text>
          <Text style={styles.cycleDetailsValue}>{cycle.endDate}</Text>
        </View>

        {existingRequest && (
          <View style={styles.requestInfoBox}>
            <Text style={styles.requestTitle}>
              Existing Request: {existingRequest.reference} ({existingRequest.status})
            </Text>
            <Text style={styles.requestMuted}>
              Submitted: {existingRequest.createdAt}. Duplicate requests are not permitted for this cycle.
            </Text>
            {onOpenExistingRequest && (
              <TouchableOpacity
                style={[styles.backDashboardButton, { marginTop: 12 }]}
                onPress={() => onOpenExistingRequest(existingRequest.reference)}
              >
                <Text style={styles.backDashboardButtonText}>View Existing Request</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {!existingRequest && !cycle.active && (
          <View style={styles.requestInfoBox}>
            <Text style={styles.requestTitle}>Cycle {cycleStatus}</Text>
            <Text style={styles.requestMuted}>
              New purchase requests can only be submitted when a purchasing cycle is OPEN.
            </Text>
          </View>
        )}

        {canCreateRequest && (
          <TouchableOpacity style={styles.backDashboardButton} onPress={() => onViewProducts()}>
            <Text style={styles.backDashboardButtonText}>{t.pur027}</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
      {bottomNavigation}
    </SafeAreaView>
  );
}
