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

    // MariaDB can reject CHECK constraints over columns with cascading foreign keys.
    for (const event of ['INSERT', 'UPDATE']) {
      await queryInterface.sequelize.query(
        `CREATE TRIGGER chk_revoked_tokens_owner_before_${event.toLowerCase()}
         BEFORE ${event} ON revoked_tokens FOR EACH ROW
         BEGIN
           IF NOT ((NEW.account_type = 'ASSOCIATION' AND NEW.association_user_id IS NOT NULL AND NEW.supplier_user_id IS NULL)
                OR (NEW.account_type = 'SUPPLIER' AND NEW.supplier_user_id IS NOT NULL AND NEW.association_user_id IS NULL)) THEN
             SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid revoked token owner';
           END IF;
         END`
      );
    }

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
