
'use strict';

/**
 * BUYLINK - MODULE 1 + MODULE 2 COMBINED DATABASE AUDIT
 *
 * Run from backend:
 * node scripts/audit-modules-1-2.js
 *
 * Modules:
 * M1 - Identity & Organization: 18 models
 * M2 - Product Catalogue: 6 models
 *
 * Checks:
 * 1. Model/table coverage
 * 2. Column existence
 * 3. Data types
 * 4. Nullability
 * 5. Default values
 * 6. Primary keys
 * 7. Single-column unique indexes
 * 8. Composite unique indexes
 * 9. Required additional indexes
 * 10. Foreign key columns and references
 * 11. Foreign key ON DELETE / ON UPDATE rules
 * 12. Sequelize association coverage
 *
 * This script is READ-ONLY. It does not modify the database.
 */

const db = require('../models');

// ==========================================
// 1. MODULE MODEL LIST
// ==========================================

const MODULE_1_MODELS = [
  'Associations',
  'Areas',
  'Shops',
  'Users',
  'Roles',
  'Permissions',
  'UserRoles',
  'RolePermissions',
  'ShopUserAssignments',
  'SupplierOrganizations',
  'SupplierUsers',
  'SupplierDocuments',
  'SupplierApprovalHistory',
  'AreaRepresentativeAssignments',
  'AssociationSettings',
  'ShopClosureRequests',
  'ShopClosureReviews',
  'ShopClosureLiabilityChecks',
];

const MODULE_2_MODELS = [
  'ProductCategories',
  'Brands',
  'ProductUnits',
  'Products',
  'SupplierProductAvailability',
  'SupplierProductAvailabilityHistory',
];

const ALL_MODELS = [
  ...MODULE_1_MODELS,
  ...MODULE_2_MODELS,
];

// ==========================================
// 2. EXPECTED COMPOSITE UNIQUE INDEXES
// ==========================================

const EXPECTED_COMPOSITE_UNIQUES = [
  // Module 1
  {
    table: 'areas',
    fields: ['association_id', 'area_code'],
  },
  {
    table: 'shops',
    fields: ['area_id', 'shop_code'],
  },
  {
    table: 'user_roles',
    fields: ['user_id', 'role_id'],
  },
  {
    table: 'role_permissions',
    fields: ['role_id', 'permission_id'],
  },
  {
    table: 'shop_user_assignments',
    fields: ['shop_id', 'user_id'],
  },
  {
    table: 'area_representative_assignments',
    fields: ['area_id', 'user_id'],
  },
  {
    table: 'association_settings',
    fields: ['association_id', 'setting_key'],
  },

  // Module 2
  {
    table: 'supplier_product_availability',
    fields: ['supplier_organization_id', 'product_id'],
  },
];

// ==========================================
// 3. EXPECTED ADDITIONAL INDEXES
// ==========================================

const EXPECTED_ADDITIONAL_INDEXES = [
  {
    table: 'products',
    fields: ['category_id'],
    unique: false,
  },
  {
    table: 'supplier_product_availability_history',
    fields: ['availability_id', 'changed_at'],
    unique: false,
  },
];

// ==========================================
// 4. EXPECTED FOREIGN KEYS
// ==========================================

// Format:
// [source table, source column, referenced table, referenced column]
//
// Migration rule for all these relationships:
// ON UPDATE CASCADE
// ON DELETE RESTRICT

const EXPECTED_FOREIGN_KEYS = [
  // ---------- MODULE 1 ----------

  ['areas', 'association_id', 'associations', 'id'],

  ['shops', 'area_id', 'areas', 'id'],

  ['users', 'association_id', 'associations', 'id'],

  ['user_roles', 'user_id', 'users', 'id'],
  ['user_roles', 'role_id', 'roles', 'id'],
  ['user_roles', 'assigned_by', 'users', 'id'],

  ['role_permissions', 'role_id', 'roles', 'id'],
  ['role_permissions', 'permission_id', 'permissions', 'id'],

  ['shop_user_assignments', 'shop_id', 'shops', 'id'],
  ['shop_user_assignments', 'user_id', 'users', 'id'],

  [
    'supplier_users',
    'supplier_organization_id',
    'supplier_organizations',
    'id',
  ],

  [
    'supplier_documents',
    'supplier_organization_id',
    'supplier_organizations',
    'id',
  ],
  [
    'supplier_documents',
    'uploaded_by_supplier_user_id',
    'supplier_users',
    'id',
  ],
  [
    'supplier_documents',
    'file_metadata_id',
    'file_metadata',
    'id',
  ],

  [
    'supplier_approval_history',
    'supplier_organization_id',
    'supplier_organizations',
    'id',
  ],
  [
    'supplier_approval_history',
    'reviewed_by',
    'users',
    'id',
  ],

  [
    'area_representative_assignments',
    'area_id',
    'areas',
    'id',
  ],
  [
    'area_representative_assignments',
    'user_id',
    'users',
    'id',
  ],
  [
    'area_representative_assignments',
    'assigned_by',
    'users',
    'id',
  ],

  [
    'association_settings',
    'association_id',
    'associations',
    'id',
  ],
  [
    'association_settings',
    'updated_by',
    'users',
    'id',
  ],

  [
    'shop_closure_requests',
    'shop_id',
    'shops',
    'id',
  ],
  [
    'shop_closure_requests',
    'requested_by',
    'users',
    'id',
  ],

  [
    'shop_closure_reviews',
    'closure_request_id',
    'shop_closure_requests',
    'id',
  ],
  [
    'shop_closure_reviews',
    'reviewer_user_id',
    'users',
    'id',
  ],

  [
    'shop_closure_liability_checks',
    'closure_request_id',
    'shop_closure_requests',
    'id',
  ],
  [
    'shop_closure_liability_checks',
    'checked_by',
    'users',
    'id',
  ],

  // ---------- MODULE 2 ----------

  [
    'product_categories',
    'parent_category_id',
    'product_categories',
    'id',
  ],

  [
    'products',
    'category_id',
    'product_categories',
    'id',
  ],
  [
    'products',
    'brand_id',
    'brands',
    'id',
  ],
  [
    'products',
    'unit_id',
    'product_units',
    'id',
  ],

  [
    'supplier_product_availability',
    'supplier_organization_id',
    'supplier_organizations',
    'id',
  ],
  [
    'supplier_product_availability',
    'product_id',
    'products',
    'id',
  ],

  [
    'supplier_product_availability_history',
    'availability_id',
    'supplier_product_availability',
    'id',
  ],
  [
    'supplier_product_availability_history',
    'changed_by_supplier_user_id',
    'supplier_users',
    'id',
  ],
];

// ==========================================
// 5. NORMALIZATION HELPERS
// ==========================================

function normalizeType(value) {
  let type = String(value || '')
    .toLowerCase()
    .trim();

  type = type
    .replace(/\binteger\b/g, 'int')
    .replace(/\bdec\b/g, 'decimal')
    .replace(/\bbool\b/g, 'tinyint')
    .replace(/\bdouble precision\b/g, 'double');

  // Sequelize JSON is stored as LONGTEXT in MariaDB.
  if (
    type === 'json' ||
    type.startsWith('json(') ||
    type === 'longtext'
  ) {
    return 'json/longtext';
  }

  // Ignore MariaDB integer display widths.
  type = type.replace(
    /\b(tinyint|smallint|mediumint|int|bigint)\(\d+\)/g,
    '$1'
  );

  return type.replace(/\s+/g, ' ').trim();
}

function parseBoolean(value) {
  if (typeof value === 'boolean') {
    return value;
  }

  const normalized = String(value)
    .trim()
    .toUpperCase();

  if (['YES', 'TRUE', '1'].includes(normalized)) {
    return true;
  }

  if (['NO', 'FALSE', '0'].includes(normalized)) {
    return false;
  }

  return null;
}

function normalizeDefault(value) {
  if (value === undefined) return 'UNDEFINED';
  if (value === null) return 'NULL';

  // Sequelize SQL literal.
  if (typeof value === 'object' && value !== null) {
    if (value.val !== undefined) {
      value = value.val;
    } else {
      value = String(value);
    }
  }

  let normalized = String(value)
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .toLowerCase();

  // Decimal normalization: 0, 0.0 and 0.00 are equivalent.
  if (/^-?\d+(\.\d+)?$/.test(normalized)) {
    return Number(normalized).toString();
  }

  // Boolean normalization.
  if (['true', '1'].includes(normalized)) {
    return 'true';
  }

  if (['false', '0'].includes(normalized)) {
    return 'false';
  }

  // Normalize timestamp expressions.
  normalized = normalized.replace(/\(\)/g, '');

  normalized = normalized.replace(
    /current_timestamp(?:\(\d+\))?/g,
    'current_timestamp'
  );

  normalized = normalized.replace(/\s+/g, ' ');

  return normalized;
}

function getTableName(model) {
  const name = model.getTableName();

  return typeof name === 'string'
    ? name
    : name.tableName;
}

function getFieldName(attributeName, attribute) {
  return attribute.field || attributeName;
}

function sameFields(actualFields, expectedFields) {
  if (
    !Array.isArray(actualFields) ||
    actualFields.length !== expectedFields.length
  ) {
    return false;
  }

  return actualFields.every((field, index) => {
    const actualName =
      typeof field === 'string'
        ? field
        : field.attribute || field.name;

    return (
      String(actualName).toLowerCase() ===
      expectedFields[index].toLowerCase()
    );
  });
}

function foreignKeyKey(
  table,
  column,
  referencedTable,
  referencedColumn
) {
  return [
    table,
    column,
    referencedTable,
    referencedColumn,
  ]
    .join('|')
    .toLowerCase();
}

// ==========================================
// 6. AUDIT EXECUTION
// ==========================================

async function main() {
  const qi = db.sequelize.getQueryInterface();

  const result = {
    fail: [],
    review: [],
    passedTables: 0,
    checkedTables: 0,
    checkedForeignKeys: 0,
    checkedAssociations: 0,
  };

  const modelsByTable = new Map();

  const addFail = message => {
    result.fail.push(message);
  };

  const addReview = message => {
    result.review.push(message);
  };

  try {
    console.log('\n================================================');
    console.log(' BUYLINK - MODULE 1 + MODULE 2 DATABASE AUDIT');
    console.log('================================================');

    console.log(`Module 1 models: ${MODULE_1_MODELS.length}`);
    console.log(`Module 2 models: ${MODULE_2_MODELS.length}`);
    console.log(`Total expected models: ${ALL_MODELS.length}`);

    // ------------------------------------------
    // A. MODEL / TABLE / COLUMN / TYPE / NULL
    // ------------------------------------------

    console.log('\n[A] MODEL, TABLE, COLUMN, TYPE AND NULL CHECK');

    for (const modelName of ALL_MODELS) {
      const model = db[modelName];

      if (!model) {
        addFail(`Model not registered: ${modelName}`);
        continue;
      }

      const table = getTableName(model);

      modelsByTable.set(table, model);
      result.checkedTables++;

      let tableErrors = 0;

      let columns;
      let indexes;

      try {
        columns = await qi.describeTable(table);
        indexes = await qi.showIndex(table);
      } catch (error) {
        addFail(
          `${table}: database inspection failed: ${error.message}`
        );
        continue;
      }

      console.log(`\nChecking ${table}`);

      const modelFields = new Set();

      for (const [attributeName, attribute] of Object.entries(
        model.rawAttributes
      )) {
        const field = getFieldName(attributeName, attribute);

        modelFields.add(field);

        const actual = columns[field];

        if (!actual) {
          addFail(`${table}.${field}: missing in database`);
          tableErrors++;
          continue;
        }

        // Type comparison.
        const expectedType = normalizeType(
          attribute.type.toString()
        );

        const actualType = normalizeType(actual.type);

        if (expectedType !== actualType) {
          addFail(
            `${table}.${field}: type mismatch. ` +
            `Model=${expectedType}; DB=${actualType}`
          );

          tableErrors++;
        }

        // Nullability comparison.
        const expectedNullable =
          attribute.allowNull !== false;

        const actualNullable = parseBoolean(actual.allowNull);

        if (
          actualNullable === null ||
          expectedNullable !== actualNullable
        ) {
          addFail(
            `${table}.${field}: nullability mismatch. ` +
            `Model=${expectedNullable}; DB=${actual.allowNull}`
          );

          tableErrors++;
        }

        // Default comparison.
        const modelHasDefault =
          Object.prototype.hasOwnProperty.call(
            attribute,
            'defaultValue'
          ) &&
          attribute.defaultValue !== undefined;

        const databaseHasDefault =
          actual.defaultValue !== null &&
          actual.defaultValue !== undefined;

        if (modelHasDefault) {
          const expectedDefault = normalizeDefault(
            attribute.defaultValue
          );

          const actualDefault = normalizeDefault(
            actual.defaultValue
          );

          if (expectedDefault !== actualDefault) {
            addReview(
              `${table}.${field}: default requires review. ` +
              `Model=${expectedDefault}; DB=${actualDefault}`
            );
          }
        } else if (databaseHasDefault) {
          addReview(
            `${table}.${field}: DB default exists but model ` +
            `has no defaultValue. DB=${actual.defaultValue}`
          );
        }
      }

      // Detect extra database columns.
      for (const field of Object.keys(columns)) {
        if (!modelFields.has(field)) {
          addFail(
            `${table}.${field}: database column missing from model`
          );

          tableErrors++;
        }
      }

      // ----------------------------------------
      // B. PRIMARY KEY CHECK
      // ----------------------------------------

      const modelPrimaryKeys = Object.entries(
        model.rawAttributes
      )
        .filter(([, attribute]) => attribute.primaryKey)
        .map(([name, attribute]) =>
          getFieldName(name, attribute)
        )
        .sort();

      const databasePrimaryKeys = indexes
        .filter(index => index.primary)
        .flatMap(index =>
          (index.fields || []).map(field => field.attribute)
        )
        .sort();

      if (
        modelPrimaryKeys.join('|') !==
        databasePrimaryKeys.join('|')
      ) {
        addFail(
          `${table}: primary key mismatch. ` +
          `Model=[${modelPrimaryKeys}]; ` +
          `DB=[${databasePrimaryKeys}]`
        );

        tableErrors++;
      }

      // ----------------------------------------
      // C. SINGLE-COLUMN UNIQUE CHECK
      // ----------------------------------------

      for (const [attributeName, attribute] of Object.entries(
        model.rawAttributes
      )) {
        if (attribute.unique !== true) {
          continue;
        }

        const field = getFieldName(attributeName, attribute);

        const found = indexes.some(index =>
          index.unique &&
          !index.primary &&
          sameFields(index.fields, [field])
        );

        if (!found) {
          addFail(
            `${table}.${field}: single-column unique index missing`
          );

          tableErrors++;
        }
      }

      if (tableErrors === 0) {
        result.passedTables++;
        console.log(`  PASS: ${table}`);
      } else {
        console.log(
          `  ISSUES: ${table} (${tableErrors})`
        );
      }
    }

    // ------------------------------------------
    // D. COMPOSITE UNIQUE INDEXES
    // ------------------------------------------

    console.log('\n[B] COMPOSITE UNIQUE INDEX CHECK');

    for (const expected of EXPECTED_COMPOSITE_UNIQUES) {
      const indexes = await qi.showIndex(expected.table);

      const found = indexes.some(index =>
        index.unique &&
        !index.primary &&
        sameFields(index.fields, expected.fields)
      );

      if (!found) {
        addFail(
          `${expected.table}: missing composite unique index ` +
          `(${expected.fields.join(', ')})`
        );
      } else {
        console.log(
          `  PASS: ${expected.table} ` +
          `(${expected.fields.join(', ')})`
        );
      }
    }

    // ------------------------------------------
    // E. ADDITIONAL INDEXES
    // ------------------------------------------

    console.log('\n[C] ADDITIONAL INDEX CHECK');

    for (const expected of EXPECTED_ADDITIONAL_INDEXES) {
      const indexes = await qi.showIndex(expected.table);

      const found = indexes.some(index =>
        Boolean(index.unique) === expected.unique &&
        !index.primary &&
        sameFields(index.fields, expected.fields)
      );

      if (!found) {
        addFail(
          `${expected.table}: missing expected index ` +
          `(${expected.fields.join(', ')})`
        );
      } else {
        console.log(
          `  PASS: ${expected.table} ` +
          `(${expected.fields.join(', ')})`
        );
      }
    }

    // ------------------------------------------
    // F. FOREIGN KEY CHECK
    // ------------------------------------------

    console.log('\n[D] FOREIGN KEY AND RULE CHECK');

    const moduleTables = [...modelsByTable.keys()];

    if (moduleTables.length > 0) {
      const placeholders = moduleTables.map(() => '?').join(', ');

      const [databaseForeignKeys] =
        await db.sequelize.query(
          `
          SELECT
            k.TABLE_NAME AS tableName,
            k.COLUMN_NAME AS columnName,
            k.REFERENCED_TABLE_NAME AS referencedTable,
            k.REFERENCED_COLUMN_NAME AS referencedColumn,
            r.UPDATE_RULE AS updateRule,
            r.DELETE_RULE AS deleteRule
          FROM information_schema.KEY_COLUMN_USAGE k
          LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS r
            ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA
            AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
            AND r.TABLE_NAME = k.TABLE_NAME
          WHERE k.CONSTRAINT_SCHEMA = DATABASE()
            AND k.REFERENCED_TABLE_NAME IS NOT NULL
            AND k.TABLE_NAME IN (${placeholders})
          `,
          {
            replacements: moduleTables,
          }
        );

      const actualForeignKeys = new Map();

      for (const fk of databaseForeignKeys) {
        const key = foreignKeyKey(
          fk.tableName,
          fk.columnName,
          fk.referencedTable,
          fk.referencedColumn
        );

        actualForeignKeys.set(key, fk);
      }

      const expectedForeignKeys = new Set(
        EXPECTED_FOREIGN_KEYS.map(fk =>
          foreignKeyKey(...fk)
        )
      );

      for (const expected of EXPECTED_FOREIGN_KEYS) {
        const key = foreignKeyKey(...expected);
        const actual = actualForeignKeys.get(key);

        if (!actual) {
          addFail(`Missing foreign key: ${key}`);
          continue;
        }

        result.checkedForeignKeys++;

        const updateRule = String(actual.updateRule || '')
          .toUpperCase();

        const deleteRule = String(actual.deleteRule || '')
          .toUpperCase();

        if (updateRule !== 'CASCADE') {
          addFail(
            `${key}: expected ON UPDATE CASCADE, ` +
            `found ${updateRule || 'UNKNOWN'}`
          );
        }

        if (deleteRule !== 'RESTRICT') {
          addFail(
            `${key}: expected ON DELETE RESTRICT, ` +
            `found ${deleteRule || 'UNKNOWN'}`
          );
        }

        if (
          updateRule === 'CASCADE' &&
          deleteRule === 'RESTRICT'
        ) {
          console.log(`  PASS: ${key}`);
        }
      }

      // Report additional foreign keys for manual review.
      for (const [key, fk] of actualForeignKeys.entries()) {
        if (!expectedForeignKeys.has(key)) {
          addReview(
            `Additional/unlisted FK: ${key}; ` +
            `UPDATE=${fk.updateRule}; DELETE=${fk.deleteRule}`
          );
        }
      }
    }

    // ------------------------------------------
    // G. SEQUELIZE ASSOCIATION COVERAGE
    // ------------------------------------------

    console.log('\n[E] SEQUELIZE ASSOCIATION CHECK');

    const associationKeys = new Set();

    for (const [sourceTable, sourceModel] of modelsByTable) {
      const associations = Object.values(
        sourceModel.associations || {}
      );

      for (const association of associations) {
        let foreignKey = association.foreignKey;

        if (typeof foreignKey === 'object' && foreignKey !== null) {
          foreignKey =
            foreignKey.name ||
            foreignKey.field;
        }

        if (!foreignKey || !association.target) {
          continue;
        }

        const targetTable = getTableName(association.target);

        // Resolve model attribute name to physical DB column name.
        const attribute = sourceModel.rawAttributes[foreignKey];

        const physicalField = attribute
          ? getFieldName(foreignKey, attribute)
          : foreignKey;

        const key = foreignKeyKey(
          sourceTable,
          physicalField,
          targetTable,
          'id'
        );

        associationKeys.add(key);
      }
    }

    for (const expected of EXPECTED_FOREIGN_KEYS) {
      const [table, column, refTable, refColumn] = expected;

      // file_metadata is in a later module, so its model is not
      // expected to be registered in this two-module audit.
      if (refTable === 'file_metadata') {
        continue;
      }

      const key = foreignKeyKey(
        table,
        column,
        refTable,
        refColumn
      );

      if (!associationKeys.has(key)) {
        addReview(
          `Sequelize association not detected: ${key}`
        );
      } else {
        result.checkedAssociations++;
        console.log(`  PASS: ${key}`);
      }
    }

    // ------------------------------------------
    // H. MODEL / TABLE COVERAGE
    // ------------------------------------------

    console.log('\n[F] MODEL AND TABLE COVERAGE');

    if (modelsByTable.size !== ALL_MODELS.length) {
      addFail(
        `Expected ${ALL_MODELS.length} registered models/tables, ` +
        `found ${modelsByTable.size}`
      );
    } else {
      console.log(
        `  PASS: All ${ALL_MODELS.length} models are registered`
      );
    }

    // ------------------------------------------
    // I. FINAL SUMMARY
    // ------------------------------------------

    console.log('\n================================================');
    console.log(' MODULE 1 + MODULE 2 AUDIT SUMMARY');
    console.log('================================================');

    console.log(`Expected models             : ${ALL_MODELS.length}`);
    console.log(`Tables inspected            : ${result.checkedTables}`);
    console.log(`Tables passing column/PK    : ${result.passedTables}`);
    console.log(`Expected foreign keys       : ${EXPECTED_FOREIGN_KEYS.length}`);
    console.log(`Foreign keys verified       : ${result.checkedForeignKeys}`);
    console.log(`Associations detected       : ${result.checkedAssociations}`);
    console.log(`FAIL items                  : ${result.fail.length}`);
    console.log(`REVIEW items                : ${result.review.length}`);

    if (result.fail.length > 0) {
      console.log('\n---------------- FAIL ----------------');

      result.fail.forEach((message, index) => {
        console.log(`${index + 1}. ${message}`);
      });
    }

    if (result.review.length > 0) {
      console.log('\n--------------- REVIEW ---------------');

      result.review.forEach((message, index) => {
        console.log(`${index + 1}. ${message}`);
      });
    }

    console.log('\n================================================');

    if (
      result.fail.length === 0 &&
      result.review.length === 0 &&
      result.checkedTables === ALL_MODELS.length &&
      result.checkedForeignKeys === EXPECTED_FOREIGN_KEYS.length
    ) {
      console.log('OVERALL RESULT: PASS');
    } else if (result.fail.length === 0) {
      console.log('OVERALL RESULT: PASS WITH REVIEW ITEMS');
    } else {
      console.log('OVERALL RESULT: FAIL - FIX REQUIRED');
    }

    console.log('================================================\n');

    if (
      result.fail.length > 0 ||
      result.checkedTables !== ALL_MODELS.length ||
      result.checkedForeignKeys !== EXPECTED_FOREIGN_KEYS.length
    ) {
      process.exitCode = 1;
    }

  } finally {
    await db.sequelize.close();
  }
}

main().catch(error => {
  console.error('\nCombined audit failed:', error);
  process.exitCode = 1;
});
