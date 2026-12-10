import React from 'react';
import AuthCityFooter from './AuthCityFooter';
import {
  View, Text, TouchableOpacity, ScrollView,
  KeyboardAvoidingView, Platform,
} from 'react-native';

type LoginText = {
  welcome: string; signIn: string; email: string; password: string;
  remember: string; forgot: string; login: string;
  newUser: string; contact: string;
};
type AuthInput = React.ComponentType<{
  icon: string; placeholder: string; value: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'email-address';
  secureTextEntry?: boolean; showToggle?: boolean;
  onToggle?: () => void;
}>;
type Props = {
  styles: Record<string, any>;
  t: LoginText;
  email: string; setEmail: (value: string) => void;
  password: string; setPassword: (value: string) => void;
  showPassword: boolean; setShowPassword: (value: boolean) => void;
  rememberMe: boolean; setRememberMe: (value: boolean) => void;
  handleLogin: () => void;
  isLoggingIn?: boolean;
  onForgot: () => void; onContact: () => void;
  Logo: React.ComponentType;
  InputField: AuthInput;
  PrimaryButton: React.ComponentType<{title: string; onPress: () => void; disabled?: boolean}>;
  LanguageButton: React.ComponentType;
  BottomDecoration: React.ComponentType;
};

export default function LoginScreen({
  styles, t, email, setEmail, password, setPassword,
  showPassword, setShowPassword, rememberMe, setRememberMe,
  handleLogin, isLoggingIn = false, onForgot, onContact,
  Logo, InputField, PrimaryButton, LanguageButton,
}: Props) {
return (
  <KeyboardAvoidingView
    style={styles.flex}
    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
  >
    <View style={styles.flex}>
      <View style={styles.loginLanguageHeader}>
        <LanguageButton />
      </View>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.loginScrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.authHeader, { paddingTop: 4 }]}>
          <Logo />
        </View>

        <View style={styles.formContent}>
          <Text style={styles.heading}>{t.welcome}</Text>
          <Text style={styles.subtitle}>{t.signIn}</Text>

          <InputField
            icon="✉"
            placeholder={t.email}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
          />

          <InputField
            icon="▣"
            placeholder={t.password}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            showToggle
            onToggle={() => setShowPassword(!showPassword)}
          />

          <View style={styles.rememberRow}>
            <TouchableOpacity
              style={styles.rememberTouch}
              onPress={() => setRememberMe(!rememberMe)}
            >
              <View style={[styles.checkbox, rememberMe && styles.checkedBox]}>
                {rememberMe && (
                  <Text style={styles.checkmark}>✓</Text>
                )}
              </View>
              <Text style={styles.rememberText}>{t.remember}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => onForgot()}>
              <Text style={styles.forgotLink}>{t.forgot}</Text>
            </TouchableOpacity>
          </View>

          <PrimaryButton
            title={isLoggingIn ? 'Signing In...' : t.login}
            onPress={handleLogin}
            disabled={isLoggingIn}
          />

          <View style={styles.orLine}>
            <View style={styles.line} />
            <Text style={styles.orText}>{t.newUser}</Text>
            <View style={styles.line} />
          </View>

          <TouchableOpacity
            style={styles.outlineButton}
            onPress={() => onContact()}
          >
            <Text style={styles.outlineButtonText}>
              {t.contact}
            </Text>
          </TouchableOpacity>


        </View>
      </ScrollView>

      {/* Fixed Footer - Always at Screen Bottom */}
      <AuthCityFooter />
    </View>
  </KeyboardAvoidingView>
);
}
