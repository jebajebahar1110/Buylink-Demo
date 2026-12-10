import { translations } from '../../localization/translations';
import React, { useState } from 'react';
import {
  SafeAreaView,
  StatusBar,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';

type Cycle = { id: number; name: string; startDate: string; endDate: string; fullDate: string; active: boolean; status?: string };

type Props = {
  t: typeof translations.en;
  styles: any;
  purchasingCycleList: Cycle[];
  onBack: () => void;
  onSelectCycle: (id: number) => void;
  bottomNavigation: React.ReactNode;
  onRefresh?: () => void;
  isLoading?: boolean;
  loadError?: string | null;
};

export default function PurchasingCyclesScreen({
  t,
  styles,
  purchasingCycleList,
  onBack,
  onSelectCycle,
  bottomNavigation,
  onRefresh,
  isLoading,
  loadError,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'CLOSED' | 'CONSOLIDATED'>('ALL');

  const query = search.trim().toLowerCase();
  const visibleCycles = purchasingCycleList.filter(cycle => {
    const matchesSearch = !query || `${cycle.name} ${cycle.fullDate}`.toLowerCase().includes(query);
    const status = String(cycle.status || (cycle.active ? 'OPEN' : 'CLOSED')).toUpperCase();
    const matchesStatus = statusFilter === 'ALL' || status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.cycleHeader}>
        <TouchableOpacity style={styles.cycleBackButton} onPress={() => onBack()}>
          <Text style={styles.cycleBackArrow}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.cycleHeaderTitle}>{t.pur085}</Text>

        {onRefresh ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t.refreshLabel}
            onPress={onRefresh}
            disabled={!!isLoading}
            style={{ minWidth: 35, paddingHorizontal: 8, paddingVertical: 6, opacity: isLoading ? 0.6 : 1 }}
          >
            <Text style={styles.requestLink}>↻ {t.refreshLabel}</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 35 }} />
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.cycleScroll}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!isLoading} onRefresh={onRefresh} /> : undefined}
      >
        <View style={{ marginBottom: 12 }}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search purchasing cycles..."
            placeholderTextColor="#8BA0AE"
            style={[styles.reviewNotesInput, { minHeight: 42, marginBottom: 8 }]}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(['ALL', 'OPEN', 'CLOSED', 'CONSOLIDATED'] as const).map(status => (
              <TouchableOpacity
                key={status}
                onPress={() => setStatusFilter(status)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 14,
                  backgroundColor: statusFilter === status ? '#078C96' : '#E7EEF4',
                }}
              >
                <Text style={{ color: statusFilter === status ? '#FFFFFF' : '#32485B', fontSize: 12, fontWeight: '600' }}>
                  {status === 'ALL' ? 'All' : status}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {loadError ? (
          <View style={[styles.requestCard, { borderColor: '#D92D20', borderWidth: 1 }]}>
            <Text style={[styles.requestTitle, { color: '#B42318' }]}>Unable to load cycles</Text>
            <Text style={styles.requestMuted}>{loadError}</Text>
            {onRefresh && (
              <TouchableOpacity
                style={[styles.requestPrimary, { marginTop: 10 }, isLoading && { opacity: 0.6 }]}
                onPress={onRefresh}
                disabled={!!isLoading}
              >
                <Text style={styles.requestPrimaryText}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        {isLoading && purchasingCycleList.length === 0 && (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#078C96" />
          </View>
        )}

        {!isLoading && !loadError && visibleCycles.length === 0 && (
          <Text style={{ textAlign: 'center', marginTop: 28, color: '#60758A' }}>{t.pur087}</Text>
        )}

        {visibleCycles.map(cycle => (
          <TouchableOpacity
            key={cycle.id}
            style={[styles.cycleCard, cycle.active && styles.activeCycleCard]}
            onPress={() => onSelectCycle(cycle.id)}
          >
            <View style={styles.cycleCalendar}>
              <Text style={styles.cycleCalendarIcon}>▦</Text>
            </View>

            <View style={styles.cycleCardContent}>
              <View style={styles.cycleTitleRow}>
                <Text style={styles.cycleName}>{cycle.name}</Text>

                <View
                  style={[
                    styles.cycleActiveBadge,
                    { backgroundColor: cycle.active ? '#12B76A' : '#71869A' },
                  ]}
                >
                  <Text style={styles.cycleActiveBadgeText}>
                    {cycle.status || (cycle.active ? 'OPEN' : 'CLOSED')}
                  </Text>
                </View>
              </View>

              <Text style={styles.cycleDate}>{cycle.fullDate}</Text>
            </View>

            <Text style={styles.cycleArrow}>›</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {bottomNavigation}
    </SafeAreaView>
  );
}
