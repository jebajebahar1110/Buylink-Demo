
'use strict';

/**
 * BuyLink - Module 1 Comprehensive Database Audit
 *
 * Run from backend folder:
 * node scripts/audit-module1.js
 *
 * Checks:
 * 1. Model and table coverage
 * 2. Column existence
 * 3. Data types
 * 4. Nullability
 * 5. Default values
 * 6. Primary keys
 * 7. Single-column unique indexes
 * 8. Composite unique indexes
 * 9. Foreign keys
 * 10. Sequelize association coverage
 * 11. Unexpected database columns and foreign keys
 */

const db = require('../models');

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

// Composite unique indexes from Module 1 migrations.
const EXPECTED_COMPOSITE_UNIQUES = [
  {
    table: 'areas',
    fields: ['association_id', 'area_code'],
    name: 'uq_areas_association_code',
  },
  {
    table: 'shops',
    fields: ['area_id', 'shop_code'],
    name: 'uq_shops_area_code',
  },
  {
    table: 'user_roles',
    fields: ['user_id', 'role_id'],
    name: 'uq_user_roles',
  },
  {
    table: 'role_permissions',
    fields: ['role_id', 'permission_id'],
    name: 'uq_role_permissions',
  },
  {
    table: 'shop_user_assignments',
    fields: ['shop_id', 'user_id'],
    name: 'uq_shop_user_assignments',
  },
  {
    table: 'area_representative_assignments',
    fields: ['area_id', 'user_id'],
    name: 'uq_area_representative_user',
  },
  {
    table: 'association_settings',
    fields: ['association_id', 'setting_key'],
    name: 'uq_association_settings_key',
  },
];

// Foreign keys defined by migrations.
// file_metadata_id is added by the later Common Services migration.
const EXPECTED_FOREIGN_KEYS = [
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
];

function normalizeType(value) {
  let type = String(value || '').toLowerCase().trim();

  type = type
    .replace(/\binteger\b/g, 'int')
    .replace(/\bdec\b/g, 'decimal')
    .replace(/\bbool\b/g, 'tinyint')
    .replace(/\bdouble precision\b/g, 'double');

  // Sequelize JSON is represented as LONGTEXT in MariaDB.
  if (
    type === 'json' ||
    type.startsWith('json(') ||
    type === 'longtext'
  ) {
    return 'json/longtext';
  }

  // Remove MariaDB integer display widths.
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

  const normalized = String(value).trim().toUpperCase();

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

  let normalized = String(value)
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .toLowerCase();

  if (/^-?\d+(\.\d+)?$/.test(normalized)) {
    return Number(normalized).toString();
  }

  normalized = normalized.replace(/\(\)/g, '');

  normalized = normalized.replace(
    /current_timestamp(?:\(\d+\))?/g,
    'current_timestamp'
  );

  return normalized;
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
      field.attribute || field.name || field;

    return (
      String(actualName).toLowerCase() ===
      expectedFields[index].toLowerCase()
    );
  });
}

function getTableName(model) {
  const name = model.getTableName();

  return typeof name === 'string'
    ? name
    : name.tableName;
}

function createForeignKeyKey(table, column, refTable, refColumn) {
  return `${table}.${column}->${refTable}.${refColumn}`.toLowerCase();
}

async function main() {
  const qi = db.sequelize.getQueryInterface();

  const results = {
    fail: [],
    review: [],
    pass: 0,
  };

  const modelByTable = new Map();

  const addFail = message => results.fail.push(message);
  const addReview = message => results.review.push(message);

  try {
    console.log('\n============================================');
    console.log(' BUYLINK - MODULE 1 COMPLETE DATABASE AUDIT');
    console.log('============================================');

    // ------------------------------------------
    // 1. MODEL, TABLE AND COLUMN VALIDATION
    // ------------------------------------------

    for (const modelName of MODULE_1_MODELS) {
      const model = db[modelName];

      if (!model) {
        addFail(`Missing Sequelize model: ${modelName}`);
        continue;
      }

      const table = getTableName(model);
      modelByTable.set(table, model);

      let tableIssues = 0;
      let columns;
      let indexes;

      try {
        columns = await qi.describeTable(table);
        indexes = await qi.showIndex(table);
      } catch (error) {
        addFail(
          `Cannot inspect table ${table}: ${error.message}`
        );
        continue;
      }

      console.log(`\nChecking: ${table}`);

      // Column, type, nullability and default checks.
      for (const [attributeName, attribute] of Object.entries(
        model.rawAttributes
      )) {
        const field = attribute.field || attributeName;
        const actual = columns[field];

        if (!actual) {
          addFail(
            `${table}.${field}: column missing from database`
          );
          tableIssues++;
          continue;
        }

        // Type check.
        const expectedType = normalizeType(
          attribute.type.toString()
        );

        const actualType = normalizeType(actual.type);

        if (expectedType !== actualType) {
          addFail(
            `${table}.${field}: type mismatch. ` +
            `Model=${expectedType}, DB=${actualType}`
          );

          tableIssues++;
        }

        // Nullability check.
        const expectedNullable =
          attribute.allowNull !== false;

        const actualNullable = parseBoolean(
          actual.allowNull
        );

        if (
          actualNullable === null ||
          expectedNullable !== actualNullable
        ) {
          addFail(
            `${table}.${field}: nullability mismatch. ` +
            `Model=${expectedNullable}, DB=${actual.allowNull}`
          );

          tableIssues++;
        }

        // Default values are reported for manual review.
        const modelHasDefault =
          Object.prototype.hasOwnProperty.call(
            attribute,
            'defaultValue'
          ) &&
          attribute.defaultValue !== undefined;

        const dbDefault = actual.defaultValue;

        if (modelHasDefault) {
          let expectedDefault = attribute.defaultValue;

          if (
            expectedDefault &&
            typeof expectedDefault === 'object' &&
            expectedDefault.val
          ) {
            expectedDefault = expectedDefault.val;
          }

          const modelDefault = normalizeDefault(
            expectedDefault
          );

          const databaseDefault = normalizeDefault(
            dbDefault
          );

          const equivalent =
            modelDefault === databaseDefault ||
            (modelDefault === 'true' && databaseDefault === '1') ||
            (modelDefault === 'false' && databaseDefault === '0');

          if (!equivalent) {
            addReview(
              `${table}.${field}: default requires review. ` +
              `Model=${String(expectedDefault)}, ` +
              `DB=${String(dbDefault)}`
            );
          }
        } else if (
          dbDefault !== null &&
          dbDefault !== undefined
        ) {
          addReview(
            `${table}.${field}: database has default ` +
            `${String(dbDefault)}, but model has no defaultValue`
          );
        }
      }

      // Check for database-only columns.
      const modelFields = new Set(
        Object.entries(model.rawAttributes).map(
          ([name, attribute]) => attribute.field || name
        )
      );

      for (const field of Object.keys(columns)) {
        if (!modelFields.has(field)) {
          addFail(
            `${table}.${field}: database column missing from Sequelize model`
          );

          tableIssues++;
        }
      }

      // ------------------------------------------
      // 2. PRIMARY KEY CHECK
      // ------------------------------------------

      const modelPrimaryKeys = Object.entries(
        model.rawAttributes
      )
        .filter(([, attribute]) => attribute.primaryKey)
        .map(([name, attribute]) => attribute.field || name)
        .sort();

      const databasePrimaryKeyIndexes = indexes.filter(
        index => index.primary && Array.isArray(index.fields)
      );

      const databasePrimaryKeys = databasePrimaryKeyIndexes
        .flatMap(index =>
          index.fields.map(field => field.attribute)
        )
        .sort();

      if (
        modelPrimaryKeys.join('|') !==
        databasePrimaryKeys.join('|')
      ) {
        addFail(
          `${table}: primary key mismatch. ` +
          `Model=[${modelPrimaryKeys}], ` +
          `DB=[${databasePrimaryKeys}]`
        );

        tableIssues++;
      }

      // ------------------------------------------
      // 3. SINGLE-COLUMN UNIQUE INDEX CHECK
      // ------------------------------------------

      for (const [attributeName, attribute] of Object.entries(
        model.rawAttributes
      )) {
        if (attribute.unique !== true) {
          continue;
        }

        const field = attribute.field || attributeName;

        const found = indexes.some(index =>
          index.unique &&
          !index.primary &&
          sameFields(index.fields, [field])
        );

        if (!found) {
          addFail(
            `${table}.${field}: expected single-column unique index not found`
          );

          tableIssues++;
        }
      }

      if (tableIssues === 0) {
        results.pass++;
        console.log(`  PASS: ${table}`);
      } else {
        console.log(
          `  ISSUES FOUND: ${table} (${tableIssues})`
        );
      }
    }

    // ------------------------------------------
    // 4. COMPOSITE UNIQUE INDEX CHECK
    // ------------------------------------------

    console.log('\nChecking composite unique indexes...');

    for (const expected of EXPECTED_COMPOSITE_UNIQUES) {
      let indexes;

      try {
        indexes = await qi.showIndex(expected.table);
      } catch (error) {
        addFail(
          `${expected.table}: cannot inspect indexes: ${error.message}`
        );
        continue;
      }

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
          `  PASS: ${expected.table} (${expected.fields.join(', ')})`
        );
      }
    }

    // ------------------------------------------
    // 5. FOREIGN KEY CHECK
    // ------------------------------------------

    console.log('\nChecking foreign keys...');

    const moduleTables = MODULE_1_MODELS
      .map(name => db[name])
      .filter(Boolean)
      .map(getTableName);

    if (moduleTables.length > 0) {
      const placeholders = moduleTables
        .map(() => '?')
        .join(', ');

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

      const actualForeignKeySet = new Set(
        databaseForeignKeys.map(fk =>
          createForeignKeyKey(
            fk.tableName,
            fk.columnName,
            fk.referencedTable,
            fk.referencedColumn
          )
        )
      );

      const expectedForeignKeySet = new Set(
        EXPECTED_FOREIGN_KEYS.map(fk =>
          createForeignKeyKey(...fk)
        )
      );

      for (const fk of EXPECTED_FOREIGN_KEYS) {
        const key = createForeignKeyKey(...fk);

        if (!actualForeignKeySet.has(key)) {
          addFail(`Missing foreign key: ${key}`);
        } else {
          console.log(`  PASS: ${key}`);
        }
      }

      for (const fk of databaseForeignKeys) {
        const key = createForeignKeyKey(
          fk.tableName,
          fk.columnName,
          fk.referencedTable,
          fk.referencedColumn
        );

        if (!expectedForeignKeySet.has(key)) {
          addReview(
            `Additional/unlisted foreign key found: ${key}`
          );
        }

        // Display actual rules without assuming all constraints
        // must use the same delete/update behavior.
        if (!fk.updateRule || !fk.deleteRule) {
          addReview(
            `${key}: unable to read FK update/delete rules`
          );
        }
      }
    }

    // ------------------------------------------
    // 6. SEQUELIZE ASSOCIATION COVERAGE
    // ------------------------------------------

    console.log('\nChecking Sequelize associations...');

    const associationForeignKeySet = new Set();

    for (const [sourceTable, sourceModel] of modelByTable) {
      const associations = Object.values(
        sourceModel.associations || {}
      );

      for (const association of associations) {
        const foreignKey =
          typeof association.foreignKey === 'string'
            ? association.foreignKey
            : association.foreignKey &&
              (
                association.foreignKey.name ||
                association.foreignKey.field
              );

        const targetTable = association.target
          ? getTableName(association.target)
          : null;

        if (foreignKey && targetTable) {
          associationForeignKeySet.add(
            createForeignKeyKey(
              sourceTable,
              foreignKey,
              targetTable,
              'id'
            )
          );
        }
      }
    }

    for (const [table, column, refTable, refColumn] of EXPECTED_FOREIGN_KEYS) {
      // FileMetadata belongs to another module.
      // Its association can be connected when that model is loaded.
      if (refTable === 'file_metadata') {
        continue;
      }

      const key = createForeignKeyKey(
        table,
        column,
        refTable,
        refColumn
      );

      if (!associationForeignKeySet.has(key)) {
        addReview(
          `Sequelize association not detected for ${key}`
        );
      } else {
        console.log(`  PASS: ${key}`);
      }
    }

    // ------------------------------------------
    // 7. MODEL/TABLE COVERAGE
    // ------------------------------------------

    console.log('\nChecking model/table coverage...');

    if (modelByTable.size !== MODULE_1_MODELS.length) {
      addFail(
        `Expected ${MODULE_1_MODELS.length} models/tables, ` +
        `found ${modelByTable.size}`
      );
    } else {
      console.log(
        `  PASS: All ${MODULE_1_MODELS.length} models are registered`
      );
    }

    // ------------------------------------------
    // 8. FINAL REPORT
    // ------------------------------------------

    console.log('\n============================================');
    console.log(' MODULE 1 AUDIT SUMMARY');
    console.log('============================================');

    console.log(
      `Expected models/tables : ${MODULE_1_MODELS.length}`
    );

    console.log(
      `Tables without column/PK issues : ${results.pass}`
    );

    console.log(
      `FAIL items : ${results.fail.length}`
    );

    console.log(
      `REVIEW items : ${results.review.length}`
    );

    if (results.fail.length > 0) {
      console.log('\n--------------- FAIL ---------------');

      results.fail.forEach((message, index) => {
        console.log(`${index + 1}. ${message}`);
      });
    }

    if (results.review.length > 0) {
      console.log('\n------------- REVIEW ---------------');

      results.review.forEach((message, index) => {
        console.log(`${index + 1}. ${message}`);
      });
    }

    console.log('\n============================================');

    if (results.fail.length === 0 && results.review.length === 0) {
      console.log('OVERALL RESULT: PASS');
    } else if (results.fail.length === 0) {
      console.log('OVERALL RESULT: PASS WITH REVIEW ITEMS');
    } else {
      console.log('OVERALL RESULT: FAIL - FIX REQUIRED');
    }

    console.log('============================================\n');

    if (results.fail.length > 0) {
      process.exitCode = 1;
    }

  } finally {
    await db.sequelize.close();
  }
}

main().catch(error => {
  console.error('\nModule 1 audit crashed:', error);
  process.exitCode = 1;
});
