import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, SafeAreaView, StatusBar } from 'react-native';

import type { translations } from '../../localization/translations';

import type { ShopProfileData } from '../../types/auth';

type Props = {
  t: typeof translations.en;
  styles: any;
  setScreen: (screen: any) => void;
  renderBottomNavigation: (active: any) => React.ReactNode;
  setSelectedCycleProductIds: (ids: number[]) => void;
  profileName: string;
  profileEmail: string;
  profilePhone: string;
  profilePassword: string;
  showProfilePassword: boolean;
  setProfileName: (value: string) => void;
  setProfileEmail: (value: string) => void;
  setProfilePhone: (value: string) => void;
  setProfilePassword: (value: string) => void;
  setShowProfilePassword: (value: boolean) => void;
  assignedShopId?: number | null;
  shopOwnerStatus?: string | null;
  shopProfile?: ShopProfileData | null;
};

function formatDate(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function ShopDetailsScreen({
  t,
  styles,
  setScreen,
  renderBottomNavigation,
  profilePhone,
  assignedShopId,
  shopOwnerStatus,
  shopProfile,
}: Props) {
  const shop = shopProfile?.shop;
  const shopTitle = shop?.shop_name || (assignedShopId ? `Assigned Shop #${assignedShopId}` : t.prof28);
  const statusBadge = shop?.status || (shopOwnerStatus === 'OPERATIONAL' ? 'OPERATIONAL' : shopOwnerStatus === 'PENDING' ? 'PENDING' : t.prof29);
  const shopIdDisplay = shop?.shop_code ? `${shop.shop_code} (#${shop.id})` : assignedShopId ? `#${assignedShopId}` : t.prof31;
  const addressDisplay = shop?.address || (shop?.area?.area_name ? `Area: ${shop.area.area_name}` : t.prof31);
  const contactDisplay = shop?.phone || profilePhone || t.prof31;
  const joinedDisplay = formatDate(shop?.assignment?.assigned_at || shop?.created_at) || t.prof31;
  const membershipStatus = shopOwnerStatus === 'OPERATIONAL' ? 'OPERATIONAL' : shopOwnerStatus === 'PENDING' ? 'PENDING' : t.prof29;
const renderScreen = () => (
  <SafeAreaView style={styles.safeArea}>
    <StatusBar  barStyle="dark-content" />

    {/* Header */}
    <View style={styles.profileHeader}>
      <TouchableOpacity
        style={styles.profileBackButton}
        onPress={() => setScreen('profile')}
      >
        <Text style={styles.profileBackArrow}>‹</Text>
      </TouchableOpacity>

      <Text style={styles.profileHeaderTitle}>{t.prof27}</Text>
      <View style={{ width: 40 }} />
    </View>

    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.shopDetailsScroll}
    >
      {/* Shop Illustration */}
      <View style={styles.shopIllustrationContainer}>
        <Text style={styles.shopIllustration}>🏬</Text>
      </View>

      {/* Shop Name */}
      <Text style={styles.shopName}>{shopTitle}</Text>

      <View style={styles.shopStatusBadge}>
        <Text style={styles.shopStatusText}>{statusBadge}</Text>
      </View>

      {/* Shop Information */}
      <View style={styles.shopInfoContainer}>
        <View style={styles.shopInfoRow}>
          <Text style={styles.shopInfoIcon}>✉</Text>
          <Text style={styles.shopInfoLabel}>{t.prof30}</Text>
          <Text style={styles.shopInfoValue}>{shopIdDisplay}</Text>
        </View>

        <View style={styles.shopInfoDivider} />

        <View style={styles.shopInfoRow}>
          <Text style={styles.shopInfoIcon}>📍</Text>
          <Text style={styles.shopInfoLabel}>{t.prof32}</Text>
          <Text style={styles.shopInfoValue}>{addressDisplay}</Text>
        </View>

        <View style={styles.shopInfoDivider} />

        <View style={styles.shopInfoRow}>
          <Text style={styles.shopInfoIcon}>☎</Text>
          <Text style={styles.shopInfoLabel}>{t.prof33}</Text>
          <Text style={styles.shopInfoValue}>{contactDisplay}</Text>
        </View>
      </View>

      {/* Membership Information */}
      <View style={styles.membershipCard}>
        <Text style={styles.membershipTitle}>
          {t.prof34}
        </Text>

        <View style={styles.membershipRow}>
          <Text style={styles.membershipIcon}>▦</Text>
          <View style={styles.membershipTextContainer}>
            <Text style={styles.membershipLabel}>{t.prof35}</Text>
            <Text style={styles.membershipValue}>{joinedDisplay}</Text>
          </View>
        </View>

        <View style={styles.membershipRow}>
          <Text style={styles.membershipIcon}>✥</Text>
          <View style={styles.membershipTextContainer}>
            <Text style={styles.membershipLabel}>{t.prof36}</Text>
            <Text style={styles.membershipValue}>{membershipStatus}</Text>
          </View>
        </View>
      </View>

      {/* Back to Dashboard */}
      <TouchableOpacity
        style={styles.backDashboardButton}
        onPress={() => setScreen('dashboard')}
      >
        <Text style={styles.backDashboardButtonText}>
          {t.prof37}
        </Text>
      </TouchableOpacity>
    </ScrollView>

    {renderBottomNavigation('profile')}
  </SafeAreaView>
);
  return renderScreen();
}
