import { translations } from '../../localization/translations';
import { View, Text, TouchableOpacity, ScrollView, SafeAreaView } from 'react-native';

export default function ApprovalDetailsScreen({t, styles, renderFlowHeader, renderBottomNavigation, demoApprovals, selectedApprovalId, setScreen}: { t: typeof translations.en; styles: any; renderFlowHeader: any; renderBottomNavigation: any; demoApprovals: {id:string;cycle:string;supplier:string;product:string;price:number;status:string}[]; selectedApprovalId: any; setScreen: any }) {
  const render = () => {
    const approval = demoApprovals.find(item => item.id === selectedApprovalId);
    return (
      <SafeAreaView style={styles.safeArea}>
        {renderFlowHeader(t.pur094, 'collectiveApproval')}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
          {approval ? (
            <View style={styles.requestCard}>
              <Text style={styles.requestTitle}>{approval.supplier}</Text>
              <Text style={styles.requestMuted}>{t.pur028} {approval.id}</Text>
              <Text style={styles.requestMuted}>{t.pur088} {approval.cycle}</Text>
              <Text style={styles.requestMuted}>{t.pur061} {approval.product}</Text>
              <Text style={styles.requestAmount}>{t.pur089} Rs. {approval.price} / {t.pur042}</Text>
              <Text style={styles.requestMuted}>{t.pur064} {approval.status}</Text>
            </View>
          ) : <Text style={styles.requestMuted}>{t.pur090}</Text>}
          <View style={styles.requestInfoBox}>
            <Text style={styles.requestTitle}>{t.pur091}</Text>
            <Text style={styles.requestMuted}>{t.pur092}</Text>
          </View>
          <TouchableOpacity style={styles.requestPrimary} onPress={() => setScreen('approvalResult')}>
            <Text style={styles.requestPrimaryText}>{t.pur093}</Text>
          </TouchableOpacity>
        </ScrollView>
        {renderBottomNavigation('purchasingCycles')}
      </SafeAreaView>
    );
  };
  return render();
}
