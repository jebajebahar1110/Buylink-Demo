
import { translations } from '../../localization/translations';
import React from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
} from 'react-native';

type SharedProps = {
  styles: any;
  renderFlowHeader: (
    title: string,
    back: any
  ) => React.ReactNode;
  renderBottomNavigation: (
    screen: any
  ) => React.ReactNode;
};

type Props = SharedProps & {
  t: typeof translations.en;
  selectedQuotationId: string;
  questionCategory: 'Question' | 'Objection';
  setQuestionCategory: (
    value: 'Question' | 'Objection'
  ) => void;
  questionText: string;
  setQuestionText: (value: string) => void;
};

export default function RaiseQuestionScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  selectedQuotationId,
  questionCategory,
  setQuestionCategory,
  questionText,
  setQuestionText,
}: Props) {

  const handleSubmitQuestion = () => {

    // Validate quotation context.
    if (!selectedQuotationId.trim()) {
      Alert.alert(t.pur069, t.pur066);
      return;
    }

    // Validate empty and whitespace-only messages.
    if (!questionText.trim()) {
      Alert.alert(t.pur079, t.pur083);
      return;
    }

    // Preserve the existing character limit.
    if (questionText.length > 500) {
      Alert.alert(
        t.pur079,
        `500 ${t.pur080}`
      );
      return;
    }

    // Backend integration is still pending.
    // Nothing is submitted or saved.
    Alert.alert(t.pur051, t.pur084);
  };

  return (
    <SafeAreaView style={styles.safeArea}>

      {renderFlowHeader(
        t.pur082,
        'quotationDetails'
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={
          styles.requestScreenBody
        }
      >

        <View style={styles.requestInfoBox}>
          <Text style={styles.requestTitle}>
            Questions & Objections Unavailable
          </Text>

          <Text style={styles.requestMuted}>
            Submitting questions or objections is not currently supported by the BuyLink backend API.
          </Text>
        </View>

        {/* Question or Objection Type */}
        <Text style={styles.requestSectionTitle}>
          {t.pur078}
        </Text>

        <View style={styles.requestRow}>

          {(['Question', 'Objection'] as const).map(
            category => (
              <TouchableOpacity
                key={category}
                style={[
                  styles.questionTypeButton,
                  questionCategory === category &&
                    styles.questionTypeSelected,
                ]}
                onPress={() =>
                  setQuestionCategory(category)
                }
              >
                <Text
                  style={
                    questionCategory === category
                      ? styles.questionTypeTextSelected
                      : styles.questionTypeText
                  }
                >
                  {category === 'Question'
                    ? t.pur120
                    : t.pur121}
                </Text>
              </TouchableOpacity>
            )
          )}

        </View>

        {/* Message */}
        <Text
          style={[
            styles.requestSectionTitle,
            { marginTop: 18 },
          ]}
        >
          {t.pur079}
        </Text>

        <TextInput
          style={styles.questionInput}
          multiline
          textAlignVertical="top"
          maxLength={500}
          placeholder={t.pur083}
          placeholderTextColor="#71869A"
          value={questionText}
          onChangeText={setQuestionText}
        />

        {/* Character Counter */}
        <Text style={styles.requestMuted}>
          {questionText.length}/500 {t.pur080}
        </Text>

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.requestPrimary, { opacity: 0.5 }]}
          disabled={true}
          onPress={handleSubmitQuestion}
        >
          <Text style={styles.requestPrimaryText}>
            Submission Unavailable (Backend Not Supported)
          </Text>
        </TouchableOpacity>

      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}

    </SafeAreaView>
  );
}
