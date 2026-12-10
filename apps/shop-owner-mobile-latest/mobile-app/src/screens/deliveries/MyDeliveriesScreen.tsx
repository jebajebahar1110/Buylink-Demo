import { translations } from '../../localization/translations';
import type { Screen } from '../../types/navigation';
import React from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TouchableOpacity,
} from 'react-native';
import { ActiveFilterChips, EmptyResultsReset } from '../../components/SearchFilterControls';

type Props = {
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
      | 'myPurchaseOrders'
      | 'profile'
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
  deliveryOrderFilter: string | null;
  onClearOrderFilter?: () => void;
  isLoading: boolean;
  loadError: boolean;
  detailsUnavailable: boolean;
  onRetry: () => void;
  onRefresh?: () => void;
};

export default function MyDeliveriesScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  demoDeliveries,
  setSelectedDeliveryId,
  setScreen,
  deliveryOrderFilter,
  onClearOrderFilter,
  isLoading,
  loadError,
  detailsUnavailable,
  onRetry,
  onRefresh,
}: Props) {
  const isRelatedView =
    deliveryOrderFilter !== null;

  const visibleDeliveries = isRelatedView
    ? demoDeliveries.filter(delivery => {
        const filter = deliveryOrderFilter!;
        const normalizedFilter = filter.replace(/^PO-/i, '').trim();
        return (
          delivery.orderId === filter ||
          (delivery.purchaseOrderId != null &&
            (`PO-${delivery.purchaseOrderId}` === filter ||
              String(delivery.purchaseOrderId) === normalizedFilter))
        );
      })
    : demoDeliveries;

  const backScreen: Screen = isRelatedView
    ? 'purchaseOrderDetails'
    : 'myPurchaseOrders';

  const handleOpenDelivery = (deliveryId: string) => {
    if (
      typeof deliveryId !== 'string' ||
      !deliveryId.trim()
    ) {
      return;
    }

    setSelectedDeliveryId(deliveryId);
    setScreen('deliveryDetails');
  };

  const handleRefresh = () => {
    onClearOrderFilter?.();
    if (onRefresh) onRefresh();
    else onRetry();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.deliveryUi36, backScreen)}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={handleRefresh} />}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 4 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t.refreshLabel}
            onPress={handleRefresh}
          >
            <Text style={styles.requestLink}>↻ {t.refreshLabel}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.requestInfoBox}>
          <Text style={styles.requestTitle}>
            {t.deliveryUi37}
          </Text>

          {isRelatedView && (
            <ActiveFilterChips
              filters={[{
                key: 'order',
                label: `${t.deliveryUi7} ${deliveryOrderFilter}`,
                accessibilityLabel: `${t.clearFilter}: ${deliveryOrderFilter}`,
                onRemove: () => onClearOrderFilter?.(),
              }]}
              resetLabel={t.resetFilters}
            />
          )}

          {isLoading && <Text style={styles.requestMuted}>{t.integrationLoading}</Text>}
          {!isLoading && (loadError || detailsUnavailable) && (
            <Text style={styles.requestMuted} accessibilityRole="button"
              onPress={onRetry}>
              {loadError ? t.integrationDeliveryError : t.integrationDeliveryDetailsError} {t.integrationRetry}
            </Text>
          )}
          {!isLoading && !loadError && visibleDeliveries.length === 0 && (
            demoDeliveries.length === 0 ? (
              <Text style={styles.requestMuted}>
                {t.deliveryUi38}
              </Text>
            ) : (
              <EmptyResultsReset
                message={t.deliveryNoRelated}
                messageStyle={styles.requestMuted}
                resetFiltersLabel={onClearOrderFilter ? t.resetFilters : undefined}
                onResetFilters={onClearOrderFilter}
              />
            )
          )}
        </View>

        {visibleDeliveries.map(delivery => (
          <TouchableOpacity
            key={delivery.id}
            style={styles.requestCard}
            onPress={() =>
              handleOpenDelivery(delivery.id)
            }
          >
            <View style={styles.requestRow}>
              <Text style={styles.requestTitle}>
                {delivery.id}
              </Text>
            </View>

            <Text style={styles.requestMuted}>
              {t.deliveryUi7} {delivery.orderId}
            </Text>

            <Text style={styles.requestMuted}>
              {delivery.supplier}
            </Text>

            <Text style={styles.requestMuted}>
              {t.deliveryUi16} {delivery.status}
            </Text>

            <Text style={styles.requestLink}>
              {t.deliveryUi40}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}