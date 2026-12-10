import { translations } from '../../localization/translations';
import type { Screen } from '../../types/navigation';
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';

type Order = {
  id: string;
  purchaseOrderId?: string;
  supplier: string;
  cycle: string;
  status: string;
  expectedDeliveryDate?: string | null;
  acknowledgementStatus?: string | null;
  total: number | null;
  items: {
    product: string;
    quantity: number;
    unitPrice: number;
    unitCode?: string;
    goodsValue: number | null;
  }[];
};

type Props = {
  backScreen: Screen;
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: (title: string, back: any) => React.ReactNode;
  renderBottomNavigation: (active: any) => React.ReactNode;
  demoOrders: Order[];
  detailedOrder?: Order | null;
  isLoadingDetail?: boolean;
  detailError?: string | null;
  onRetryDetail?: () => void;
  setSelectedOrderId: (id: string) => void;
  setScreen: (screen: any) => void;
  selectedOrderId: string;
  onViewRelatedDeliveries: (orderId: string) => void;
};

export default function PurchaseOrderDetailsScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  demoOrders,
  detailedOrder,
  isLoadingDetail = false,
  detailError = null,
  onRetryDetail,
  selectedOrderId,
  onViewRelatedDeliveries,
  backScreen,
}: Props) {
  const fallbackOrder = demoOrders.find(item => item.id === selectedOrderId);
  const order = detailedOrder && detailedOrder.id === selectedOrderId ? detailedOrder : fallbackOrder;

  const hasOrderItems = Array.isArray(order?.items);
  const orderItems = hasOrderItems ? order!.items : [];
  const totalAmount = order?.total ?? null;
  const allocatedGoodsSum = orderItems.reduce(
    (sum, item) => sum + (item.goodsValue !== null && Number.isFinite(item.goodsValue) ? item.goodsValue : 0),
    0
  );
  const hasAnyGoodsValue = orderItems.some(item => item.goodsValue !== null && Number.isFinite(item.goodsValue));

  const canViewRelatedDeliveries =
    typeof order?.id === 'string' && order.id.trim().length > 0;

  const handleRelatedDeliveries = () => {
    if (!order || !canViewRelatedDeliveries) return;
    onViewRelatedDeliveries(order.id);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.orderDetails, backScreen)}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
        {isLoadingDetail ? (
          <View style={{ padding: 24, alignItems: 'center' }}>
            <ActivityIndicator size="small" color="#078C96" />
          </View>
        ) : null}

        {detailError ? (
          <View style={[styles.requestCard, { borderColor: '#D92D20', borderWidth: 1 }]}>
            <Text style={styles.requestMuted}>{detailError}</Text>
            {onRetryDetail && (
              <TouchableOpacity style={[styles.requestPrimary, { marginTop: 8 }]} onPress={onRetryDetail}>
                <Text style={styles.requestPrimaryText}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        {order ? (
          <View style={styles.requestCard}>
            <Text style={styles.requestTitle}>{order.id}</Text>

            <Text style={styles.requestMuted}>
              {t.orderSupplier} {order.supplier}
            </Text>

            <Text style={styles.requestMuted}>
              {t.orderCycle} {order.cycle}
            </Text>

            <Text style={styles.requestMuted}>
              {t.orderStatus} {order.status}
            </Text>

            {order.expectedDeliveryDate ? (
              <Text style={styles.requestMuted}>
                Expected Delivery: {String(order.expectedDeliveryDate).slice(0, 10)}
              </Text>
            ) : null}

            {order.acknowledgementStatus ? (
              <Text style={styles.requestMuted}>
                Supplier Acknowledgement: {order.acknowledgementStatus}
              </Text>
            ) : null}

            <Text style={styles.requestSectionTitle}>{t.orderProducts}</Text>

            {orderItems.length === 0 ? (
              <Text style={styles.requestMuted}>{t.catUnavailable}</Text>
            ) : (
              orderItems.map((item, index) => {
                if (!item) return null;

                const unitLabel = item.unitCode || t.orderPacks;
                const validAmount =
                  Number.isFinite(item.quantity) &&
                  Number.isFinite(item.unitPrice) &&
                  Number.isFinite(item.quantity * item.unitPrice);

                return (
                  <View key={`${item.product}-${index}`} style={styles.orderItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.requestTitle}>{item.product}</Text>

                      <Text style={styles.requestMuted}>
                        {validAmount
                          ? `${item.quantity} ${unitLabel} × Rs. ${item.unitPrice}`
                          : `${item.quantity} ${unitLabel}`}
                      </Text>
                    </View>

                    <Text style={styles.requestAmount}>
                      {item.goodsValue !== null && Number.isFinite(item.goodsValue)
                        ? `LKR ${item.goodsValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : t.catUnavailable}
                    </Text>
                  </View>
                );
              })
            )}

            <Text style={styles.requestAmount}>
              {t.orderTotal}{' '}
              {totalAmount !== null && Number.isFinite(totalAmount)
                ? `LKR ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : hasAnyGoodsValue
                  ? `LKR ${allocatedGoodsSum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : t.catUnavailable}
            </Text>
          </View>
        ) : (
          <Text style={styles.requestMuted}>{t.orderMissing}</Text>
        )}

        <TouchableOpacity
          style={[
            styles.requestPrimary,
            !canViewRelatedDeliveries && { opacity: 0.5 },
          ]}
          disabled={!canViewRelatedDeliveries}
          onPress={handleRelatedDeliveries}
        >
          <Text style={styles.requestPrimaryText}>{t.orderRelated}</Text>
        </TouchableOpacity>
      </ScrollView>

      {renderBottomNavigation('myPurchaseOrders')}
    </SafeAreaView>
  );
}
