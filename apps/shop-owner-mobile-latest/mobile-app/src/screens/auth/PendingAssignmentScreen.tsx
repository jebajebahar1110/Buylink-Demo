import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  StyleSheet,
} from 'react-native';
import { COLORS } from '../../styles/colors';
import type { translations } from '../../localization/translations';

type Props = {
  t: (typeof translations)['en'];
  styles: Record<string, any>;
  userName?: string;
  userEmail?: string;
  onRefresh: () => void;
  onLogout: () => void;
  isChecking?: boolean;
};

export default function PendingAssignmentScreen({
  t,
  userName,
  userEmail,
  onRefresh,
  onLogout,
  isChecking = false,
}: Props) {
  return (
    <SafeAreaView style={localStyles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={localStyles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        <View style={localStyles.badgeContainer}>
          <Text style={localStyles.badgeIcon}>⏳</Text>
        </View>

        <Text style={localStyles.title}>Shop Assignment Pending</Text>
        <Text style={localStyles.subtitle}>
          Your Shop Owner account has been created, but it is not yet linked to an active purchasing shop.
        </Text>

        <View style={localStyles.infoCard}>
          <Text style={localStyles.cardHeader}>Account Details</Text>
          <View style={localStyles.detailRow}>
            <Text style={localStyles.detailLabel}>Name:</Text>
            <Text style={localStyles.detailValue}>{userName || 'Shop Owner'}</Text>
          </View>
          <View style={localStyles.detailRow}>
            <Text style={localStyles.detailLabel}>Email:</Text>
            <Text style={localStyles.detailValue}>{userEmail || '—'}</Text>
          </View>
          <View style={localStyles.detailRow}>
            <Text style={localStyles.detailLabel}>Status:</Text>
            <Text style={localStyles.statusPending}>PENDING ASSIGNMENT</Text>
          </View>
        </View>

        <View style={localStyles.guidanceBox}>
          <Text style={localStyles.guidanceTitle}>Next Steps</Text>
          <Text style={localStyles.guidanceText}>
            1. Contact your Association Administrator to assign your verified shop.
          </Text>
          <Text style={localStyles.guidanceText}>
            2. Once assigned, tap &quot;Check Status&quot; below to unlock full purchasing operations.
          </Text>
        </View>

        <TouchableOpacity
          style={[localStyles.primaryButton, isChecking && { opacity: 0.7 }]}
          onPress={onRefresh}
          disabled={isChecking}
        >
          <Text style={localStyles.primaryButtonText}>
            {isChecking ? 'Checking status...' : 'Check Status ⟳'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={localStyles.outlineButton} onPress={onLogout}>
          <Text style={localStyles.outlineButtonText}>Log Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const localStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  contentContainer: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  badgeContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.pale,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: COLORS.border,
  },
  badgeIcon: {
    fontSize: 40,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.navy,
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.grey,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  infoCard: {
    width: '100%',
    backgroundColor: COLORS.background,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 20,
  },
  cardHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  detailLabel: {
    fontSize: 13,
    color: COLORS.grey,
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '600',
  },
  statusPending: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B57C00',
    backgroundColor: '#FFF4D6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  guidanceBox: {
    width: '100%',
    backgroundColor: COLORS.lightTeal,
    borderRadius: 12,
    padding: 14,
    marginBottom: 24,
  },
  guidanceTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.teal,
    marginBottom: 6,
  },
  guidanceText: {
    fontSize: 12,
    color: COLORS.text,
    lineHeight: 18,
    marginBottom: 4,
  },
  primaryButton: {
    width: '100%',
    height: 50,
    backgroundColor: COLORS.navy,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  outlineButton: {
    width: '100%',
    height: 48,
    borderWidth: 1.5,
    borderColor: COLORS.grey,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineButtonText: {
    color: COLORS.grey,
    fontSize: 14,
    fontWeight: '600',
  },
});
