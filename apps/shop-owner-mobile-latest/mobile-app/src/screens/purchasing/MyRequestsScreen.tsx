import { translations } from '../../localization/translations';
import React, { useEffect, useState } from 'react';
import { PurchasingService, type NextCycleDemand } from '../../services/purchasingService';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import Header from '../../components/Header';

export type PurchaseRequest = {
  id?: number;
  reference: string;
  cycleId: number;
  cycleName?: string;
  createdAt: string;
  status: string;
  backendStatus?: string;
  reviewedBy?: number | null;
  lockedAt?: string | null;
  notes: string;
  items: {
    id: number;
    productId?: number;
    name: string;
    price: number;
    quantity: number;
    approvedQuantity?: number | null;
    itemStatus?: string;
    remarks?: string | null;
    image: string;
    unitCode?: string;
  }[];
  changeRequests?: any[];
};

const requestTotal = (request: PurchaseRequest) =>
  request.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

type Props = {
  t: typeof translations.en;
  styles: any;
  myRequests: PurchaseRequest[];
  onBack: () => void;
  onBrowseCycles: () => void;
  onOpenRequest: (reference: string) => void;
  onUseDemand: (demand: NextCycleDemand) => void;
  bottomNavigation: React.ReactNode;
  onRefresh?: () => void;
  isLoading?: boolean;
  loadError?: string | null;
};

export default function MyRequestsScreen({
  t,
  styles,
  myRequests,
  onBack,
  onBrowseCycles,
  onOpenRequest,
  onUseDemand,
  bottomNavigation,
  onRefresh,
  isLoading,
  loadError,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [demand, setDemand] = useState<NextCycleDemand[]>([]);
  const [demandLoading, setDemandLoading] = useState(true);
  const [demandError, setDemandError] = useState(false);
  const [demandRefresh, setDemandRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    PurchasingService.getNextCycleDemand().then(rows => {
      if (active) setDemand(rows);
    }).catch(() => {
      if (active) setDemandError(true);
    }).finally(() => {
      if (active) setDemandLoading(false);
    });
    return () => { active = false; };
  }, [demandRefresh]);

  const refresh = () => {
    setDemandError(false);
    setDemandLoading(true);
    setDemandRefresh(value => value + 1);
    onRefresh?.();
  };

  const query = search.trim().toLowerCase();
  const visibleRequests = myRequests.filter(req => {
    const matchesSearch =
      !query ||
      `${req.reference} ${req.cycleName || ''} ${req.items.map(i => i.name).join(' ')}`
        .toLowerCase()
        .includes(query);
    const reqStatus = String(req.backendStatus || req.status || '').toUpperCase();
    const matchesStatus = statusFilter === 'ALL' || reqStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title={t.pur060} onBack={onBack} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.requestScreenBody}
        refreshControl={<RefreshControl refreshing={!!isLoading || demandLoading} onRefresh={refresh} />}
      >
        <Text style={styles.availableProductsTitle}>Next-cycle requests</Text>
        {demandLoading && <ActivityIndicator />}
        {demandError && (
          <TouchableOpacity onPress={refresh}>
            <Text style={styles.requestLink}>Could not load next-cycle requests. Tap to retry.</Text>
          </TouchableOpacity>
        )}
        {!demandLoading && !demandError && demand.length === 0 && <Text>No next-cycle requests yet.</Text>}
        {demand.map(row => (
          <View key={row.id} style={styles.quantityProductCard}>
            <Text style={styles.requestTitle}>
              {({ PENDING: 'Pending', SCHEDULED: 'Scheduled', CYCLE_OPENED: 'Cycle Opened',
                SUBMITTED: 'Submitted', CYCLE_CLOSED: 'Cycle Closed' })[row.status]}
            </Text>
            {row.status === 'SCHEDULED' && row.request_open_at &&
              <Text>Opens {new Date(row.request_open_at).toLocaleString()}</Text>}
            {row.items.map(item => (
              <Text key={item.product_id}>{item.product_name} × {item.requested_quantity}</Text>
            ))}
            {row.status === 'CYCLE_OPENED' && (
              <TouchableOpacity onPress={() => onUseDemand(row)}>
                <Text style={styles.requestLink}>Prepare Official Purchase Request</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
        <Text style={styles.availableProductsTitle}>Official purchase requests</Text>
        <View style={{ marginBottom: 12 }}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by request, cycle, or product..."
            placeholderTextColor="#8BA0AE"
            style={[styles.reviewNotesInput, { minHeight: 42, marginBottom: 8 }]}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {['ALL', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED'].map(status => (
              <TouchableOpacity
                key={status}
                onPress={() => setStatusFilter(status)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 14,
                  backgroundColor: statusFilter === status ? '#078C96' : '#E7EEF4',
                }}
              >
                <Text style={{ color: statusFilter === status ? '#FFFFFF' : '#32485B', fontSize: 12, fontWeight: '600' }}>
                  {status === 'ALL' ? 'All' : status}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <Text style={styles.requestSectionTitle}>
          {t.pur054} ({visibleRequests.length === 0 ? '0' : visibleRequests.length})
        </Text>

        {loadError ? (
          <View style={[styles.requestCard, { borderColor: '#D92D20', borderWidth: 1 }]}>
            <Text style={[styles.requestTitle, { color: '#B42318' }]}>Unable to load requests</Text>
            <Text style={styles.requestMuted}>{loadError}</Text>
            {onRefresh && (
              <TouchableOpacity style={[styles.requestPrimary, { marginTop: 10 }]} onPress={onRefresh}>
                <Text style={styles.requestPrimaryText}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        {isLoading && myRequests.length === 0 ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#078C96" />
          </View>
        ) : !loadError && visibleRequests.length === 0 ? (
          <View style={styles.requestCard}>
            <Text style={styles.requestMuted}>{t.pur055}</Text>
            <TouchableOpacity style={styles.requestPrimary} onPress={() => onBrowseCycles()}>
              <Text style={styles.requestPrimaryText}>{t.pur056}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          visibleRequests.map(request => (
            <TouchableOpacity
              key={request.reference}
              style={styles.requestCard}
              onPress={() => onOpenRequest(request.reference)}
            >
              <View style={styles.requestRow}>
                <Text style={styles.requestTitle}>{request.reference}</Text>
                <Text style={styles.requestStatus}>{request.status || t.pur057}</Text>
              </View>
              <Text style={styles.requestMuted}>
                {request.cycleName ? `${request.cycleName} · ` : `${t.pur039} ${request.cycleId} · `}
                {request.createdAt}
              </Text>
              <Text style={styles.requestMuted}>
                {request.items.length} {t.pur058}
              </Text>
              {requestTotal(request) > 0 && (
                <Text style={styles.requestAmount}>Rs. {requestTotal(request).toLocaleString()}</Text>
              )}
              <Text style={styles.requestLink}>{t.pur059}</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
      {bottomNavigation}
    </SafeAreaView>
  );
}
