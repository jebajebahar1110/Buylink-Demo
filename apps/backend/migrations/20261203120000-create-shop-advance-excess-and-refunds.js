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

    await queryInterface.createTable('shop_advance_excess_requests', {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        autoIncrement: true,
        primaryKey: true
      },
      shop_advance_id: fk('shop_advances'),
      shop_id: fk('shops'),
      resolution_type: {
        type: Sequelize.STRING(30),
        allowNull: false
      },
      excess_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'REQUESTED'
      },
      shop_credit_id: fk('shop_credits', true),
      target_purchase_order_id: fk('purchase_orders', true),
      target_po_liability_id: fk('shop_po_liabilities', true),
      requested_by: fk('users'),
      approved_by: fk('users', true),
      approved_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      approval_remarks: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      committee_recommendation: {
        type: Sequelize.STRING(30),
        allowNull: true
      },
      committee_comment: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      committee_reviewed_by: fk('users', true),
      committee_reviewed_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      idempotency_key: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true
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

    await queryInterface.addIndex('shop_advance_excess_requests', ['shop_advance_id', 'status'], {
      name: 'idx_excess_req_advance_status'
    });
    await queryInterface.addIndex('shop_advance_excess_requests', ['shop_id', 'status'], {
      name: 'idx_excess_req_shop_status'
    });

    await queryInterface.createTable('shop_advance_refunds', {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        autoIncrement: true,
        primaryKey: true
      },
      excess_request_id: {
        ...fk('shop_advance_excess_requests'),
        unique: true
      },
      shop_advance_id: fk('shop_advances'),
      shop_id: fk('shops'),
      refund_method: {
        type: Sequelize.STRING(30),
        allowNull: false
      },
      refund_amount: {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: false
      },
      refund_reference_number: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true
      },
      proof_reference: {
        type: Sequelize.STRING(120),
        allowNull: false
      },
      recipient_name: {
        type: Sequelize.STRING(120),
        allowNull: true
      },
      recipient_identification: {
        type: Sequelize.STRING(120),
        allowNull: true
      },
      refund_date: {
        type: Sequelize.DATE,
        allowNull: false
      },
      proof_notes: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      executed_by: fk('users'),
      executed_at: {
        type: Sequelize.DATE,
        allowNull: false
      },
      verified_by: fk('users', true),
      verified_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      verification_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING_VERIFICATION'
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

    await queryInterface.addIndex('shop_advance_refunds', ['verification_status', 'executed_at'], {
      name: 'idx_advance_refund_status_exec'
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('shop_advance_refunds');
    await queryInterface.dropTable('shop_advance_excess_requests');
  }
};
