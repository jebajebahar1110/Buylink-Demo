import React from 'react';
import AuthCityFooter from './AuthCityFooter';
import { View, Text, ScrollView } from 'react-native';

type Props = {
  styles: Record<string, any>;
  t: Record<string, string>;
  Logo: React.ComponentType;
  InputField: React.ComponentType<any>;
  PrimaryButton: React.ComponentType<{title: string; onPress: () => void}>;
  BottomDecoration: React.ComponentType;
  onBack: () => void;
  newPassword: string;
  setNewPassword: (value: string) => void;
  showNewPassword: boolean;
  setShowNewPassword: (value: boolean) => void;
  confirmPassword: string;
  setConfirmPassword: (value: string) => void;
  showConfirmPassword: boolean;
  setShowConfirmPassword: (value: boolean) => void;
  handleResetPassword: () => void;
};

export default function ResetPasswordScreen({
  styles, t, Logo, InputField, PrimaryButton, newPassword, setNewPassword, showNewPassword, setShowNewPassword, confirmPassword, setConfirmPassword, showConfirmPassword, setShowConfirmPassword, handleResetPassword
}: Props) {
  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.secondaryContent} keyboardShouldPersistTaps="handled">
        <Logo />

        <Text style={styles.headingCenter}>{t.resetTitle}</Text>
        <Text style={styles.description}>{t.resetDesc}</Text>

        <InputField
          icon="▣"
          placeholder={t.newPassword}
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry={!showNewPassword}
          showToggle
          onToggle={() => setShowNewPassword(!showNewPassword)}
        />

        <InputField
          icon="▣"
          placeholder={t.confirmPassword}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry={!showConfirmPassword}
          showToggle
          onToggle={() =>
            setShowConfirmPassword(!showConfirmPassword)
          }
        />

        <View style={styles.requirements}>
          <Text style={styles.requirementText}>
            ☑  {t.minChars}
          </Text>
          <Text style={styles.requirementText}>
            ☑  {t.letterNumber}
          </Text>
        </View>

        <PrimaryButton
          title={t.reset}
          onPress={handleResetPassword}
        />
      </ScrollView>

      <AuthCityFooter />
    </View>
  );
}
