import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert } from 'react-native';

type Props = {
  styles: any;
  t: any;
  Logo: React.ComponentType<any>;
  PrimaryButton: React.ComponentType<any>;
  onBack: () => void;
  onPhone: () => void;
  onEmail: () => void;
  supportMessage: string;
  setSupportMessage: (value: string) => void;
  handleSupport: () => void;
  associationPhone?: string | null;
  associationEmail?: string | null;
};

function ContactOption({
  styles,
  icon,
  title,
  detail,
  onPress,
}: {
  styles: any;
  icon: string;
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.contactOption} onPress={onPress}>
      <Text style={styles.contactIcon}>{icon}</Text>
      <View style={styles.contactTextContainer}>
        <Text style={styles.contactTitle}>{title}</Text>
        <Text style={styles.contactDetail}>{detail}</Text>
      </View>
      <Text style={styles.contactArrow}>›</Text>
    </TouchableOpacity>
  );
}

export default function ContactScreen({
  styles, t, Logo, PrimaryButton, onBack, onPhone, onEmail,
  supportMessage, setSupportMessage, handleSupport,
  associationPhone, associationEmail,
}: Props) {
  const C = { grey: '#71869A' };

  return (
    <View style={styles.flex}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={onBack}
      >
        <Text style={styles.backArrow}>‹</Text>
      </TouchableOpacity>

      <ScrollView
        contentContainerStyle={styles.contactContent}
        keyboardShouldPersistTaps="handled"
      >
        <Logo />

        <Text style={styles.headingCenter}>{t.contactTitle}</Text>
        <Text style={styles.description}>{t.contactDesc}</Text>

        <ContactOption
          styles={styles}
          icon="☎"
          title={t.call}
          detail={associationPhone || t.phoneMissing}
          onPress={onPhone}
        />

        <ContactOption
          styles={styles}
          icon="✉"
          title={t.emailUs}
          detail={associationEmail || t.emailMissing}
          onPress={onEmail}
        />

        <ContactOption
          styles={styles}
          icon="●"
          title={t.liveChat}
          detail={t.prof31}
          onPress={() =>
            Alert.alert('Service unavailable', 'Live chat has not been connected.')
          }
        />

        <Text style={styles.orDivider}>— {t.or} —</Text>

        <View style={styles.supportBox}>
          <Text style={styles.supportTitle}>{t.support}</Text>
          <Text style={styles.supportDescription}>{t.supportDesc}</Text>

          <TextInput
            style={styles.supportInput}
            placeholder={t.supportPlaceholder}
            placeholderTextColor={C.grey}
            multiline
            numberOfLines={3}
            value={supportMessage}
            onChangeText={setSupportMessage}
            textAlignVertical="top"
          />

          <PrimaryButton
            title={t.sendMessage}
            onPress={handleSupport}
          />
        </View>

        <TouchableOpacity
          style={styles.backLogin}
          onPress={onBack}
        >
          <Text style={styles.backLoginText}>{t.backLogin}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );

}
