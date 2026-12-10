import { ApiClient } from './apiClient';
import type {
  BackendCategory,
  BackendProduct,
  BackendBrand,
  BackendUnit,
  UiCatalogueProduct,
} from '../types/catalogue';

function getCategoryEmoji(categoryName: string): string {
  const lower = (categoryName || '').toLowerCase();
  if (lower.includes('groc') || lower.includes('rice') || lower.includes('flour') || lower.includes('sugar') || lower.includes('spice')) {
    return '🌾';
  }
  if (lower.includes('bever') || lower.includes('tea') || lower.includes('drink') || lower.includes('milk') || lower.includes('coffee')) {
    return '🧃';
  }
  if (lower.includes('house') || lower.includes('clean') || lower.includes('soap') || lower.includes('detergent')) {
    return '🧼';
  }
  if (lower.includes('snack') || lower.includes('biscuit') || lower.includes('conf')) {
    return '🍪';
  }
  return '📦';
}

export const CatalogueService = {
  async getCategories(): Promise<BackendCategory[]> {
    const response = await ApiClient.get<BackendCategory[]>(
      '/catalogue/categories'
    );
    return response.data || [];
  },

  async getProducts(params?: { category_id?: number; search?: string }): Promise<BackendProduct[]> {
    let url = '/catalogue/products';
    const queryParts: string[] = [];
    if (params?.category_id) {
      queryParts.push(`category_id=${encodeURIComponent(params.category_id)}`);
    }
    if (params?.search) {
      queryParts.push(`search=${encodeURIComponent(params.search)}`);
    }
    if (queryParts.length > 0) {
      url += `?${queryParts.join('&')}`;
    }

    const response = await ApiClient.get<BackendProduct[]>(url);
    return response.data || [];
  },

  async getBrands(): Promise<BackendBrand[]> {
    const response = await ApiClient.get<BackendBrand[]>(
      '/catalogue/brands'
    );
    return response.data || [];
  },

  async getUnits(): Promise<BackendUnit[]> {
    const response = await ApiClient.get<BackendUnit[]>(
      '/catalogue/units'
    );
    return response.data || [];
  },

  adaptProductToUi(backend: BackendProduct): UiCatalogueProduct {
    const categoryName = backend.category?.category_name || 'General';
    const image = getCategoryEmoji(categoryName);
    const unitCode = backend.unit?.unit_code || backend.unit?.abbreviation || 'PCS';

    return {
      id: backend.id,
      name: backend.product_name,
      price: 0, // Product catalogue is reference catalog; prices are determined in RFQ/PO
      category: categoryName,
      image,
      code: backend.product_code,
      unitCode,
      brandName: backend.brand?.brand_name || undefined,
      sizeOrVariant: backend.size_or_variant || undefined,
      packagingDescription: backend.packaging_description || undefined,
      description: backend.description || undefined,
      backendProduct: backend,
    };
  },
};
