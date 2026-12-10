'use strict';

const table = 'delivery_batch_items';
const column = 'batch_number';
const supportName = 'po_allocation_id';
const compositeName = 'uq_po_allocation_batch_number';

function findExpectedIndex(indexes, name, fields, unique) {
  const index = indexes.find(candidate => candidate.name === name);
  if (index && (index.unique !== unique || index.type !== 'BTREE' ||
      index.fields.length !== fields.length ||
      index.fields.some((field, position) => field.attribute !== fields[position] || field.length != null))) {
    throw new Error(`Unexpected ${name} index definition on ${table}.`);
  }
  return index;
}

function supportingIndex(indexes) {
  return findExpectedIndex(indexes, supportName, ['po_allocation_id'], false);
}

function compositeIndex(indexes) {
  return findExpectedIndex(indexes, compositeName, ['po_allocation_id', column], true);
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable(table);
    const before = await queryInterface.showIndex(table);
    if (columns[column] || compositeIndex(before)) {
      throw new Error('Migration 10 is already present or partially applied. Inspect its schema and ledger before recovery; automatic up retry is disabled.');
    }
    if (!supportingIndex(before)) {
      throw new Error('Migration 10 requires the original po_allocation_id supporting index.');
    }

    const [invalidParents] = await queryInterface.sequelize.query(`
      SELECT 1 FROM delivery_batch_items AS item
      LEFT JOIN delivery_batches AS batch ON batch.id = item.delivery_batch_id
      WHERE batch.batch_number IS NULL OR batch.batch_number NOT BETWEEN 0 AND 255
      LIMIT 1;
    `);
    if (invalidParents.length) throw new Error('Migration 10 found missing or invalid parent batch numbers.');

    const [duplicates] = await queryInterface.sequelize.query(`
      SELECT 1 FROM delivery_batch_items AS item
      INNER JOIN delivery_batches AS batch ON batch.id = item.delivery_batch_id
      GROUP BY item.po_allocation_id, batch.batch_number
      HAVING COUNT(*) > 1
      LIMIT 1;
    `);
    if (duplicates.length) throw new Error('Migration 10 found duplicate projected allocation and batch pairs.');

    await queryInterface.addColumn(table, column, {
      type: Sequelize.TINYINT.UNSIGNED, allowNull: true,
    });

    await queryInterface.sequelize.query(`
      UPDATE delivery_batch_items AS item
      INNER JOIN delivery_batches AS batch ON batch.id = item.delivery_batch_id
      SET item.batch_number = batch.batch_number, item.updated_at = item.updated_at
      WHERE item.batch_number IS NULL;
    `);

    const [mismatches] = await queryInterface.sequelize.query(`
      SELECT 1 FROM delivery_batch_items AS item
      LEFT JOIN delivery_batches AS batch ON batch.id = item.delivery_batch_id
      WHERE item.batch_number IS NULL OR batch.batch_number IS NULL
        OR item.batch_number <> batch.batch_number
      LIMIT 1;
    `);
    if (mismatches.length) throw new Error('Migration 10 backfill is incomplete or differs from parent batches. Stop and inspect the partial state.');

    await queryInterface.changeColumn(table, column, {
      type: Sequelize.TINYINT.UNSIGNED, allowNull: false,
    });
    await queryInterface.addIndex(table, {
      fields: ['po_allocation_id', column], unique: true, name: compositeName,
    });

    // InnoDB may keep the explicit standalone key restored by a prior down.
    const after = await queryInterface.showIndex(table);
    if (!compositeIndex(after)) throw new Error('Migration 10 did not create the expected composite index.');
    if (supportingIndex(after)) await queryInterface.removeIndex(table, supportName);
  },

  async down(queryInterface) {
    const columns = await queryInterface.describeTable(table);
    const indexes = await queryInterface.showIndex(table);
    const composite = compositeIndex(indexes);
    const support = supportingIndex(indexes);
    const batch = columns[column];

    if (!batch) {
      if (!composite && support) return;
      throw new Error('Unexpected migration 10 rollback state without batch_number.');
    }
    if (!/^TINYINT(?:\(\d+\))? UNSIGNED$/i.test(batch.type) || batch.allowNull !== false ||
        batch.defaultValue != null ||
        indexes.some(index => index.name !== compositeName && index.fields.some(field => field.attribute === column)) ||
        (!composite && !support)) {
      throw new Error('Unexpected migration 10 rollback state. Inspect schema and ledger before recovery.');
    }

    // Restore the original key before removing the current FK-supporting key.
    if (!support) {
      await queryInterface.addIndex(table, {
        name: supportName, fields: ['po_allocation_id'], unique: false,
      });
      if (!supportingIndex(await queryInterface.showIndex(table))) {
        throw new Error('Could not verify the restored po_allocation_id supporting index.');
      }
    }
    if (composite) await queryInterface.removeIndex(table, compositeName);
    await queryInterface.removeColumn(table, column);
  },
};
