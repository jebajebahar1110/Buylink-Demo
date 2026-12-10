import React from 'react';
import { translations } from '../../localization/translations';
import { View, Text, TouchableOpacity, ScrollView, SafeAreaView, StatusBar, Alert } from 'react-native';

export type CatalogueProduct = {
  id: number;
  name: string;
  price: number;
  category: string;
  image: string;
  code?: string;
  brand?: string;
  brandName?: string;
  unitCode?: string;
  sizeOrVariant?: string;
  packagingDescription?: string;
  description?: string;
};

type Props = {
  t: typeof translations.en;
  styles: any;
  selectedProduct: CatalogueProduct | null;
  productQuantity: number;
  setProductQuantity: (value: number) => void;
  onBack: () => void;
  onAddToRequest?: (product: CatalogueProduct, quantity: number) => void;
  bottomNavigation: React.ReactNode;
};
export default function ProductDetailsScreen({t,styles,selectedProduct,productQuantity,setProductQuantity,onBack,onAddToRequest,bottomNavigation}: Props) {

  if (!selectedProduct) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Text style={{ textAlign: 'center', marginTop: 30 }}>
          {t.catSelect}
        </Text>
        <TouchableOpacity onPress={onBack}>
          <Text style={{ textAlign: 'center', color: '#078C96' }}>
            {t.catBack}
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.productDetailsHeader}>
        <TouchableOpacity
          onPress={() => {
            onBack();
          }}
          style={styles.detailsBackButton}
        >
          <Text style={styles.detailsBackArrow}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.detailsHeaderTitle}>{t.catDetails}</Text>
        <View style={{ width: 35 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.productDetailsScroll}
      >
        {/* Product Image */}
        <View style={styles.detailsImageContainer}>
          <Text style={styles.detailsProductImage}>
            {selectedProduct.image}
          </Text>
        </View>

        {/* Product Name */}
        <Text style={styles.detailsProductName}>
          {selectedProduct.name}
        </Text>

        <View style={styles.detailsPriceRow}>
          <Text style={styles.detailsProductPrice}>
            {selectedProduct.price > 0
              ? `${t.catCurrency} ${selectedProduct.price}`
              : 'Quoted per purchasing cycle'}
          </Text>
        </View>

        <Text style={styles.detailsDescription}>
          {selectedProduct.description || t.catDescription}
        </Text>

        {/* Product Information */}
        <View style={styles.detailsInfoCard}>
          <View style={styles.detailsInfoRow}>
            <Text style={styles.detailsInfoIcon}>▣</Text>
            <Text style={styles.detailsInfoLabel}>{t.catCategory}</Text>
            <Text style={styles.detailsInfoColon}>:</Text>
            <Text style={styles.detailsInfoValue}>
              {({Groceries:t.catGroceries,Household:t.catHousehold,Beverages:t.catBeverages} as Record<string,string>)[selectedProduct.category] ?? selectedProduct.category}
            </Text>
          </View>

          <View style={styles.detailsInfoRow}>
            <Text style={styles.detailsInfoIcon}>◆</Text>
            <Text style={styles.detailsInfoLabel}>{t.catBrand}</Text>
            <Text style={styles.detailsInfoColon}>:</Text>
            <Text style={styles.detailsInfoValue}>
              {selectedProduct.brandName || selectedProduct.brand || t.catUnavailable}
            </Text>
          </View>

          <View style={styles.detailsInfoRow}>
            <Text style={styles.detailsInfoIcon}>★</Text>
            <Text style={styles.detailsInfoLabel}>{selectedProduct.unitCode ? 'Unit' : t.catMinimum}</Text>
            <Text style={styles.detailsInfoColon}>:</Text>
            <Text style={styles.detailsInfoValue}>{selectedProduct.unitCode || t.catUnspecified}</Text>
          </View>

          {!!selectedProduct.sizeOrVariant && (
            <View style={styles.detailsInfoRow}>
              <Text style={styles.detailsInfoIcon}>◈</Text>
              <Text style={styles.detailsInfoLabel}>Variant</Text>
              <Text style={styles.detailsInfoColon}>:</Text>
              <Text style={styles.detailsInfoValue}>{selectedProduct.sizeOrVariant}</Text>
            </View>
          )}

          {!!selectedProduct.packagingDescription && (
            <View style={styles.detailsInfoRow}>
              <Text style={styles.detailsInfoIcon}>▤</Text>
              <Text style={styles.detailsInfoLabel}>Packaging</Text>
              <Text style={styles.detailsInfoColon}>:</Text>
              <Text style={styles.detailsInfoValue}>{selectedProduct.packagingDescription}</Text>
            </View>
          )}
        </View>

        {/* Quantity Selector */}
        <View style={styles.quantitySelector}>
          <TouchableOpacity
            style={styles.quantityButton}
            onPress={() =>
              setProductQuantity(Math.max(1, productQuantity - 1))
            }
          >
            <Text style={styles.quantityButtonText}>−</Text>
          </TouchableOpacity>

          <Text style={styles.quantityValue}>{productQuantity}</Text>

          <TouchableOpacity
            style={styles.quantityButton}
            onPress={() => setProductQuantity(productQuantity + 1)}
          >
            <Text style={styles.quantityButtonText}>+</Text>
          </TouchableOpacity>
        </View>

        {/* Add to Request */}
        <TouchableOpacity
          style={styles.addToRequestButton}
          onPress={() => {
            if (onAddToRequest) {
              onAddToRequest(selectedProduct, productQuantity);
            } else {
              Alert.alert(t.catService, t.catBlocked);
            }
          }}
        >
          <Text style={styles.addToRequestIcon}>🛒</Text>
          <Text style={styles.addToRequestText}>{t.catAdd}</Text>
        </TouchableOpacity>
      </ScrollView>

      {bottomNavigation}
    </SafeAreaView>
  );
}
