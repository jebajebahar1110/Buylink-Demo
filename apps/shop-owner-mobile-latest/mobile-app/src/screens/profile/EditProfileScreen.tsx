
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Alert,
} from 'react-native';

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
};

export default function EditProfileScreen({
  t,
  styles,
  setScreen,
  renderBottomNavigation,
  profileName,
  profileEmail,
  profilePhone,
}: Props) {

  // Temporary draft state.
  // Saved profile information remains unchanged.
  const [draftName, setDraftName] = useState(profileName);
  const [draftEmail, setDraftEmail] = useState(profileEmail);
  const [draftPhone, setDraftPhone] = useState(profilePhone);
  const [draftPassword, setDraftPassword] = useState('');

  const [showDraftPassword, setShowDraftPassword] =
    useState(false);

  // Discard unsaved changes.
  const handleCancel = () => {
    setDraftName(profileName);
    setDraftEmail(profileEmail);
    setDraftPhone(profilePhone);
    setDraftPassword('');
    setShowDraftPassword(false);

    setScreen('profile');
  };

  // Profile saving requires an approved backend API.
  const handleSaveChanges = () => {
    // Validate existing required fields.
    if (
      !draftName.trim() ||
      !draftEmail.trim() ||
      !draftPhone.trim() ||
      !draftPassword.trim()
    ) {
      Alert.alert(t.prof20, t.prof21);
      return;
    }
  
    // Validate email format.
    const validEmail =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draftEmail.trim());
  
    if (!validEmail) {
      Alert.alert(t.prof22, t.prof23);
      return;
    }
  
    // Backend integration is still pending.
    Alert.alert(t.serviceUnavailable, t.prof19);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.profileHeader}>
        <TouchableOpacity
          style={styles.profileBackButton}
          onPress={handleCancel}
        >
          <Text style={styles.profileBackArrow}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.profileHeaderTitle}>
          {t.prof4}
        </Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.editProfileScroll}
      >

        {/* Profile Image */}
        <View style={styles.profileAvatarContainer}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarIcon}>👤</Text>
          </View>

          <TouchableOpacity style={styles.cameraButton}>
            <Text style={styles.cameraIcon}>📷</Text>
          </TouchableOpacity>
        </View>

        {/* Full Name */}
        <View style={styles.editProfileField}>
          <Text style={styles.editProfileLabel}>
            {t.prof7}
          </Text>

          <TextInput
            style={styles.editProfileInput}
            value={draftName}
            onChangeText={setDraftName}
            placeholder={t.prof8}
            placeholderTextColor="#999999"
          />
        </View>

        {/* Email */}
        <View style={styles.editProfileField}>
          <Text style={styles.editProfileLabel}>
            {t.prof9}
          </Text>

          <TextInput
            style={styles.editProfileInput}
            value={draftEmail}
            onChangeText={setDraftEmail}
            placeholder={t.prof10}
            placeholderTextColor="#999999"
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>

        {/* Phone */}
        <View style={styles.editProfileField}>
          <Text style={styles.editProfileLabel}>
            {t.prof11}
          </Text>

          <TextInput
            style={styles.editProfileInput}
            value={draftPhone}
            onChangeText={setDraftPhone}
            placeholder={t.prof12}
            placeholderTextColor="#999999"
            keyboardType="phone-pad"
          />
        </View>

        {/* Password */}
        <View style={styles.editProfileField}>
          <Text style={styles.editProfileLabel}>
            {t.prof13}
          </Text>

          <View style={styles.editPasswordContainer}>
            <TextInput
              style={styles.editPasswordInput}
              value={draftPassword}
              onChangeText={setDraftPassword}
              placeholder={t.prof14}
              placeholderTextColor="#999999"
              secureTextEntry={!showDraftPassword}
            />

            <TouchableOpacity
              onPress={() =>
                setShowDraftPassword(previous => !previous)
              }
            >
              <Text style={styles.editPasswordToggle}>
                {showDraftPassword ? t.prof15 : t.prof16}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Save Changes */}
        <TouchableOpacity
          style={styles.saveProfileButton}
          onPress={handleSaveChanges}
        >
          <Text style={styles.saveProfileButtonText}>
            {t.prof17}
          </Text>
        </TouchableOpacity>

        {/* Cancel */}
        <TouchableOpacity
          style={styles.cancelProfileButton}
          onPress={handleCancel}
        >
          <Text style={styles.cancelProfileButtonText}>
            {t.prof18}
          </Text>
        </TouchableOpacity>

      </ScrollView>

      {renderBottomNavigation('profile')}

    </SafeAreaView>
  );
}
