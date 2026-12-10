import { translations } from '../../localization/translations';
import React from 'react';
import { Alert, View, Text, TouchableOpacity, ScrollView, SafeAreaView, StatusBar, TextInput } from 'react-native';

type Product = { id: number; name: string; price: number; moq: number; image: string; unitCode?: string };
type Cycle = { id: number; name: string; startDate: string; endDate: string; fullDate: string; active: boolean; status?: string };

type Props = {
  t: typeof translations.en;
  styles: any;
  purchasingCycleList?: Cycle[];
  cycleProductList: Product[];
  selectedCycleProductIds: number[];
  productQuantities: Record<number, number>;
  selectedCycle: number;
  requestNotes: string;
  setRequestNotes: (value: string) => void;
  onBack: () => void;
  renderBottomNavigation: (active: any) => React.ReactNode;
  onSaveDraft?: () => Promise<void> | void;
  onSubmitRequest?: () => Promise<void> | void;
  isSubmitting?: boolean;
  editingRequestRef?: string | null;
};

export default function ReviewRequestScreen({
  t,
  styles,
  purchasingCycleList = [],
  cycleProductList,
  selectedCycleProductIds,
  productQuantities,
  selectedCycle,
  requestNotes,
  setRequestNotes,
  onBack,
  renderBottomNavigation,
  onSaveDraft,
  onSubmitRequest,
  isSubmitting,
  editingRequestRef,
}: Props) {
  const selectedProducts = cycleProductList.filter(product =>
    selectedCycleProductIds.includes(product.id)
  );

  const totalQuantity = selectedProducts.reduce(
    (sum, product) => sum + (productQuantities[product.id] ?? 1),
    0
  );

  const totalAmount = selectedProducts.reduce(
    (sum, product) => sum + product.price * (productQuantities[product.id] ?? 1),
    0
  );

  const validateSelection = () => {
    if (selectedProducts.length === 0) {
      Alert.alert(t.pur001, t.pur002);
      return false;
    }

    const hasInvalidQuantity = selectedProducts.some(product => {
      const quantity = productQuantities[product.id] ?? 1;
      return !Number.isFinite(quantity) || quantity <= 0;
    });

    if (hasInvalidQuantity) {
      Alert.alert(t.pur000, 'Please enter valid positive quantities for every selected item.');
      return false;
    }
    return true;
  };

  const handleSaveDraft = () => {
    if (!validateSelection()) return;
    if (onSaveDraft) {
      onSaveDraft();
    }
  };

  const handleSubmitRequest = () => {
    if (!validateSelection()) return;
    if (onSubmitRequest) {
      onSubmitRequest();
      return;
    }
    Alert.alert(t.pur051, t.pur052);
  };

  const cycleObj = purchasingCycleList.find(c => c.id === selectedCycle);
  const cycleStatus = cycleObj?.status || (cycleObj?.active ? 'OPEN' : 'CLOSED');

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.cycleHeader}>
        <TouchableOpacity style={styles.cycleBackButton} onPress={() => onBack()}>
          <Text style={styles.cycleBackArrow}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.cycleHeaderTitle}>
          {editingRequestRef ? `Edit ${editingRequestRef}` : t.pur046}
        </Text>

        <View style={{ width: 35 }} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.reviewScroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.cycleProductBanner}>
          <Text style={styles.cycleProductCalendar}>▦</Text>

          <Text style={styles.cycleProductBannerTitle}>
            {cycleObj?.name || `${t.pur039} ${selectedCycle}`}
          </Text>

          <View
            style={[
              styles.cycleActiveBadge,
              { backgroundColor: cycleStatus === 'OPEN' ? '#12B76A' : '#71869A' },
            ]}
          >
            <Text style={styles.cycleActiveBadgeText}>{cycleStatus}</Text>
          </View>
        </View>

        <Text style={styles.availableProductsTitle}>{t.pur001}</Text>

        <View style={styles.reviewCard}>
          {selectedProducts.map(product => {
            const qty = productQuantities[product.id] ?? 1;
            const unitLabel = product.unitCode || 'units';

            return (
              <View key={product.id} style={styles.reviewProductRow}>
                <Text style={{ fontSize: 30 }}>{product.image}</Text>

                <Text style={styles.reviewProductName}>{product.name}</Text>

                <Text style={styles.reviewQuantity}>
                  {qty} {unitLabel}
                </Text>

                <Text style={styles.reviewPrice}>
                  {product.price > 0
                    ? `Rs. ${(qty * product.price).toLocaleString()}`
                    : 'Quoted per cycle'}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.quantitySummaryCard}>
          <View style={styles.quantitySummaryRow}>
            <Text style={styles.quantitySummaryLabel}>{t.pur003}</Text>
            <Text style={styles.quantitySummaryValue}>{Math.round(totalQuantity * 1000) / 1000}</Text>
          </View>

          <View style={styles.quantitySummaryRow}>
            <Text style={styles.quantitySummaryLabel}>{t.pur047}</Text>
            <Text style={styles.quantitySummaryAmount}>
              {totalAmount > 0 ? `Rs. ${totalAmount.toLocaleString()}` : 'Quoted per cycle (RFQ)'}
            </Text>
          </View>
        </View>

        <Text style={styles.reviewNotesLabel}>{t.pur049}</Text>

        <TextInput
          style={styles.reviewNotesInput}
          placeholder={t.pur053}
          placeholderTextColor="#8BA0AE"
          value={requestNotes}
          onChangeText={setRequestNotes}
          multiline
          maxLength={500}
        />

        {onSaveDraft && (
          <TouchableOpacity
            style={[
              styles.confirmationBackButton,
              { marginBottom: 12 },
              isSubmitting && { opacity: 0.6 },
            ]}
            onPress={handleSaveDraft}
            disabled={isSubmitting}
          >
            <Text style={styles.confirmationBackText}>
              {isSubmitting ? 'Saving...' : 'Save as Draft'}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.reviewRequestButton, isSubmitting && { opacity: 0.6 }]}
          onPress={handleSubmitRequest}
          disabled={isSubmitting}
        >
          <Text style={styles.reviewRequestButtonText}>
            {isSubmitting
              ? 'Submitting...'
              : editingRequestRef
                ? 'Update & Submit Request'
                : t.pur050}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {renderBottomNavigation('purchasingCycles')}
    </SafeAreaView>
  );
}
