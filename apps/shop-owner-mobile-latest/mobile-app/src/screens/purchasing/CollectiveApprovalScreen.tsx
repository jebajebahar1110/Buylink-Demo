import { translations } from '../../localization/translations';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
} from 'react-native';

export default function CollectiveApprovalScreen({
  t,
  styles,
  renderFlowHeader,
  renderBottomNavigation,
  demoApprovals,
  setSelectedApprovalId,
  setScreen,
}: {
  t: typeof translations.en;
  styles: any;
  renderFlowHeader: any;
  renderBottomNavigation: any;
  demoApprovals: {
    id: string;
    cycle: string;
    supplier: string;
    product: string;
    price: number;
    status: string;
  }[];
  setSelectedApprovalId: any;
  setScreen: any;
}) {
  return (
    <SafeAreaView style={styles.safeArea}>
      {renderFlowHeader(t.pur021, 'myQuestions')}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
      >
        <View style={styles.requestInfoBox}>
          <Text style={styles.requestTitle}>
            {t.pur016}
          </Text>

          {demoApprovals.length === 0 && (
            <Text style={styles.requestMuted}>
              {t.pur017}
            </Text>
          )}
        </View>

        <Text style={styles.requestSectionTitle}>
          {t.pur018} (
          {demoApprovals.length === 0
            ? '—'
            : demoApprovals.length}
          )
        </Text>

        {demoApprovals.map(item => (
          <TouchableOpacity
            key={item.id}
            style={styles.requestCard}
            onPress={() => {
              setSelectedApprovalId(item.id);
              setScreen('approvalDetails');
            }}
          >
            <View style={styles.requestRow}>
              <Text style={styles.requestTitle}>
                {item.supplier}
              </Text>

              <Text style={styles.requestStatusPending}>
                {t.pur019}
              </Text>
            </View>

            <Text style={styles.requestMuted}>
              {item.cycle} · {item.product}
            </Text>

            <Text style={styles.requestAmount}>
              Rs. {item.price} / {t.pur042}
            </Text>

            <Text style={styles.requestLink}>
              {t.pur020}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}