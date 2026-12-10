import React from 'react';
import { translations } from '../../localization/translations';
import { Image, View, Text, TouchableOpacity, ScrollView, SafeAreaView, StatusBar, RefreshControl, ActivityIndicator } from 'react-native';
import { ActiveFilterChips, EmptyResultsReset, MobileActiveFilter, SearchInputWithClear } from '../../components/SearchFilterControls';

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
  products: CatalogueProduct[];
  selectedCategory: string;
  setSelectedCategory: (value: string) => void;
  productSearch: string;
  setProductSearch: (value: string) => void;
  onBack: () => void;
  onNotifications: () => void;
  onOpenProduct: (product: CatalogueProduct) => void;
  bottomNavigation: React.ReactNode;
  availableCategories?: string[];
  onRefresh?: () => void;
  isLoading?: boolean;
  loadError?: boolean;
};
export default function ProductCatalogueScreen({t,styles,products,selectedCategory,setSelectedCategory,productSearch,setProductSearch,onBack,onNotifications,onOpenProduct,bottomNavigation,availableCategories,onRefresh,isLoading,loadError}: Props) {
  const categoryList = availableCategories && availableCategories.length > 0
    ? ['All', ...availableCategories.filter(c => c !== 'All')]
    : ['All', 'Groceries', 'Household', 'Beverages'];

const filteredProducts = products.filter(product => {
  const matchesCategory =
    selectedCategory === 'All' ||
    product.category.toLowerCase() === selectedCategory.toLowerCase();

  const query = productSearch.trim().toLowerCase();
  const matchesSearch =
    !query ||
    [product.name, product.brandName, product.brand, product.code, product.sizeOrVariant].some(
      value => String(value ?? '').toLowerCase().includes(query)
    );

  return matchesCategory && matchesSearch;
});

const hasSearch = productSearch.trim().length > 0;
const hasCategoryFilter = selectedCategory !== 'All';
const categoryLabels: Record<string, string> = {
  All: t.catAll,
  Groceries: t.catGroceries,
  Household: t.catHousehold,
  Beverages: t.catBeverages,
};

const clearSearch = () => setProductSearch('');
const resetAllFilters = () => {
  setProductSearch('');
  setSelectedCategory('All');
};
const handleRefreshCatalogue = () => {
  resetAllFilters();
  onRefresh?.();
};

const activeFilters: MobileActiveFilter[] = [
  ...(hasSearch
    ? [{
        key: 'search',
        label: `"${productSearch.trim()}"`,
        accessibilityLabel: t.clearSearch,
        onRemove: clearSearch,
      }]
    : []),
  ...(hasCategoryFilter
    ? [{
        key: 'category',
        label: categoryLabels[selectedCategory] ?? selectedCategory,
        accessibilityLabel: `${t.clearFilter}: ${categoryLabels[selectedCategory] ?? selectedCategory}`,
        onRemove: () => setSelectedCategory('All'),
      }]
    : []),
];

return (
  <SafeAreaView style={styles.safeArea}>
  <StatusBar barStyle="dark-content" />

    {/* Header */}
    <View style={styles.productTopHeader}>
      <View style={styles.productLogoRow}>
        <Image
          source={require('../../../assets/images/buylink-logo.png')}
          style={{ width: 84, height: 64 }}
          resizeMode="contain"
          accessibilityLabel="BuyLink"
        />
      </View>

      <TouchableOpacity onPress={onNotifications}>
        <Text style={styles.productNotification}>♧</Text>

      </TouchableOpacity>
    </View>

    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.productScroll}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!isLoading} onRefresh={handleRefreshCatalogue} /> : undefined}
    >
     <View style={styles.catalogueTitleRow}>
  <TouchableOpacity
    onPress={onBack}
    style={styles.catalogueBackButton}
  >
    <Text style={styles.catalogueBackArrow}>‹</Text>
  </TouchableOpacity>

  <Text style={styles.productPageTitle}>
    {t.catTitle}
  </Text>

  {onRefresh && (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={t.refreshLabel}
      onPress={handleRefreshCatalogue}
      disabled={!!isLoading}
      style={{ marginLeft: 'auto', paddingHorizontal: 10, paddingVertical: 6, opacity: isLoading ? 0.6 : 1 }}
    >
      <Text style={styles.requestLink}>↻ {t.refreshLabel}</Text>
    </TouchableOpacity>
  )}
</View>

      {/* Search */}
      <SearchInputWithClear
        value={productSearch}
        onChangeText={setProductSearch}
        onClear={clearSearch}
        placeholder={t.catSearch}
        clearAccessibilityLabel={t.clearSearch}
        containerStyle={styles.productSearchBox}
        iconStyle={styles.productSearchIcon}
        inputStyle={styles.productSearchInput}
      />

      {/* Categories */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categoryScroll}
      >
        {categoryList.map(category => (
          <TouchableOpacity
            key={category}
            style={[
              styles.categoryButton,
              selectedCategory.toLowerCase() === category.toLowerCase() &&
                styles.categoryButtonActive,
            ]}
            onPress={() => setSelectedCategory(category)}
          >
            <Text
              style={[
                styles.categoryButtonText,
                selectedCategory.toLowerCase() === category.toLowerCase() &&
                  styles.categoryButtonTextActive,
              ]}
            >
              {categoryLabels[category] ?? category}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ActiveFilterChips
        filters={activeFilters}
        resetLabel={t.resetFilters}
        onResetAll={resetAllFilters}
      />

      {isLoading && products.length === 0 && (
        <View style={{ padding: 40, alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#078C96" />
        </View>
      )}

      {isLoading && products.length > 0 && (
        <View style={{ paddingVertical: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <ActivityIndicator size="small" color="#078C96" />
          <Text style={styles.noProductsText}>{t.integrationLoading}</Text>
        </View>
      )}

      {loadError && (
        <View style={{ padding: 16, marginHorizontal: 16, marginBottom: 12, backgroundColor: '#FFF4F4', borderRadius: 10, borderWidth: 1, borderColor: '#F2B8B5', alignItems: 'center' }}>
          <Text style={[styles.noProductsText, { marginTop: 0 }]}>
            Unable to load catalogue products.
          </Text>
          {onRefresh && (
            <TouchableOpacity
              accessibilityRole="button"
              style={[styles.viewDetailsButton, { marginTop: 10, paddingHorizontal: 18, opacity: isLoading ? 0.6 : 1 }]}
              onPress={onRefresh}
              disabled={!!isLoading}
            >
              <Text style={styles.viewDetailsButtonText}>Retry</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Product Cards */}
      <View style={styles.productGrid}>
        {filteredProducts.map(product => (
          <View key={product.id} style={styles.productCard}>
            <View style={styles.productImageContainer}>
              <Text style={styles.productImage}>{product.image}</Text>
            </View>

            <Text style={styles.productCardName}>
              {product.name}
            </Text>

            {(product.brandName || product.brand || product.sizeOrVariant || product.unitCode) && (
              <Text style={{ fontSize: 12, color: '#5E6E78', marginBottom: 4 }}>
                {[product.brandName || product.brand, product.sizeOrVariant, product.unitCode].filter(Boolean).join(' · ')}
              </Text>
            )}

            <Text style={styles.productCardPrice}>
              {product.price > 0 ? `${t.catCurrency} ${product.price}` : 'Quoted per cycle'}
            </Text>

            <TouchableOpacity
              style={styles.viewDetailsButton}
              onPress={() => {
                onOpenProduct(product);
              }}
            >
              <Text style={styles.viewDetailsButtonText}>
                {t.catView}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      {filteredProducts.length === 0 && (
        products.length === 0 ? (
          !loadError && (
            <Text style={styles.noProductsText}>
              {t.catEmpty}
            </Text>
          )
        ) : (
          <EmptyResultsReset
            message={t.catNoMatches}
            messageStyle={styles.noProductsText}
            clearSearchLabel={hasSearch ? t.clearSearch : undefined}
            onClearSearch={hasSearch ? clearSearch : undefined}
            resetFiltersLabel={(hasSearch || hasCategoryFilter) ? t.resetFilters : undefined}
            onResetFilters={(hasSearch || hasCategoryFilter) ? resetAllFilters : undefined}
          />
        )
      )}
    </ScrollView>

    {bottomNavigation}
  </SafeAreaView>
);

}
