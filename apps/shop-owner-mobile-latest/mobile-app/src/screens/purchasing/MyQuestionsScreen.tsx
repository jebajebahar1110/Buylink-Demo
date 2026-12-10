import { translations } from '../../localization/translations';
import React from 'react';
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity } from 'react-native';

type Question = { id: string; quotationId: string; category: string; message: string; createdAt: string };
type SharedProps = {
  styles: any;
  renderFlowHeader: (title: string, back: any) => React.ReactNode;
  renderBottomNavigation: (screen: any) => React.ReactNode;
};
type Props = SharedProps & { t: typeof translations.en;
  submittedQuestions: Question[];
  setSelectedQuestionId: (value: string) => void;
  onNavigate: (screen: any) => void;
};
export default function MyQuestionsScreen({ t, styles, renderFlowHeader, renderBottomNavigation, submittedQuestions, setSelectedQuestionId, onNavigate }: Props) {
  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.pur068, 'quotations')}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
      <Text style={styles.requestSectionTitle}>
  {t.pur110} ({submittedQuestions.length === 0
    ? '—'
    : submittedQuestions.length})
</Text>
        {submittedQuestions.length === 0 ? (
          <View style={styles.requestCard}>
            <Text style={styles.requestTitle}>Questions & Objections Unavailable</Text>
            <Text style={styles.requestMuted}>
              Shop Owner question and objection submissions are not currently supported by the BuyLink backend API.
            </Text>
          </View>
        ) : submittedQuestions.map(item => (
          <TouchableOpacity style={styles.requestCard} key={item.id}
            onPress={() => { setSelectedQuestionId(item.id); onNavigate('questionDetails'); }}>
            <View style={styles.requestRow}>
              <Text style={styles.requestTitle}>{item.category}</Text>
              <Text style={styles.requestStatusPending}>
               {t.catUnavailable}
              </Text>
            </View>
            <Text style={styles.requestMuted}>{item.quotationId} · {item.createdAt}</Text>
            <Text style={[styles.requestMuted, { marginTop: 10 }]}>{item.message}</Text>
            <Text style={styles.requestLink}>{t.pur113}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.requestPrimary} onPress={() => onNavigate('quotations')}>
          <Text style={styles.requestPrimaryText}>{t.pur114}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.confirmationBackButton} onPress={() => onNavigate('collectiveApproval')}>
          <Text style={styles.confirmationBackText}>{t.pur115}</Text>
        </TouchableOpacity>
      </ScrollView>
      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );


  // SO-25: Local question detail; server-side responses are not simulated as real.
}
