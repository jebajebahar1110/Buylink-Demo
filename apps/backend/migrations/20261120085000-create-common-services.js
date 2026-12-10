
'use strict';

/** @type {import('sequelize-cli').Migration} */

module.exports = {
  async up(queryInterface, Sequelize) {
    const BIGINT = Sequelize.BIGINT.UNSIGNED;

    const id = {
      type: BIGINT,
      allowNull: false,
      autoIncrement: true,
      primaryKey: true,
    };

    const fk = (table, nullable = false) => ({
      type: BIGINT,
      allowNull: nullable,
      references: { model: table, key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });

    const timestamps = {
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
    };

    const options = {
      engine: 'InnoDB',
      charset: 'utf8mb4',
      collate: 'utf8mb4_unicode_ci',
    };

    // 1. Notifications
    await queryInterface.createTable('notifications', {
      id,

      notification_type: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },

      title: {
        type: Sequelize.STRING(200),
        allowNull: false,
      },

      message: {
        type: Sequelize.TEXT,
        allowNull: false,
      },

      related_entity_type: {
        type: Sequelize.STRING(80),
        allowNull: true,
      },

      related_entity_id: {
        type: BIGINT,
        allowNull: true,
      },

      priority: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'NORMAL',
      },

      created_by: fk('users', true),

      scheduled_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      ...timestamps,
    }, options);

    await queryInterface.addIndex('notifications', {
      fields: ['notification_type'],
      name: 'idx_notifications_type',
    });

    await queryInterface.addIndex('notifications', {
      fields: ['related_entity_type', 'related_entity_id'],
      name: 'idx_notifications_related_entity',
    });

    // 2. Notification Recipients
    await queryInterface.createTable('notification_recipients', {
      id,

      notification_id: fk('notifications'),
      user_id: fk('users'),

      delivery_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },

      read_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      delivered_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },

      ...timestamps,
    }, options);

    await queryInterface.addIndex('notification_recipients', {
      fields: ['notification_id', 'user_id'],
      unique: true,
      name: 'uq_notification_recipient',
    });

    await queryInterface.addIndex('notification_recipients', {
      fields: ['user_id', 'delivery_status'],
      name: 'idx_notification_recipient_status',
    });

    // 3. Notification Delivery Attempts
    await queryInterface.createTable('notification_delivery_attempts', {
      id,

      notification_recipient_id: fk('notification_recipients'),

      channel: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },

      attempt_number: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
      },

      attempt_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },

      attempted_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },

      response_message: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      provider_reference: {
        type: Sequelize.STRING(150),
        allowNull: true,
      },

      ...timestamps,
    }, options);

    await queryInterface.addIndex('notification_delivery_attempts', {
      fields: ['notification_recipient_id', 'attempt_number'],
      unique: true,
      name: 'uq_notification_delivery_attempt',
    });

    // 4. File Metadata
    await queryInterface.createTable('file_metadata', {
      id,

      original_file_name: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },

      stored_file_name: {
        type: Sequelize.STRING(255),
        allowNull: false,
        unique: true,
      },

      storage_path: {
        type: Sequelize.STRING(1000),
        allowNull: false,
      },

      storage_provider: {
        type: Sequelize.STRING(50),
        allowNull: false,
        defaultValue: 'LOCAL',
      },

      mime_type: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },

      file_extension: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },

      file_size_bytes: {
        type: BIGINT,
        allowNull: false,
      },

      checksum: {
        type: Sequelize.STRING(128),
        allowNull: true,
      },

      uploaded_by: fk('users', true),

      upload_status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },

      uploaded_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },

      ...timestamps,
    }, options);

    await queryInterface.addIndex('file_metadata', {
      fields: ['uploaded_by'],
      name: 'idx_file_metadata_uploaded_by',
    });

    await queryInterface.addIndex('file_metadata', {
      fields: ['checksum'],
      name: 'idx_file_metadata_checksum',
    });

    // Add deferred FK from supplier_documents to file_metadata.
    await queryInterface.addConstraint('supplier_documents', {
      fields: ['file_metadata_id'],
      type: 'foreign key',
      name: 'fk_supplier_documents_file_metadata',
      references: {
        table: 'file_metadata',
        field: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });

    // 5. Audit Logs
    await queryInterface.createTable('audit_logs', {
      id,

      user_id: fk('users', true),

      action: {
        type: Sequelize.STRING(80),
        allowNull: false,
      },

      entity_type: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },

      entity_id: {
        type: BIGINT,
        allowNull: true,
      },

      old_values: {
        type: Sequelize.TEXT('long'),
        allowNull: true,
      },

      new_values: {
        type: Sequelize.TEXT('long'),
        allowNull: true,
      },

      ip_address: {
        type: Sequelize.STRING(45),
        allowNull: true,
      },

      user_agent: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },

      request_id: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },

      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    }, options);

    await queryInterface.addIndex('audit_logs', {
      fields: ['user_id', 'created_at'],
      name: 'idx_audit_logs_user_date',
    });

    await queryInterface.addIndex('audit_logs', {
      fields: ['entity_type', 'entity_id'],
      name: 'idx_audit_logs_entity',
    });

    await queryInterface.addIndex('audit_logs', {
      fields: ['action'],
      name: 'idx_audit_logs_action',
    });

    await queryInterface.addIndex('audit_logs', {
      fields: ['request_id'],
      name: 'idx_audit_logs_request',
    });
  },

  async down(queryInterface) {
    // Remove the deferred foreign key first.
    await queryInterface.removeConstraint(
      'supplier_documents',
      'fk_supplier_documents_file_metadata'
    );

    const tables = [
      'audit_logs',
      'file_metadata',
      'notification_delivery_attempts',
      'notification_recipients',
      'notifications',
    ];

    for (const table of tables) {
      await queryInterface.dropTable(table);
    }
  },
};
