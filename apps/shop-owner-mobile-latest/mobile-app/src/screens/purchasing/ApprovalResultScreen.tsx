import { translations } from '../../localization/translations';
import { View, Text, TouchableOpacity, ScrollView, SafeAreaView } from 'react-native';

export default function ApprovalResultScreen({t, styles, renderFlowHeader, renderBottomNavigation, demoApprovals, selectedApprovalId, setScreen}: { t: typeof translations.en; styles: any; renderFlowHeader: any; renderBottomNavigation: any; demoApprovals: {id:string;cycle:string;supplier:string;product:string;price:number;status:string}[]; selectedApprovalId: any; setScreen: any }) {
  const render = () => {
    const approval = demoApprovals.find(item => item.id === selectedApprovalId);
    return (
      <SafeAreaView style={styles.safeArea}>
        {renderFlowHeader(t.pur075, 'approvalDetails')}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
          <View style={styles.requestInfoBox}>
            <Text style={styles.requestTitle}>{t.pur070}</Text>
            <Text style={styles.requestMuted}>{t.pur071}</Text>
          </View>
          <View style={styles.requestCard}>
            <Text style={styles.requestTitle}>{approval?.supplier ?? 'No selection'}</Text>
            <Text style={styles.requestMuted}>{t.pur028} {approval?.id ?? '—'}</Text>
            <Text style={styles.requestMuted}>{t.pur072}</Text>
          </View>
          <TouchableOpacity style={styles.requestPrimary} onPress={() => setScreen('collectiveApproval')}>
            <Text style={styles.requestPrimaryText}>{t.pur073}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.confirmationBackButton} onPress={() => setScreen('myPurchaseOrders')}>
            <Text style={styles.confirmationBackText}>{t.pur074}</Text>
          </TouchableOpacity>
        </ScrollView>
        {renderBottomNavigation('purchasingCycles')}
      </SafeAreaView>
    );
  };
  return render();
}
