
'use strict';

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const Sequelize = require('sequelize');

const basename = path.basename(__filename);
const env = process.env.NODE_ENV || 'development';

const configs = require('../config/config.js');
const config = configs[env];

if (!config) {
  throw new Error(
    `Sequelize configuration not found for environment: ${env}`
  );
}

const sequelize = new Sequelize(
  config.database,
  config.username,
  config.password,
  config
);

const db = {};

// Load model modules in dependency order.
// Modules that define referenced models must load first.
const loadOrder = [
  'identityOrganization.js',
  'productCatalogue.js',
  'purchasingConsolidation.js',
  'rfqPurchaseOrders.js',
  'deliveryShopReceipt.js',
  'financeReconciliation.js',
  'commonServices.js'
];

const allModelFiles = fs.readdirSync(__dirname).filter(file =>
  file !== basename &&
  file !== 'index.js.backup' &&
  file.endsWith('.js') &&
  !file.endsWith('.test.js')
);

const orderedFiles = [
  ...loadOrder.filter(file => allModelFiles.includes(file)),
  ...allModelFiles.filter(file => !loadOrder.includes(file))
];

console.log('\nLoading BuyLink Sequelize models...\n');

// PASS 1: Define and register models.
for (const file of orderedFiles) {
  console.log(`Loading: ${file}`);

  const defineModule = require(path.join(__dirname, file));

  if (typeof defineModule !== 'function') {
    throw new Error(
      `Model module "${file}" must export a function.`
    );
  }

  const result = defineModule(sequelize, Sequelize.DataTypes);

  const models = Array.isArray(result)
    ? result
    : result &&
      typeof result === 'object' &&
      typeof result.name !== 'string'
      ? Object.values(result)
      : [result];

  for (const model of models) {
    if (!model || typeof model.name !== 'string') {
      throw new Error(
        `Invalid Sequelize model returned by "${file}".`
      );
    }

    if (db[model.name]) {
      throw new Error(
        `Duplicate Sequelize model name: ${model.name}`
      );
    }

    db[model.name] = model;
  }
}

// PASS 2: Run deferred model associations.
console.log('\nInitializing deferred associations...\n');

for (const model of Object.values(db)) {
  if (typeof model.associate === 'function') {
    model.associate(db);
  }
}

db.sequelize = sequelize;
db.Sequelize = Sequelize;

console.log(
  `\nSuccessfully loaded ${Object.keys(db).length} models.\n`
);

module.exports = db;
