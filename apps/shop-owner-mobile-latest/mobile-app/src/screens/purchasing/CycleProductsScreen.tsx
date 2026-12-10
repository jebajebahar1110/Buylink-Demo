import { translations } from '../../localization/translations';
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, SafeAreaView, StatusBar } from 'react-native';

type Product = { id: number; name: string; price: number; moq: number; image: string; unitCode?: string; code?: string };
type Cycle = { id: number; name: string; startDate: string; endDate: string; fullDate: string; active: boolean; status?: string };

type Props = {
  t: typeof translations.en;
  styles: any;
  purchasingCycleList: Cycle[];
  cycleProductList: Product[];
  selectedCycle: number;
  selectedCycleProductIds: number[];
  setSelectedCycleProductIds: React.Dispatch<React.SetStateAction<number[]>>;
  onBack: () => void;
  onNext: () => void;
  bottomNavigation: React.ReactNode;
};

export default function CycleProductsScreen({
  t,
  styles,
  purchasingCycleList,
  cycleProductList,
  selectedCycle,
  selectedCycleProductIds,
  setSelectedCycleProductIds,
  onBack,
  onNext,
  bottomNavigation,
}: Props) {
  const [search, setSearch] = useState('');

  const cycle = purchasingCycleList.find(item => item.id === selectedCycle);
  const query = search.trim().toLowerCase();
  const visibleProducts = cycleProductList.filter(product =>
    !query || `${product.name} ${product.code || ''}`.toLowerCase().includes(query)
  );

  const toggleProduct = (id: number) => {
    setSelectedCycleProductIds(previous =>
      previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.cycleHeader}>
        <TouchableOpacity style={styles.cycleBackButton} onPress={() => onBack()}>
          <Text style={styles.cycleBackArrow}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.cycleHeaderTitle}>{t.pur011}</Text>

        <View style={{ width: 35 }} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.cycleProductsScroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.cycleProductBanner}>
          <Text style={styles.cycleProductCalendar}>▦</Text>

          <View style={{ flex: 1 }}>
            <Text style={styles.cycleProductBannerTitle}>{cycle?.name}</Text>
            <Text style={styles.cycleProductBannerDate}>{cycle?.fullDate}</Text>
          </View>

          <View
            style={[
              styles.cycleActiveBadge,
              { backgroundColor: cycle?.active ? '#12B76A' : '#71869A' },
            ]}
          >
            <Text style={styles.cycleActiveBadgeText}>
              {cycle?.status || (cycle?.active ? 'OPEN' : 'CLOSED')}
            </Text>
          </View>
        </View>

        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search products by name or code..."
          placeholderTextColor="#8BA0AE"
          style={[styles.reviewNotesInput, { minHeight: 42, marginBottom: 12 }]}
        />

        <Text style={styles.availableProductsTitle}>
          {t.pur013} ({visibleProducts.length})
        </Text>

        {visibleProducts.length === 0 && <Text style={styles.availableProductsTitle}>{t.pur014}</Text>}

        {visibleProducts.map(product => {
          const isSelected = selectedCycleProductIds.includes(product.id);
          const unitLabel = product.unitCode || 'units';

          return (
            <TouchableOpacity
              key={product.id}
              style={styles.cycleProductCard}
              onPress={() => toggleProduct(product.id)}
              activeOpacity={0.8}
            >
              <View style={styles.cycleProductImage}>
                <Text style={{ fontSize: 43 }}>{product.image}</Text>
              </View>

              <View style={styles.cycleProductInfo}>
                <Text style={styles.cycleProductName}>{product.name}</Text>

                <Text style={styles.cycleProductPrice}>
                  {product.price > 0
                    ? `Rs. ${product.price} / ${unitLabel}`
                    : 'Quoted per purchasing cycle (RFQ)'}
                </Text>

                <Text style={styles.cycleProductMOQ}>
                  Unit: {unitLabel}{product.code ? ` · ${product.code}` : ''}
                </Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.productCheckbox,
                  isSelected && styles.productCheckboxSelected,
                ]}
                onPress={() => toggleProduct(product.id)}
              >
                {isSelected && <Text style={styles.productCheckboxTick}>✓</Text>}
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={[
            styles.nextQuantityButton,
            (!cycle?.active || selectedCycleProductIds.length === 0) && { opacity: 0.5 },
          ]}
          disabled={!cycle?.active || selectedCycleProductIds.length === 0}
          onPress={() => onNext()}
        >
          <Text style={styles.nextQuantityButtonText}>
            {cycle?.active ? t.pur015 : `Cycle ${cycle?.status || 'CLOSED'}`}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {bottomNavigation}
    </SafeAreaView>
  );
}
