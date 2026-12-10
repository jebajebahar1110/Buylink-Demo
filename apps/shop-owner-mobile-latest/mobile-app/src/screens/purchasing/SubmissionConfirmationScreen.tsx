import { translations } from '../../localization/translations';
import React from 'react';
import { SafeAreaView, View, Text, TouchableOpacity, ScrollView } from 'react-native';

type Props = {
  t: typeof translations.en;
  styles: any;
  submittedRequestRef?: string;
  submittedCycleName?: string;
  onRequests: () => void;
  onDashboard: () => void;
};

export default function SubmissionConfirmationScreen({
  t,
  styles,
  submittedRequestRef,
  submittedCycleName,
  onRequests,
  onDashboard,
}: Props) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.confirmationContainer}>
        <Text style={{ fontSize: 44, marginBottom: 12 }}>✓</Text>
        <Text style={styles.confirmationTitle}>{t.pur116}</Text>
        {submittedRequestRef ? (
          <Text style={[styles.confirmationReference, { marginBottom: 8 }]}>
            {submittedRequestRef}{submittedCycleName ? ` · ${submittedCycleName}` : ''}
          </Text>
        ) : null}
        <Text style={styles.confirmationMessage}>{t.pur117}</Text>

        <View style={styles.confirmationActions}>
          <TouchableOpacity style={styles.requestPrimary} onPress={() => onRequests()}>
            <Text style={styles.requestPrimaryText}>{t.pur118}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.confirmationBackButton} onPress={() => onDashboard()}>
            <Text style={styles.confirmationBackText}>{t.pur119}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
