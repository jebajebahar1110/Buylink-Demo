import { translations } from '../../localization/translations';
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, SafeAreaView, StatusBar } from 'react-native';

type Product = { id: number; name: string; price: number; moq: number; image: string; unitCode?: string };
type Cycle = { id: number; name: string; startDate: string; endDate: string; fullDate: string; active: boolean };

type Props = {
  t: typeof translations.en;
  styles: any;
  purchasingCycleList: Cycle[];
  cycleProductList: Product[];
  selectedCycle: number;
  selectedCycleProductIds: number[];
  productQuantities: Record<number, number>;
  setProductQuantities: React.Dispatch<React.SetStateAction<Record<number, number>>>;
  onBack: () => void;
  onNext: () => void;
  isDemand?: boolean;
  isSubmitting?: boolean;
  bottomNavigation: React.ReactNode;
};

export default function SelectQuantitiesScreen({
  t,
  styles,
  cycleProductList,
  purchasingCycleList,
  selectedCycle,
  selectedCycleProductIds,
  productQuantities,
  setProductQuantities,
  onBack,
  onNext,
  isDemand,
  isSubmitting,
  bottomNavigation,
}: Props) {
  // Keep intermediate input (such as "0." or "1.") until editing completes.
  const [quantityDrafts, setQuantityDrafts] = useState<Record<number, string>>({});
  const selectedProducts = cycleProductList.filter(product =>
    selectedCycleProductIds.includes(product.id)
  );

  const totalQuantity = selectedProducts.reduce(
    (total, product) => total + (productQuantities[product.id] ?? 1),
    0
  );

  const totalAmount = selectedProducts.reduce(
    (total, product) => total + product.price * (productQuantities[product.id] ?? 1),
    0
  );

  const updateQuantity = (id: number, change: number) => {
    setQuantityDrafts(previous => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    setProductQuantities(previous => {
      const current = previous[id] ?? 1;
      const next = Math.round((current + change) * 1000) / 1000;
      if (change < 0 && current <= 1) {
        return { ...previous, [id]: current };
      }
      return { ...previous, [id]: Math.max(0.001, next) };
    });
  };

  const setExactQuantity = (id: number, raw: string) => {
    setQuantityDrafts(previous => ({ ...previous, [id]: raw }));
    const num = Number(raw);
    const valid = /^\d+(?:\.\d{0,3})?$/.test(raw) &&
      Number.isFinite(num) && num > 0 && num <= 999999999;
    setProductQuantities(previous => ({
      ...previous,
      [id]: valid ? num : 0,
    }));
  };

  const hasInvalidQty = selectedProducts.some(p => {
    const q = productQuantities[p.id] ?? 1;
    return !Number.isFinite(q) || q <= 0;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.cycleHeader}>
        <TouchableOpacity style={styles.cycleBackButton} onPress={() => onBack()}>
          <Text style={styles.cycleBackArrow}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.cycleHeaderTitle}>{t.pur000}</Text>

        <View style={{ width: 35 }} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.quantityScreenScroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.cycleProductBanner}>
          <Text style={styles.cycleProductCalendar}>▦</Text>

          <View style={{ flex: 1 }}>
            <Text style={styles.cycleProductBannerTitle}>
              {isDemand
                ? 'Request Next Purchasing Cycle'
                : purchasingCycleList.find(cycle => cycle.id === selectedCycle)?.name || t.pur086}
            </Text>
            {isDemand && <Text>Share your quantities with the Purchasing Officer. You can submit an official request after a cycle opens.</Text>}
          </View>
        </View>

        <Text style={styles.availableProductsTitle}>{t.pur001}</Text>

        {selectedProducts.length === 0 && (
          <Text style={styles.availableProductsTitle}>{t.pur002}</Text>
        )}

        {selectedProducts.map(product => {
          const quantity = productQuantities[product.id] ?? 1;
          const unitLabel = product.unitCode || 'units';
          const itemTotal = product.price * quantity;

          return (
            <View key={product.id} style={styles.quantityProductCard}>
              <View style={styles.quantityProductImage}>
                <Text style={{ fontSize: 40 }}>{product.image}</Text>
              </View>

              <View style={styles.quantityProductInfo}>
                <Text style={styles.cycleProductName}>{product.name}</Text>

                <Text style={styles.cycleProductPrice}>
                  {product.price > 0
                    ? `Rs. ${product.price} / ${unitLabel}`
                    : 'Quoted per purchasing cycle'}
                </Text>

                <Text style={styles.quantityItemTotal}>
                  {product.price > 0
                    ? `${t.pur048} Rs. ${itemTotal.toLocaleString()}`
                    : `${quantity} ${unitLabel}`}
                </Text>
              </View>

              <View style={styles.quantityControls}>
                <View style={styles.quantityControlRow}>
                  <TouchableOpacity
                    style={styles.quantityControlButton}
                    onPress={() => updateQuantity(product.id, -1)}
                  >
                    <Text style={styles.quantityControlText}>−</Text>
                  </TouchableOpacity>

                  <TextInput
                    accessibilityLabel={`Quantity for ${product.name}`}
                    value={quantityDrafts[product.id] ?? (quantity > 0 ? String(quantity) : '')}
                    onChangeText={val => setExactQuantity(product.id, val)}
                    keyboardType="decimal-pad"
                    style={[
                      styles.quantityControlValue,
                      { minWidth: 44, textAlign: 'center', borderBottomWidth: 1, borderColor: '#C5D3DF' },
                    ]}
                  />

                  <TouchableOpacity
                    style={styles.quantityControlButton}
                    onPress={() => updateQuantity(product.id, 1)}
                  >
                    <Text style={styles.quantityControlText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })}

        <View style={styles.quantitySummaryCard}>
          <View style={styles.quantitySummaryRow}>
            <Text style={styles.quantitySummaryLabel}>{t.pur003}</Text>
            <Text style={styles.quantitySummaryValue}>{Math.round(totalQuantity * 1000) / 1000}</Text>
          </View>

          <View style={styles.quantitySummaryRow}>
            <Text style={styles.quantitySummaryLabel}>{t.pur004}</Text>
            <Text style={styles.quantitySummaryAmount}>
              {totalAmount > 0 ? `Rs. ${totalAmount.toLocaleString()}` : 'Quoted per cycle (RFQ)'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.reviewRequestButton,
            (selectedProducts.length === 0 || hasInvalidQty || isSubmitting) && { opacity: 0.5 },
          ]}
          disabled={selectedProducts.length === 0 || hasInvalidQty || isSubmitting}
          onPress={() => onNext()}
        >
          <Text style={styles.reviewRequestButtonText}>
            {isSubmitting ? 'Sending…' : isDemand ? 'Request Next Purchasing Cycle' : t.pur005}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {bottomNavigation}
    </SafeAreaView>
  );
}
