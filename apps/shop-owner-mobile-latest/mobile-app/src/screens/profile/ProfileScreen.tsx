import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';

import type { translations } from '../../localization/translations';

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
  onLogout?: () => void;
  roleName?: string | null;
  memberSince?: string | null;
};

export default function ProfileScreen({
  t,
  styles,
  setScreen,
  setSelectedCycleProductIds,
  profileName,
  profileEmail,
  profilePhone,
  onLogout,
  roleName,
  memberSince,
}: Props) {
  const showComingSoon = (name: string) => {
    Alert.alert('BuyLink', `${name}: ${t.prof38}`);
  };

  return (
    <View style={styles.dashboardContainer}>
      {/* Header */}
      <View style={styles.profileHeader}>
        <TouchableOpacity
          onPress={() => setScreen('dashboard')}
          style={styles.profileBackButton}
        >
          <Text style={styles.profileBackArrow}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.profileHeaderTitle}>{t.prof1}</Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.profileScroll}
      >
        {/* Profile Picture */}
        <View style={styles.profileAvatarContainer}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarIcon}>●</Text>
            <Text style={styles.profileAvatarBody}>▰</Text>
          </View>

          <TouchableOpacity
            style={styles.cameraButton}
            onPress={() => showComingSoon(t.prof6)}
          >
            <Text style={styles.cameraIcon}>📷</Text>
          </TouchableOpacity>
        </View>

        {/* Name and Email */}
        <Text style={styles.profileName}>{profileName || 'Shop Owner'}</Text>
        <Text style={styles.profileEmail}>{profileEmail || '—'}</Text>

        {/* Personal Information */}
        <View style={styles.profileInfoCard}>
          <View style={styles.profileInfoRow}>
            <Text style={styles.profileInfoIcon}>☎</Text>
            <Text>{profilePhone || t.prof31}</Text>
          </View>

          <View style={styles.profileInfoRow}>
            <Text style={styles.profileInfoIcon}>✉</Text>
            <Text style={styles.profileEmail}>{profileEmail || t.prof31}</Text>
          </View>

          <View style={styles.profileInfoRow}>
            <Text style={styles.profileInfoIcon}>♟</Text>
            <Text style={styles.profileInfoText}>{roleName || t.prof2}</Text>
          </View>

          <View style={styles.profileInfoRow}>
            <Text style={styles.profileInfoIcon}>◷</Text>
            <View>
              <Text style={styles.profileInfoText}>{t.prof3}</Text>
              <Text style={styles.profileDate}>{memberSince || t.prof31}</Text>
            </View>
          </View>
        </View>

        {/* Profile Actions */}
        <View style={styles.profileActionsCard}>
          <TouchableOpacity
            style={styles.profileActionRow}
            onPress={() => setScreen('editProfile')}
          >
            <Text style={styles.profileActionIcon}>✎</Text>
            <Text style={styles.profileActionText}>{t.prof4}</Text>
            <Text style={styles.profileActionArrow}>›</Text>
          </TouchableOpacity>

          <View style={styles.profileActionDivider} />

          <TouchableOpacity
            style={styles.profileActionRow}
            onPress={() => setScreen('shopDetails')}
          >
            <Text style={styles.profileActionIcon}>⬟</Text>
            <Text style={styles.profileActionText}>{t.prof5}</Text>
            <Text style={styles.profileActionArrow}>›</Text>
          </TouchableOpacity>

          <View style={styles.profileActionDivider} />

          <TouchableOpacity
            style={styles.profileActionRow}
            onPress={() => {
              if (onLogout) {
                Alert.alert(
                  'Log Out',
                  'Are you sure you want to sign out of your account?',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Log Out', style: 'destructive', onPress: onLogout },
                  ]
                );
              }
            }}
          >
            <Text style={[styles.profileActionIcon, { color: '#D93636' }]}>⎋</Text>
            <Text
              style={[
                styles.profileActionText,
                { color: '#D93636', fontWeight: '700' },
              ]}
            >
              Log Out
            </Text>
            <Text style={styles.profileActionArrow}>›</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.dashboardBottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setScreen('dashboard')}
        >
          <Text style={styles.navIcon}>⌂</Text>
          <Text style={styles.navText}>{t.navHome}</Text>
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
          <Text style={styles.navIconActive}>♙</Text>
          <Text style={styles.navTextActive}>{t.navProfile}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
