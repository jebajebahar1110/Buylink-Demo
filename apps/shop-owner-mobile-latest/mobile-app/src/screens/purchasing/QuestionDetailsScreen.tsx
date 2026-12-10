import { translations } from '../../localization/translations';
import { View, Text, TouchableOpacity, ScrollView, SafeAreaView } from 'react-native';

export default function QuestionDetailsScreen({t, styles, renderFlowHeader, renderBottomNavigation, submittedQuestions, selectedQuestionId, setScreen}: { t: typeof translations.en; styles: any; renderFlowHeader: any; renderBottomNavigation: any; submittedQuestions: {id:string;quotationId:string;category:string;message:string;createdAt:string}[]; selectedQuestionId: any; setScreen: any }) {
  const render = () => {
    const question = submittedQuestions.find(item => item.id === selectedQuestionId);
    return (
      <SafeAreaView style={styles.safeArea}>
        {renderFlowHeader(t.pur036, 'myQuestions')}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
          {question ? (
            <View style={styles.requestCard}>
              <View style={styles.requestRow}>
                <Text style={styles.requestTitle}>{question.category}</Text>
                <Text style={styles.requestStatusPending}>{t.pur019}</Text>
              </View>
              <Text style={styles.requestMuted}>{t.pur028} {question.id}</Text>
              <Text style={styles.requestMuted}>{t.pur029} {question.quotationId}</Text>
              <Text style={styles.requestMuted}>{t.pur030} {question.createdAt}</Text>
              <Text style={styles.requestSectionTitle}>{t.pur031}</Text>
              <Text style={styles.requestMuted}>{question.message}</Text>
              <View style={[styles.requestInfoBox, { marginTop: 18 }]}>
                <Text style={styles.requestTitle}>{t.pur032}</Text>
                <Text style={styles.requestMuted}>{t.pur033}</Text>
              </View>
            </View>
          ) : <Text style={styles.requestMuted}>{t.pur034}</Text>}
          <TouchableOpacity style={styles.requestPrimary} onPress={() => setScreen('collectiveApproval')}>
            <Text style={styles.requestPrimaryText}>{t.pur035}</Text>
          </TouchableOpacity>
        </ScrollView>
        {renderBottomNavigation('purchasingCycles')}
      </SafeAreaView>
    );
  };
  return render();
}
