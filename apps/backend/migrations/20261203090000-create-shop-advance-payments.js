'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const fk = (model, allowNull = false) => ({
      type: Sequelize.BIGINT.UNSIGNED,
      allowNull,
      references: { model, key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });

    await queryInterface.createTable('shop_advance_payments', {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        autoIncrement: true,
        primaryKey: true
      },
      shop_advance_id: fk('shop_advances'),
      shop_id: fk('shops'),
      payment_reference_number: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true
      },
      payment_method: {
        type: Sequelize.STRING(30),
        allowNull: false
      },
      evidence_reference: {
        type: Sequelize.STRING(120),
        allowNull: false
      },
      evidence_notes: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      payment_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false
      },
      payment_date: {
        type: Sequelize.DATE,
        allowNull: false
      },
      verification_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING'
      },
      escalation_notified_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      submitted_by: fk('users'),
      verified_by: fk('users', true),
      verified_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      verification_remarks: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    }, {
      engine: 'InnoDB',
      charset: 'utf8mb4',
      collate: 'utf8mb4_unicode_ci'
    });

    await queryInterface.addIndex('shop_advance_payments', ['shop_advance_id'], {
      name: 'idx_shop_advance_payments_advance'
    });

    await queryInterface.addIndex('shop_advance_payments', ['verification_status', 'created_at'], {
      name: 'idx_shop_advance_payments_sla'
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('shop_advance_payments');
  }
};
