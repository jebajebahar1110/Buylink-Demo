
'use strict';

/**
 * BuyLink - Module 2: Product Catalogue
 *
 * Source migration:
 * 20261120083522-create-product-catalogue.js
 *
 * Models: 6
 * Tables: 6
 */

module.exports = (sequelize, DataTypes) => {
  const common = {
    freezeTableName: true,
    timestamps: false,
  };

  const id = {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
  };

  const createdAt = {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
    field: 'created_at',
  };

  const updatedAt = {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
    field: 'updated_at',
  };

  const timestamps = {
    created_at: createdAt,
    updated_at: updatedAt,
  };

  const fk = (allowNull = false) => ({
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull,
  });

  // ==========================================
  // 1. PRODUCT CATEGORIES
  // ==========================================

  const ProductCategories = sequelize.define(
    'ProductCategories',
    {
      id,

      parent_category_id: {
        ...fk(true),
      },

      category_code: {
        type: DataTypes.STRING(40),
        allowNull: false,
        unique: true,
      },

      category_name: {
        type: DataTypes.STRING(120),
        allowNull: false,
      },

      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },

      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },

      ...timestamps,
    },
    {
      ...common,
      tableName: 'product_categories',
    }
  );

  // ==========================================
  // 2. BRANDS
  // ==========================================

  const Brands = sequelize.define(
    'Brands',
    {
      id,

      brand_code: {
        type: DataTypes.STRING(40),
        allowNull: false,
        unique: true,
      },

      brand_name: {
        type: DataTypes.STRING(120),
        allowNull: false,
        unique: true,
      },

      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },

      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },

      ...timestamps,
    },
    {
      ...common,
      tableName: 'brands',
    }
  );

  // ==========================================
  // 3. PRODUCT UNITS
  // ==========================================

  const ProductUnits = sequelize.define(
    'ProductUnits',
    {
      id,

      unit_code: {
        type: DataTypes.STRING(30),
        allowNull: false,
        unique: true,
      },

      unit_name: {
        type: DataTypes.STRING(80),
        allowNull: false,
      },

      abbreviation: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },

      decimal_places: {
        type: DataTypes.TINYINT.UNSIGNED,
        allowNull: false,
        defaultValue: 3,
      },

      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },

      ...timestamps,
    },
    {
      ...common,
      tableName: 'product_units',
    }
  );

  // ==========================================
  // 4. PRODUCTS
  // ==========================================

  const Products = sequelize.define(
    'Products',
    {
      id,

      category_id: {
        ...fk(),
      },

      brand_id: {
        ...fk(true),
      },

      unit_id: {
        ...fk(),
      },

      product_code: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },

      product_name: {
        type: DataTypes.STRING(180),
        allowNull: false,
      },

      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },

      size_or_variant: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },

      packaging_description: {
        type: DataTypes.STRING(150),
        allowNull: true,
      },

      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },

      ...timestamps,
    },
    {
      ...common,
      tableName: 'products',

      indexes: [
        {
          name: 'idx_products_category',
          fields: ['category_id'],
        },
      ],
    }
  );

  // ==========================================
  // 5. SUPPLIER PRODUCT AVAILABILITY
  // ==========================================

  const SupplierProductAvailability = sequelize.define(
    'SupplierProductAvailability',
    {
      id,

      supplier_organization_id: {
        ...fk(),
      },

      product_id: {
        ...fk(),
      },

      supplier_product_code: {
        type: DataTypes.STRING(80),
        allowNull: true,
      },

      supplier_product_name: {
        type: DataTypes.STRING(180),
        allowNull: true,
      },

      is_available: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },

      minimum_order_quantity: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: true,
      },

      indicative_unit_price: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
      },

      currency_code: {
        type: DataTypes.STRING(3),
        allowNull: false,
        defaultValue: 'LKR',
      },

      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },

      ...timestamps,
    },
    {
      ...common,
      tableName: 'supplier_product_availability',

      indexes: [
        {
          name: 'uq_supplier_product_availability',
          unique: true,
          fields: [
            'supplier_organization_id',
            'product_id',
          ],
        },
      ],
    }
  );

  // ==========================================
  // 6. SUPPLIER PRODUCT AVAILABILITY HISTORY
  // ==========================================

  const SupplierProductAvailabilityHistory = sequelize.define(
    'SupplierProductAvailabilityHistory',
    {
      id,

      availability_id: {
        ...fk(),
      },

      changed_by_supplier_user_id: {
        ...fk(true),
      },

      previous_available: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },

      new_available: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },

      previous_moq: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: true,
      },

      new_moq: {
        type: DataTypes.DECIMAL(12, 3),
        allowNull: true,
      },

      previous_unit_price: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
      },

      new_unit_price: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: true,
      },

      change_reason: {
        type: DataTypes.TEXT,
        allowNull: true,
      },

      changed_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
      },

      ...timestamps,
    },
    {
      ...common,
      tableName: 'supplier_product_availability_history',

      indexes: [
        {
          name: 'idx_availability_history',
          fields: ['availability_id', 'changed_at'],
        },
      ],
    }
  );

  // ==========================================
  // ASSOCIATIONS
  // ==========================================

  // Product category hierarchy.
  ProductCategories.associate = models => {
    ProductCategories.belongsTo(ProductCategories, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'parent_category_id',
      as: 'parentCategory',
    });

    ProductCategories.hasMany(ProductCategories, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'parent_category_id',
      as: 'childCategories',
    });

    ProductCategories.hasMany(models.Products, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'category_id',
      as: 'products',
    });
  };

  // Brand -> Products.
  Brands.associate = models => {
    Brands.hasMany(models.Products, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'brand_id',
      as: 'products',
    });
  };

  // Unit -> Products.
  ProductUnits.associate = models => {
    ProductUnits.hasMany(models.Products, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'unit_id',
      as: 'products',
    });
  };

  // Product relationships.
  Products.associate = models => {
    Products.belongsTo(models.ProductCategories, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'category_id',
      as: 'category',
    });

    Products.belongsTo(models.Brands, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'brand_id',
      as: 'brand',
    });

    Products.belongsTo(models.ProductUnits, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'unit_id',
      as: 'unit',
    });

    Products.hasMany(models.SupplierProductAvailability, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'product_id',
      as: 'supplierAvailability',
    });
  };

  // Supplier organization and product availability.
  SupplierProductAvailability.associate = models => {
    SupplierProductAvailability.belongsTo(
      models.SupplierOrganizations,
      {
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
        foreignKey: 'supplier_organization_id',
        as: 'supplierOrganization',
      }
    );

    SupplierProductAvailability.belongsTo(models.Products, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'product_id',
      as: 'product',
    });

    SupplierProductAvailability.hasMany(
      models.SupplierProductAvailabilityHistory,
      {
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
        foreignKey: 'availability_id',
        as: 'availabilityHistory',
      }
    );
  };

  // Availability history.
  SupplierProductAvailabilityHistory.associate = models => {
    SupplierProductAvailabilityHistory.belongsTo(
      models.SupplierProductAvailability,
      {
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
        foreignKey: 'availability_id',
        as: 'availability',
      }
    );

    SupplierProductAvailabilityHistory.belongsTo(
      models.SupplierUsers,
      {
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
        foreignKey: 'changed_by_supplier_user_id',
        as: 'changedBySupplierUser',
      }
    );
  };

  // ------------------------------------------
  // RETURN ALL SIX MODELS
  // ------------------------------------------

  return {
    ProductCategories,
    Brands,
    ProductUnits,
    Products,
    SupplierProductAvailability,
    SupplierProductAvailabilityHistory,
  };
};
