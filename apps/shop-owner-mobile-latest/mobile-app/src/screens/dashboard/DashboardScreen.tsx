import type { translations } from '../../localization/translations';
import { Image, View, Text, ScrollView, TouchableOpacity } from 'react-native';

type DashboardRoute = 'dashboard' | 'notifications' | 'myPurchaseOrders' | 'myRequests' | 'myDeliveries' | 'paymentHistory' | 'products' | 'purchasingCycles' | 'profile';
type Props = {
  t: (typeof translations)['en'];
  styles: any;
  setScreen: (screen: DashboardRoute) => void;
  setSelectedCycleProductIds: (ids: number[]) => void;
  isAuthenticated?: boolean;
  shopOwnerStatus?: string | null;
  assignedShopId?: number | null;
  shopName?: string | null;
  ordersCount?: number;
  requestsCount?: number;
  deliveriesCount?: number;
};

export default function DashboardScreen({
  t,
  styles,
  setScreen,
  setSelectedCycleProductIds,
  isAuthenticated,
  shopOwnerStatus,
  assignedShopId,
  shopName,
  ordersCount = 0,
  requestsCount = 0,
  deliveriesCount = 0,
}: Props) {
  const isOperational = Boolean(isAuthenticated && shopOwnerStatus === 'OPERATIONAL' && assignedShopId !== null);
  const shopSubtitle = shopName
    ? `${shopName} (Shop #${assignedShopId})`
    : isOperational
      ? `Shop #${assignedShopId} • Operational`
      : t.dashShop;
  const ordersSubtitle = isOperational
    ? `${ordersCount} purchase order${ordersCount === 1 ? '' : 's'}`
    : t.dashNoOrders;
  const requestsSubtitle = isOperational
    ? `${requestsCount} purchase request${requestsCount === 1 ? '' : 's'}`
    : t.dashNoRequests;
  const deliveriesSubtitle = isOperational
    ? `${deliveriesCount} delivery batch${deliveriesCount === 1 ? '' : 'es'}`
    : t.dashDisconnected;
  return (
    <View style={styles.dashboardContainer}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.dashboardScroll}
      >
        {/* Dashboard Header */}
        <View style={styles.dashboardHeader}>
          <View style={styles.dashboardLogoRow}>
            <Image source={require('../../../assets/images/buylink-logo.png')} style={{ width: 84, height: 64 }} resizeMode="contain" accessibilityLabel="BuyLink" />
          </View>

          <TouchableOpacity
            style={styles.notificationButton}
            onPress={() => setScreen('notifications')}
            accessibilityLabel={t.dashNotifications}
          >
            <Text style={styles.notificationIcon}>♧</Text>

          </TouchableOpacity>
        </View>

        {/* Welcome Section */}
        <View style={styles.welcomeCard}>
          <View style={styles.shopIconCircle}>
            <Text style={styles.shopIcon}>▤</Text>
          </View>

          <View style={styles.welcomeDetails}>
            <Text style={styles.welcomeTitle}>
              {t.dashWelcome}
            </Text>
            <Text style={styles.shopIdText}>
              {shopSubtitle}
            </Text>
          </View>
        </View>

        {/* My Orders */}
        <TouchableOpacity
          style={styles.myOrdersCard}
          onPress={() => setScreen('myPurchaseOrders')}
        >
          <Text style={styles.dashboardCardIcon}>🛒</Text>

          <View style={styles.orderDetails}>
            <Text style={styles.orderTitle}>{t.dashOrders}</Text>
            <Text style={styles.orderSubtitle}>
              {ordersSubtitle}
            </Text>
          </View>

          <Text style={styles.cardArrow}>›</Text>
        </TouchableOpacity>

        {/* Dashboard Grid */}
        <View style={styles.dashboardGrid}>

          <TouchableOpacity
            style={styles.dashboardGridCard}
            onPress={() => setScreen('myRequests')}
          >
            <Text style={styles.gridIcon}>▣</Text>
            <Text style={styles.gridTitle}>{t.dashRequests}</Text>
            <Text style={styles.gridSubtitle}>{requestsSubtitle}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dashboardGridCard}
            onPress={() => setScreen('myDeliveries')}
          >
            <Text style={styles.gridIcon}>🚚</Text>
            <Text style={styles.gridTitle}>{t.dashDeliveries}</Text>
            <Text style={styles.gridSubtitle}>{deliveriesSubtitle}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dashboardGridCard}
            onPress={() => setScreen('paymentHistory')}
          >
            <Text style={styles.gridIcon}>▣</Text>
            <Text style={styles.gridTitle}>{t.dashPayments}</Text>
            <Text style={styles.gridSubtitle}>{t.dashHistory}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dashboardGridCard}
            onPress={() => setScreen('notifications')}
          >
            <Text style={styles.gridIcon}>♟</Text>
            <Text style={styles.gridTitle}>{t.dashNotifications}</Text>
            <Text style={styles.gridSubtitle}>{t.dashUpdates}</Text>
          </TouchableOpacity>

        </View>

        {/* Quick Actions */}
        <Text style={styles.quickActionHeading}>
          {t.dashQuick}
        </Text>

        <TouchableOpacity
          style={styles.viewProductsButton}
          onPress={() => {
            setSelectedCycleProductIds([]);
            setScreen('products');
          }}
        >
          <Text style={styles.viewProductsText}>
            {t.dashProducts}
          </Text>
        </TouchableOpacity>

      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.dashboardBottomNav}>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setScreen('dashboard')}
        >
          <Text style={styles.navIconActive}>⌂</Text>
          <Text style={styles.navTextActive}>{t.navHome}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setSelectedCycleProductIds([]);
            setScreen('products');
          }}
        >
          <Text style={styles.navIcon}>▦</Text>
          <Text style={styles.navText}>{t.navProducts}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setScreen('purchasingCycles')}
        >
          <Text style={styles.navIcon}>🛒</Text>
          <Text style={styles.navText}>{t.navPurchasing}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setScreen('myPurchaseOrders')}
        >
          <Text style={styles.navIcon}>⬡</Text>
          <Text style={styles.navText}>{t.navOrders}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setScreen('profile')}
        >
          <Text style={styles.navIcon}>♙</Text>
          <Text style={styles.navText}>{t.navProfile}</Text>
        </TouchableOpacity>

      </View>
    </View>
  );
}
