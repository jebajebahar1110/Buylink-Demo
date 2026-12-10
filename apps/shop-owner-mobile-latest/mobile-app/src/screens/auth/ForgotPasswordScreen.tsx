import React from 'react';
import AuthCityFooter from './AuthCityFooter';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';

type Props = {
  styles: Record<string, any>;
  t: Record<string, string>;
  Logo: React.ComponentType;
  InputField: React.ComponentType<any>;
  PrimaryButton: React.ComponentType<{title: string; onPress: () => void}>;
  BottomDecoration: React.ComponentType;
  onBack: () => void;
  email: string;
  setEmail: (value: string) => void;
  handleForgotPassword: () => void;
};

export default function ForgotPasswordScreen({
  styles, t, Logo, InputField, PrimaryButton, onBack, email, setEmail, handleForgotPassword
}: Props) {
  return (
    <View style={styles.flex}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => onBack()}
      >
        <Text style={styles.backArrow}>‹</Text>
      </TouchableOpacity>

      <ScrollView style={styles.flex} contentContainerStyle={styles.secondaryContent} keyboardShouldPersistTaps="handled">
        <Logo />

        <Text style={styles.headingCenter}>{t.forgotTitle}</Text>
        <Text style={styles.description}>{t.forgotDesc}</Text>

        <InputField
          icon="✉"
          placeholder={t.email}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
        />

        <PrimaryButton
          title={t.sendLink}
          onPress={handleForgotPassword}
        />

        <TouchableOpacity
          style={styles.backLogin}
          onPress={() => onBack()}
        >
          <Text style={styles.backLoginText}>{t.backLogin}</Text>
        </TouchableOpacity>
      </ScrollView>

      <AuthCityFooter />
    </View>
  );
}
