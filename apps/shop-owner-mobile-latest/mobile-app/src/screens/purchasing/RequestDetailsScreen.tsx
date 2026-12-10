import { translations } from '../../localization/translations';
import React, { useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import Header from '../../components/Header';
import type { PurchaseRequest } from './MyRequestsScreen';
import type { BackendChangeRequest, BackendRequestHistory } from '../../types/purchasing';

export type { PurchaseRequest };

const requestTotal = (request: PurchaseRequest) =>
  request.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

type Props = {
  t: typeof translations.en;
  styles: any;
  myRequests: PurchaseRequest[];
  selectedRequestRef: string;
  cycleStatus?: string;
  requestHistory?: BackendRequestHistory[];
  changeRequests?: BackendChangeRequest[];
  isLoadingMeta?: boolean;
  isActionBusy?: boolean;
  onBack: () => void;
  onEditRequest?: (request: PurchaseRequest) => void;
  onCancelRequest?: (request: PurchaseRequest) => Promise<void> | void;
  onSubmitChangeRequest?: (
    request: PurchaseRequest,
    reason: string,
    updates: Array<{ request_item_id: number; requested_quantity: number }>
  ) => Promise<void> | void;
  onConsolidatedDemand: () => void;
  bottomNavigation: React.ReactNode;
};

export default function RequestDetailsScreen({
  t,
  styles,
  myRequests,
  selectedRequestRef,
  cycleStatus,
  requestHistory = [],
  changeRequests = [],
  isLoadingMeta = false,
  isActionBusy = false,
  onBack,
  onEditRequest,
  onCancelRequest,
  onSubmitChangeRequest,
  onConsolidatedDemand,
  bottomNavigation,
}: Props) {
  const [changeFormOpen, setChangeFormOpen] = useState(false);
  const [changeReason, setChangeReason] = useState('');
  const [changeQtys, setChangeQtys] = useState<Record<number, string>>({});

  const request = myRequests.find(item => item.reference === selectedRequestRef);
  const backendStatus = String(request?.backendStatus || request?.status || '').toUpperCase();
  const isCycleOpen = !cycleStatus || String(cycleStatus).toUpperCase() === 'OPEN';
  const canEditOrCancel = Boolean(
    request &&
      ['DRAFT', 'SUBMITTED'].includes(backendStatus) &&
      !request.reviewedBy &&
      !request.lockedAt &&
      isCycleOpen
  );
  const canRequestChange = Boolean(
    request &&
      onSubmitChangeRequest &&
      ['SUBMITTED', 'APPROVED'].includes(backendStatus) &&
      isCycleOpen &&
      !changeRequests.some(cr => ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'].includes(String(cr.status).toUpperCase()))
  );

  const confirmCancel = () => {
    if (!request || !onCancelRequest || isActionBusy) return;
    Alert.alert(
      'Cancel Purchase Request',
      `Are you sure you want to cancel ${request.reference}? This cannot be undone.`,
      [
        { text: 'Keep Request', style: 'cancel' },
        { text: 'Cancel Request', style: 'destructive', onPress: () => { void onCancelRequest(request); } },
      ]
    );
  };

  const handleSendChangeRequest = async () => {
    if (!request || !onSubmitChangeRequest) return;
    const trimmedReason = changeReason.trim();
    if (!trimmedReason) {
      Alert.alert('Reason Required', 'Please enter a reason for the change request.');
      return;
    }
    const updates = request.items
      .filter(it => it.id && changeQtys[it.id] !== undefined && changeQtys[it.id].trim() !== '')
      .map(it => ({
        request_item_id: it.id,
        requested_quantity: Number(changeQtys[it.id]),
      }))
      .filter(u => Number.isFinite(u.requested_quantity) && u.requested_quantity > 0);
    if (updates.length === 0) {
      Alert.alert('Quantity Update Required', 'Enter at least one updated positive item quantity.');
      return;
    }
    await onSubmitChangeRequest(request, trimmedReason, updates);
    setChangeFormOpen(false);
    setChangeReason('');
    setChangeQtys({});
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title={t.pur045} onBack={onBack} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.requestScreenBody}>
        {!request ? (
          <Text style={styles.requestMuted}>{t.pur037}</Text>
        ) : (
          <>
            <View style={styles.requestCard}>
              <View style={styles.requestRow}>
                <Text style={styles.requestTitle}>{request.reference}</Text>
                <Text style={styles.requestStatus}>{request.status}</Text>
              </View>
              <Text style={styles.requestMuted}>{t.pur038} {request.createdAt}</Text>
              <Text style={styles.requestMuted}>
                {request.cycleName ? `${request.cycleName} (#${request.cycleId})` : `${t.pur039} ${request.cycleId}`}
              </Text>
              {request.notes ? <Text style={styles.requestMuted}>{t.pur043} {request.notes}</Text> : null}
            </View>

            {canEditOrCancel && (
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                {onEditRequest && (
                  <TouchableOpacity
                    style={[styles.requestPrimary, { flex: 1, marginTop: 0 }, isActionBusy && { opacity: 0.5 }]}
                    disabled={isActionBusy}
                    onPress={() => onEditRequest(request)}
                  >
                    <Text style={styles.requestPrimaryText}>
                      {backendStatus === 'DRAFT' ? 'Edit Draft' : 'Edit Request'}
                    </Text>
                  </TouchableOpacity>
                )}
                {onCancelRequest && (
                  <TouchableOpacity
                    style={[styles.confirmationBackButton, { flex: 1, borderColor: '#D92D20' }, isActionBusy && { opacity: 0.5 }]}
                    disabled={isActionBusy}
                    onPress={confirmCancel}
                  >
                    <Text style={[styles.confirmationBackText, { color: '#B42318' }]}>Cancel Request</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <Text style={styles.requestSectionTitle}>{t.pur040}</Text>
            {request.items.map(item => {
              const unitLabel = item.unitCode || 'units';
              return (
                <View key={item.id} style={styles.requestCard}>
                  <View style={styles.requestRow}>
                    <Text style={styles.requestTitle}>{item.image}  {item.name}</Text>
                    {item.itemStatus ? <Text style={styles.requestMuted}>{item.itemStatus}</Text> : null}
                  </View>
                  <Text style={styles.requestMuted}>
                    Requested: {item.quantity} {unitLabel}
                    {item.approvedQuantity !== null && item.approvedQuantity !== undefined
                      ? ` · Approved: ${item.approvedQuantity} ${unitLabel}`
                      : ''}
                  </Text>
                  {item.remarks ? <Text style={styles.requestMuted}>Remarks: {item.remarks}</Text> : null}
                </View>
              );
            })}

            <View style={styles.requestCard}>
              <View style={styles.requestRow}>
                <Text style={styles.requestTitle}>{t.pur004}</Text>
                {requestTotal(request) > 0 ? (
                  <Text style={styles.requestAmount}>Rs. {requestTotal(request).toLocaleString()}</Text>
                ) : (
                  <Text style={styles.requestAmount}>
                    {Math.round(request.items.reduce((s, i) => s + i.quantity, 0) * 1000) / 1000} total units
                  </Text>
                )}
              </View>
            </View>

            {canRequestChange && (
              <View style={styles.requestCard}>
                <TouchableOpacity
                  style={[styles.confirmationBackButton, { marginBottom: changeFormOpen ? 10 : 0 }]}
                  disabled={isActionBusy}
                  onPress={() => setChangeFormOpen(prev => !prev)}
                >
                  <Text style={styles.confirmationBackText}>
                    {changeFormOpen ? 'Close Change Request Form' : 'Request Quantity Change'}
                  </Text>
                </TouchableOpacity>

                {changeFormOpen && (
                  <View>
                    <TextInput
                      placeholder="Change reason (required)"
                      placeholderTextColor="#8BA0AE"
                      value={changeReason}
                      onChangeText={setChangeReason}
                      style={[styles.reviewNotesInput, { minHeight: 42, marginBottom: 8 }]}
                    />
                    {request.items.map(it => (
                      <View key={`cr-${it.id}`} style={{ marginBottom: 8 }}>
                        <Text style={styles.requestMuted}>
                          {it.name} (Current: {it.quantity} {it.unitCode || 'units'})
                        </Text>
                        <TextInput
                          placeholder="New requested quantity"
                          placeholderTextColor="#8BA0AE"
                          keyboardType="decimal-pad"
                          value={changeQtys[it.id] ?? ''}
                          onChangeText={val => setChangeQtys(prev => ({ ...prev, [it.id]: val }))}
                          style={[styles.reviewNotesInput, { minHeight: 38, marginTop: 4 }]}
                        />
                      </View>
                    ))}
                    <TouchableOpacity
                      style={[styles.requestPrimary, isActionBusy && { opacity: 0.6 }]}
                      disabled={isActionBusy}
                      onPress={() => { void handleSendChangeRequest(); }}
                    >
                      <Text style={styles.requestPrimaryText}>
                        {isActionBusy ? 'Submitting...' : 'Submit Change Request'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {changeRequests.length > 0 && (
              <>
                <Text style={styles.requestSectionTitle}>Change Requests</Text>
                {changeRequests.map(cr => (
                  <View key={cr.id} style={styles.requestCard}>
                    <View style={styles.requestRow}>
                      <Text style={styles.requestTitle}>CR #{cr.id}</Text>
                      <Text style={styles.requestStatus}>{cr.status}</Text>
                    </View>
                    <Text style={styles.requestMuted}>Reason: {cr.change_reason}</Text>
                    {cr.review_remarks ? (
                      <Text style={styles.requestMuted}>Officer Note: {cr.review_remarks}</Text>
                    ) : null}
                  </View>
                ))}
              </>
            )}

            <Text style={styles.requestSectionTitle}>Status History</Text>
            {isLoadingMeta ? (
              <ActivityIndicator size="small" color="#078C96" style={{ marginVertical: 8 }} />
            ) : requestHistory.length > 0 ? (
              requestHistory.map(ev => (
                <View key={ev.id} style={styles.requestCard}>
                  <View style={styles.requestRow}>
                    <Text style={styles.requestTitle}>{ev.action_type}</Text>
                    <Text style={styles.requestMuted}>{ev.new_status}</Text>
                  </View>
                  <Text style={styles.requestMuted}>{ev.change_summary}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.requestMuted}>No recorded history events yet.</Text>
            )}

            <TouchableOpacity style={styles.requestPrimary} onPress={() => onConsolidatedDemand()}>
              <Text style={styles.requestPrimaryText}>{t.pur044}</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
      {bottomNavigation}
    </SafeAreaView>
  );
}
