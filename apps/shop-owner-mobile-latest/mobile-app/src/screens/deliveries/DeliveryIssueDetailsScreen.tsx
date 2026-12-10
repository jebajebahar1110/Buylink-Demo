import { translations } from '../../localization/translations';
import type { Screen } from '../../types/navigation';
import React from 'react';
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity } from 'react-native';

type Props = {
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: (title: string, back: Screen) => React.ReactNode;
  renderBottomNavigation: (screen: 'dashboard' | 'products' | 'purchasingCycles' | 'profile') => React.ReactNode;
  demoDeliveries: any[];
  setSelectedDeliveryId: (value: string) => void;
  setScreen: (value: any) => void;
  selectedDeliveryId: string;
  confirmedDeliveryIds: string[];
  issueType: 'Missing Products' | 'Damaged Products';
  setIssueType: (value: 'Missing Products' | 'Damaged Products') => void;
  issueSelectedProducts: string[];
  setIssueSelectedProducts: React.Dispatch<React.SetStateAction<string[]>>;
  issueDescription: string;
  setIssueDescription: (value: string) => void;
  setDeliveryIssueReports: React.Dispatch<React.SetStateAction<any[]>>;
  setSelectedDeliveryIssueId: (value: string) => void;
  selectedDeliveryIssueId: string;
  deliveryIssueReports: any[];
};

export default function DeliveryIssueDetailsScreen({t, styles, renderFlowHeader, renderBottomNavigation, setScreen, selectedDeliveryIssueId, deliveryIssueReports}: Props) {
  const render = () => {
    const issue = deliveryIssueReports.find(item => item.id === selectedDeliveryIssueId);
    return (
      <SafeAreaView style={styles.safeArea}>
        {renderFlowHeader(t.deliveryUi25, 'myDeliveries')}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
          <View style={[styles.requestInfoBox, { backgroundColor: '#FDE9EC' }]}>
            <Text style={[styles.requestTitle, { color: '#BD2539', fontSize: 18 }]}>{t.deliveryUi25}</Text>
            <Text style={styles.requestMuted}>{t.deliveryUi26}</Text>
          </View>
          {issue ? <View style={styles.requestCard}>
            <Text style={styles.requestMuted}>{t.deliveryUi27} {issue.id}</Text>
            <Text style={styles.requestMuted}>{t.deliveryUi28} {issue.deliveryId}</Text>
            <Text style={styles.requestMuted}>{t.deliveryUi29} {issue.createdAt}</Text>
            <Text style={styles.requestMuted}>{t.deliveryUi30} {issue.products.join(', ')}</Text>
            <Text style={styles.requestMuted}>{t.deliveryUi31} {issue.type === 'Missing Products' ? t.deliveryUi54 : issue.type === 'Damaged Products' ? t.deliveryUi55 : issue.type}</Text>
            <Text style={styles.requestMuted}>{t.deliveryUi32} {issue.description}</Text>
            <Text style={styles.requestMuted}>{t.deliveryUi16} {issue.status}</Text>
          </View> : <Text style={styles.requestMuted}>{t.deliveryUi33}</Text>}
          <TouchableOpacity style={styles.requestPrimary} onPress={() => setScreen('myDeliveries')}>
            <Text style={styles.requestPrimaryText}>{t.deliveryUi34}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.deliveryOutlineButton} onPress={() => setScreen('paymentInformation')}>
            <Text style={styles.deliveryOutlineText}>{t.deliveryUi35}</Text>
          </TouchableOpacity>
        </ScrollView>
        {renderBottomNavigation('purchasingCycles')}
      </SafeAreaView>
    );
  };
  return render();
}
