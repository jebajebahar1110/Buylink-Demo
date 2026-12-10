import { translations } from '../../localization/translations';
import React from 'react';
import { RefreshControl, SafeAreaView, ScrollView, TouchableOpacity, Text, View } from 'react-native';
import { ActiveFilterChips, EmptyResultsReset } from '../../components/SearchFilterControls';

type Notification = { id: string; category: 'Purchasing' | 'Delivery' | 'System'; title: string; summary: string; message: string; date: string; orderId?: string };
type Props = {
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: (title: string, back: any) => React.ReactNode;
  renderBottomNavigation: (active: 'dashboard' | 'products' | 'purchasingCycles' | 'myPurchaseOrders' | 'profile') => React.ReactNode;
  setScreen: (screen: any) => void;
  sampleNotifications: Notification[];
  notificationFilter: 'All' | Notification['category'];
  setNotificationFilter: (value: 'All' | Notification['category']) => void;
  setSelectedNotificationId: (id: string) => void;
  readNotificationIds: string[];
  loading: boolean;
  loadError: boolean;
  onRetry: () => void;
  onRefresh?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
};
export default function NotificationsScreen({t, styles, renderFlowHeader, renderBottomNavigation, setScreen, sampleNotifications, notificationFilter, setNotificationFilter, setSelectedNotificationId, readNotificationIds, loading, loadError, onRetry, onRefresh, onPrevious, onNext}: Props) {
  const canShowResults = !loading && !loadError;
  const filterLabels = {
    All: t.notificationAll,
    Purchasing: t.notificationPurchasing,
    Delivery: t.notificationDelivery,
    System: t.notificationSystem,
  };
  const resetFilter = () => setNotificationFilter('All');
  const handleRefresh = () => {
    resetFilter();
    if (onRefresh) onRefresh();
    else onRetry();
  };
  const renderNotifications = () => (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.notificationTitle, 'dashboard')}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={handleRefresh} />}
      >
        {loading && <Text style={styles.requestMuted}>Loading notifications…</Text>}
        {loadError && !loading && (
          <TouchableOpacity accessibilityRole="button" onPress={onRetry}>
            <Text style={styles.requestLink}>Unable to load notifications. Retry</Text>
          </TouchableOpacity>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 4 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t.refreshLabel}
            onPress={handleRefresh}
          >
            <Text style={styles.requestLink}>↻ {t.refreshLabel}</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 15 }}>
          {(['All', 'Purchasing', 'Delivery', 'System'] as const).map(filter => {
           const count = sampleNotifications.length === 0
           ? '—'
           : sampleNotifications.filter(
               n => filter === 'All' || n.category === filter
             ).length;
            return <TouchableOpacity key={filter} onPress={() => setNotificationFilter(filter)}
              style={[styles.historyFilter, notificationFilter === filter && styles.historyFilterActive]}>
              <Text style={notificationFilter === filter ? styles.historyFilterTextActive : styles.historyFilterText}>{filterLabels[filter]} ({count})</Text>
            </TouchableOpacity>;
          })}
        </ScrollView>
        <ActiveFilterChips
          filters={notificationFilter !== 'All'
            ? [{
                key: 'category',
                label: filterLabels[notificationFilter],
                accessibilityLabel: `${t.clearFilter}: ${filterLabels[notificationFilter]}`,
                onRemove: resetFilter,
              }]
            : []}
          resetLabel={t.resetFilters}
        />
        {canShowResults && !sampleNotifications.some(
  n =>
    notificationFilter === 'All' ||
    n.category === notificationFilter
) && (
  sampleNotifications.length === 0 ? (
    <Text style={styles.requestMuted}>
      {t.notificationEmpty}
    </Text>
  ) : (
    <EmptyResultsReset
      message={t.notificationNoMatches}
      messageStyle={styles.requestMuted}
      resetFiltersLabel={t.resetFilters}
      onResetFilters={resetFilter}
    />
  )
)}
        {canShowResults && sampleNotifications.filter(n => notificationFilter === 'All' || n.category === notificationFilter).map(notification => (
          <TouchableOpacity key={notification.id} style={styles.requestCard}
            onPress={() => {
              setSelectedNotificationId(notification.id);
              setScreen('notificationDetails');
            }}>
            <View style={styles.requestRow}>
              <Text style={styles.requestTitle}>{notification.category === 'Delivery' ? '🚚' : notification.category === 'Purchasing' ? '🛒' : 'ⓘ'}  {notification.title}</Text>
              <Text style={readNotificationIds.includes(notification.id) ? styles.requestMuted : styles.requestStatusPending}>{readNotificationIds.includes(notification.id) ? t.notificationRead : t.notificationNew}</Text>
            </View>
            <Text style={styles.requestMuted}>{notification.summary}</Text>
            <Text style={styles.requestMuted}>{notification.date}</Text>
            <Text style={styles.requestLink}>{t.notificationView}</Text>
          </TouchableOpacity>
        ))}
        {canShowResults && onPrevious && (
          <TouchableOpacity accessibilityRole="button" onPress={onPrevious}>
            <Text style={styles.requestLink}>Previous notifications</Text>
          </TouchableOpacity>
        )}
        {canShowResults && onNext && (
          <TouchableOpacity accessibilityRole="button" onPress={onNext}>
            <Text style={styles.requestLink}>More notifications</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );


  return renderNotifications();
}
