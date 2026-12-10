import { translations } from '../../localization/translations';
import React from 'react';
import {
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Text,
  View,
} from 'react-native';

type Notification = {
  id: string;
  category: 'Purchasing' | 'Delivery' | 'System';
  title: string;
  summary: string;
  message: string;
  date: string;
  orderId?: string;
};

type Props = {
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: (
    title: string,
    back: any
  ) => React.ReactNode;
  renderBottomNavigation: (
    active:
      | 'dashboard'
      | 'products'
      | 'purchasingCycles'
      | 'profile'
  ) => React.ReactNode;
  setScreen: (screen: any) => void;
  sampleNotifications: Notification[];
  notificationFilter: 'All' | Notification['category'];
  setNotificationFilter: (
    value: 'All' | Notification['category']
  ) => void;
  selectedNotificationId: string;
  setSelectedNotificationId: (id: string) => void;
  readNotificationIds: string[];
  setReadNotificationIds: React.Dispatch<
    React.SetStateAction<string[]>
  >;
  setSelectedOrderId: (id: string) => void;
onOpenRelatedOrder: (orderId: string) => void;
};

export default function NotificationDetailsScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  setScreen,
  sampleNotifications,
  selectedNotificationId,
  onOpenRelatedOrder,
}: Props) {
  const notification = sampleNotifications.find(
    item => item.id === selectedNotificationId
  );

  const displayValue = (
    value: unknown,
    fallback: string
  ): string => {
    return typeof value === 'string' && value.trim()
      ? value
      : fallback;
  };

  const relatedOrderId =
  typeof notification?.orderId === 'string' &&
  notification.orderId.trim()
    ? notification.orderId
    : '';

      const handleOpenRelatedOrder = () => {
        if (!relatedOrderId) return;
      
        onOpenRelatedOrder(relatedOrderId);
      };

  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(
        t.notificationDetailTitle,
        'notifications'
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
      >
        {notification ? (
          <>
            <View style={styles.deliveryHero}>
              <Text style={{ fontSize: 40 }}>
                {notification.category === 'Delivery'
                  ? '🚚'
                  : notification.category === 'Purchasing'
                  ? '🛒'
                  : 'ⓘ'}
              </Text>

              <Text style={styles.deliveryHeroTitle}>
                {displayValue(
                  notification.title,
                  t.notificationDetailTitle
                )}
              </Text>

              <Text style={styles.deliveryHeroSubtitle}>
                {displayValue(
                  notification.date,
                  t.catUnavailable
                )}
              </Text>
            </View>

            <View style={styles.requestInfoBox}>
              <Text style={styles.requestTitle}>
                {displayValue(
                  notification.message,
                  t.catUnavailable
                )}
              </Text>
            </View>

            {relatedOrderId !== '' && (
              <TouchableOpacity
                style={styles.deliveryOutlineButton}
                onPress={handleOpenRelatedOrder}
              >
                <Text style={styles.deliveryOutlineText}>
                  {t.notificationOrder}: {relatedOrderId} →
                </Text>
              </TouchableOpacity>
            )}
          </>
        ) : (
          <Text style={styles.requestMuted}>
            {t.notificationMissing}
          </Text>
        )}

        <TouchableOpacity
          style={styles.requestPrimary}
          onPress={() => setScreen('notifications')}
        >
          <Text style={styles.requestPrimaryText}>
            {t.notificationBack}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}