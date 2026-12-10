import { translations } from '../../localization/translations';
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';

type Order = {
  id: string;
  purchaseOrderId?: string;
  supplier: string;
  cycle: string;
  status: string;
  total: number | null;
  acknowledgementStatus?: string | null;
  items: {
    product: string;
    quantity: number;
    unitPrice: number;
    unitCode?: string;
  }[];
};

type Props = {
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: (title: string, back: any) => React.ReactNode;
  renderBottomNavigation: (active: any) => React.ReactNode;
  demoOrders: Order[];
  setSelectedOrderId: (id: string) => void;
  setScreen: (screen: any) => void;
  selectedOrderId: string;
  onViewAllDeliveries: () => void;
  onRefresh?: () => void;
  isLoading?: boolean;
  loadError?: string | null;
};

export default function MyPurchaseOrdersScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  demoOrders,
  setSelectedOrderId,
  setScreen,
  onViewAllDeliveries,
  onRefresh,
  isLoading,
  loadError,
}: Props) {
  const [search, setSearch] = useState('');

  const query = search.trim().toLowerCase();
  const visibleOrders = demoOrders.filter(order =>
    !query || `${order.id} ${order.supplier} ${order.cycle}`.toLowerCase().includes(query)
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.orderMy, 'dashboard')}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!isLoading} onRefresh={onRefresh} /> : undefined}
      >
        <View style={styles.requestInfoBox}>
          <Text style={styles.requestTitle}>{t.orderList}</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by PO number, supplier, or cycle..."
            placeholderTextColor="#8BA0AE"
            style={[styles.reviewNotesInput, { minHeight: 40, marginTop: 8 }]}
          />
        </View>

        {loadError ? (
          <View style={[styles.requestCard, { borderColor: '#D92D20', borderWidth: 1 }]}>
            <Text style={[styles.requestTitle, { color: '#B42318' }]}>Unable to load purchase orders</Text>
            <Text style={styles.requestMuted}>{loadError}</Text>
            {onRefresh && (
              <TouchableOpacity style={[styles.requestPrimary, { marginTop: 10 }]} onPress={onRefresh}>
                <Text style={styles.requestPrimaryText}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        {isLoading && demoOrders.length === 0 ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#078C96" />
          </View>
        ) : !loadError && visibleOrders.length === 0 ? (
          <Text style={styles.requestMuted}>{t.orderEmpty}</Text>
        ) : (
          visibleOrders.map(order => {
            const amount = order.total;
            const hasValidId = typeof order.id === 'string' && order.id.trim().length > 0;

            return (
              <TouchableOpacity
                key={order.id}
                style={styles.requestCard}
                disabled={!hasValidId}
                onPress={() => {
                  if (!hasValidId) return;
                  setSelectedOrderId(order.id);
                  setScreen('purchaseOrderDetails');
                }}
              >
                <View style={styles.requestRow}>
                  <Text style={styles.requestTitle}>{order.id}</Text>
                  <Text style={styles.requestStatus}>{order.status}</Text>
                </View>

                <Text style={styles.requestMuted}>{order.supplier}</Text>
                <Text style={styles.requestMuted}>
                  {order.cycle} · {order.items.length} allocated item{order.items.length === 1 ? '' : 's'}
                </Text>

                <Text style={styles.requestAmount}>
                  {amount !== null && Number.isFinite(amount)
                    ? `LKR ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : `${order.items.length} shop allocation line${order.items.length === 1 ? '' : 's'}`}
                </Text>

                <Text style={styles.requestLink}>{t.orderView}</Text>
              </TouchableOpacity>
            );
          })
        )}

        <TouchableOpacity style={styles.requestPrimary} onPress={onViewAllDeliveries}>
          <Text style={styles.requestPrimaryText}>{t.orderDeliveries}</Text>
        </TouchableOpacity>
      </ScrollView>

      {renderBottomNavigation('myPurchaseOrders')}
    </SafeAreaView>
  );
}
