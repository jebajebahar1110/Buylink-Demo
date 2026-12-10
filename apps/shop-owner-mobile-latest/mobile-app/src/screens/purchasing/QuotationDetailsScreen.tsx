import { translations } from '../../localization/translations';
import React from 'react';
import { SafeAreaView, View, Text, ScrollView, TouchableOpacity } from 'react-native';
type Quotation = { id: string; supplier: string; product: string; unitPrice: number; unit: string; validity: string; status: string };
type Props = { t: typeof translations.en;  styles: any; quotations: Quotation[]; selectedQuotationId: string; renderFlowHeader: (title: string, back: any) => React.ReactNode; renderBottomNavigation: (screen: any) => React.ReactNode; onRaiseQuestion: () => void; onMyQuestions: () => void; };
export default function QuotationDetailsScreen({ t, styles, quotations: demoQuotations, selectedQuotationId, renderFlowHeader, renderBottomNavigation, onRaiseQuestion, onMyQuestions }: Props) {

    const quotation = demoQuotations.find(item => item.id === selectedQuotationId);
    return (
      <SafeAreaView style={styles.safeArea}>
        {renderFlowHeader(t.pur069, 'quotations')}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
          {quotation ? (
            <View style={styles.requestCard}>
              <Text style={styles.requestTitle}>{quotation.supplier}</Text>
              <Text style={styles.requestMuted}>{t.pur028} {quotation.id}</Text>
              <Text style={styles.requestMuted}>{t.pur061} {quotation.product}</Text>
              <Text style={styles.requestAmount}>{t.pur062} Rs. {quotation.unitPrice} / {quotation.unit}</Text>
              <Text style={styles.requestMuted}>{t.pur063} {quotation.validity}</Text>
              <Text style={styles.requestMuted}>{t.pur064} {quotation.status} {t.pur065}</Text>
            </View>
          ) : <Text style={styles.requestMuted}>{t.pur066}</Text>}
          <TouchableOpacity style={styles.requestPrimary}
            onPress={() => { onRaiseQuestion(); }}>
            <Text style={styles.requestPrimaryText}>{t.pur067}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.confirmationBackButton} onPress={() => onMyQuestions()}>
            <Text style={styles.confirmationBackText}>{t.pur068}</Text>
          </TouchableOpacity>
        </ScrollView>
        {renderBottomNavigation('purchasingCycles')}
      </SafeAreaView>
    );
}
