'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const fk = (model) => ({
      type: Sequelize.BIGINT.UNSIGNED,
      allowNull: true,
      references: { model, key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE'
    });

    await queryInterface.createTable('revoked_tokens', {
      jti: {
        type: Sequelize.CHAR(36),
        allowNull: false,
        primaryKey: true
      },
      account_type: {
        type: Sequelize.ENUM('ASSOCIATION', 'SUPPLIER'),
        allowNull: false
      },
      association_user_id: fk('users'),
      supplier_user_id: fk('supplier_users'),
      expires_at: {
        type: Sequelize.DATE,
        allowNull: false
      },
      revoked_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      reason: {
        type: Sequelize.STRING(50),
        allowNull: true
      }
    }, {
      engine: 'InnoDB',
      charset: 'utf8mb4',
      collate: 'utf8mb4_unicode_ci'
    });

    await queryInterface.addIndex('revoked_tokens', ['expires_at'], {
      name: 'idx_revoked_tokens_expires_at'
    });

    await queryInterface.sequelize.query(
      "ALTER TABLE revoked_tokens ADD CONSTRAINT chk_revoked_tokens_owner CHECK ((account_type = 'ASSOCIATION' AND association_user_id IS NOT NULL AND supplier_user_id IS NULL) OR (account_type = 'SUPPLIER' AND supplier_user_id IS NOT NULL AND association_user_id IS NULL))"
    );

    await queryInterface.addColumn('users', 'token_version', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1
    });

    await queryInterface.addColumn('supplier_users', 'token_version', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('supplier_users', 'token_version');
    await queryInterface.removeColumn('users', 'token_version');
    await queryInterface.dropTable('revoked_tokens');
  }
};
