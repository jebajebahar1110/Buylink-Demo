
'use strict';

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

/**
 * Normalize Sequelize and MariaDB column types
 * so equivalent types can be compared.
 */
function normalizeType(value) {
  let type = String(value || '')
    .toLowerCase()
    .trim();

  // Normalize common aliases.
  type = type
    .replace(/\binteger\b/g, 'int')
    .replace(/\bdec\b/g, 'decimal')
    .replace(/\bbool\b/g, 'tinyint')
    .replace(/\bdouble precision\b/g, 'double');

  // JSON in Sequelize is stored as LONGTEXT in MariaDB.
  if (type === 'json' || type.startsWith('json(') || type === 'longtext') {
    return 'json/longtext';
  }

  // Remove MariaDB integer display widths:
  // INT(10) -> INT, BIGINT(20) -> BIGINT, etc.
  type = type.replace(
    /\b(tinyint|smallint|mediumint|int|bigint)\(\d+\)/g,
    '$1'
  );

  // Normalize whitespace.
  type = type.replace(/\s+/g, ' ').trim();

  return type;
}

/**
 * Convert Sequelize/MariaDB nullability values to Boolean.
 *
 * Handles:
 * true / false
 * "YES" / "NO"
 * "true" / "false"
 */
function parseNullable(value) {
  if (typeof value === 'boolean') {
    return value;
  }

  const normalized = String(value).trim().toUpperCase();

  if (normalized === 'YES' || normalized === 'TRUE' || normalized === '1') {
    return true;
  }

  if (normalized === 'NO' || normalized === 'FALSE' || normalized === '0') {
    return false;
  }

  return null;
}

/**
 * Check whether the database has a matching unique index.
 */
function hasUniqueIndex(indexes, field) {
  return indexes.some(index => {
    if (!index.unique || !Array.isArray(index.fields)) {
      return false;
    }

    return (
      index.fields.length === 1 &&
      index.fields[0].attribute === field
    );
  });
}

async function main() {
  const qi = db.sequelize.getQueryInterface();

  let totalErrors = 0;
  let totalTables = 0;
  let passedTables = 0;

  try {
    for (const modelName of MODULE_1_MODELS) {
      const model = db[modelName];

      if (!model) {
        console.log(`\nFAIL: Model missing: ${modelName}`);
        totalErrors++;
        continue;
      }

      const table = model.getTableName();

      const columns = await qi.describeTable(table);
      const indexes = await qi.showIndex(table);

      const modelAttributes = model.rawAttributes;

      let tableErrors = 0;

      totalTables++;

      console.log(`\nChecking table: ${table}`);

      // ------------------------------------------
      // 1. COLUMN, TYPE AND NULLABILITY CHECK
      // ------------------------------------------

      for (const [attributeName, attribute] of Object.entries(modelAttributes)) {
        const field = attribute.field || attributeName;
        const actual = columns[field];

        if (!actual) {
          console.log(`  FAIL: ${table}.${field} is missing in database`);
          tableErrors++;
          continue;
        }

        // Type comparison.
        const expectedType = normalizeType(attribute.type.toString());
        const actualType = normalizeType(actual.type);

        if (expectedType !== actualType) {
          console.log(
            `  TYPE MISMATCH: ${table}.${field}` +
            ` | Model: ${expectedType}` +
            ` | Database: ${actualType}`
          );

          tableErrors++;
        }

        // Nullability comparison.
        const expectedNullable = attribute.allowNull !== false;
        const actualNullable = parseNullable(actual.allowNull);

        if (actualNullable === null) {
          console.log(
            `  NULL REVIEW: ${table}.${field}` +
            ` | Could not interpret DB allowNull: ${actual.allowNull}`
          );

          tableErrors++;
        } else if (expectedNullable !== actualNullable) {
          console.log(
            `  NULL MISMATCH: ${table}.${field}` +
            ` | Model: ${expectedNullable}` +
            ` | Database: ${actualNullable}`
          );

          tableErrors++;
        }
      }

      // ------------------------------------------
      // 2. UNIQUE FIELD CHECK
      // ------------------------------------------

      const expectedUniqueFields = Object.entries(modelAttributes)
        .filter(([, attribute]) => attribute.unique === true)
        .map(([attributeName, attribute]) => {
          return attribute.field || attributeName;
        });

      for (const field of expectedUniqueFields) {
        const found = hasUniqueIndex(indexes, field);

        if (!found) {
          console.log(
            `  UNIQUE REVIEW: ${table}.${field}` +
            ` | Expected a single-column unique index`
          );

          tableErrors++;
        }
      }

      // ------------------------------------------
      // 3. TABLE RESULT
      // ------------------------------------------

      if (tableErrors === 0) {
        console.log(
          `  PASS: ${table} - columns, types, nullability and unique fields`
        );

        passedTables++;
      } else {
        console.log(
          `  REVIEW: ${table} - ${tableErrors} issue(s)`
        );

        totalErrors += tableErrors;
      }
    }

    // ------------------------------------------
    // FINAL SUMMARY
    // ------------------------------------------

    console.log('\n========================================');
    console.log('MODULE 1 DATABASE VALIDATION SUMMARY');
    console.log('========================================');

    console.log(`Total tables checked : ${totalTables}`);
    console.log(`Tables passed        : ${passedTables}`);
    console.log(`Tables needing review: ${totalTables - passedTables}`);
    console.log(`Total issues         : ${totalErrors}`);

    if (totalErrors === 0 && totalTables === MODULE_1_MODELS.length) {
      console.log('\nRESULT: MODULE 1 CHECK PASSED');
    } else {
      console.log('\nRESULT: REVIEW REQUIRED');
    }

    console.log('========================================');

  } finally {
    await db.sequelize.close();
  }

  if (totalErrors > 0 || totalTables !== MODULE_1_MODELS.length) {
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error('\nValidation failed:', error);

  process.exitCode = 1;
});
