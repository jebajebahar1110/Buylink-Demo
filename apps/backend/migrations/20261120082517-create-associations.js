
'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'associations',
      {
        id: {
          type: Sequelize.BIGINT.UNSIGNED,
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
        },

        association_code: {
          type: Sequelize.STRING(30),
          allowNull: false,
          unique: true,
        },

        association_name: {
          type: Sequelize.STRING(150),
          allowNull: false,
        },

        registration_number: {
          type: Sequelize.STRING(100),
          allowNull: true,
          unique: true,
        },

        email: {
          type: Sequelize.STRING(150),
          allowNull: true,
        },

        phone: {
          type: Sequelize.STRING(20),
          allowNull: true,
        },

        address: {
          type: Sequelize.TEXT,
          allowNull: true,
        },

        status: {
          type: Sequelize.STRING(20),
          allowNull: false,
          defaultValue: 'ACTIVE',
        },

        created_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },

        updated_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal(
            'CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
          ),
        },
      },
      {
        engine: 'InnoDB',
        charset: 'utf8mb4',
        collate: 'utf8mb4_unicode_ci',
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable('associations');
  },
};
