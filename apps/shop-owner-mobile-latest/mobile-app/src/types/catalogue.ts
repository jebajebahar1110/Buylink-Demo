export interface BackendCategory {
  id: number;
  parent_category_id: number | null;
  category_code: string;
  category_name: string;
  description: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface BackendBrand {
  id: number;
  brand_code: string;
  brand_name: string;
  description: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface BackendUnit {
  id: number;
  unit_code: string;
  unit_name: string;
  abbreviation: string;
  decimal_places: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface BackendProduct {
  id: number;
  category_id: number;
  brand_id: number | null;
  unit_id: number;
  product_code: string;
  product_name: string;
  description: string | null;
  size_or_variant: string | null;
  packaging_description: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  category?: BackendCategory;
  brand?: BackendBrand | null;
  unit?: BackendUnit;
}

/**
 * UI-compatible Catalogue Product shape used by screens
 */
export interface UiCatalogueProduct {
  id: number;
  name: string;
  price: number;
  category: string;
  image: string;
  code: string;
  unitCode: string;
  brandName?: string;
  sizeOrVariant?: string;
  packagingDescription?: string;
  description?: string;
  backendProduct: BackendProduct;
}
