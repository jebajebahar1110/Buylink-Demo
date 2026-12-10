
'use strict';

/**
 * BuyLink - Module 7: Common Services
 * Source migration: 20261120085000-create-common-services.js
 * Tables: 5
 */

module.exports = (sequelize, DataTypes) => {
  const common = {
    freezeTableName: true,
    timestamps: false,
  };

  const id = {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
  };

  const fk = (allowNull = false) => ({
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull,
  });

  const timestamps = {
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  };

  // 1. Notifications
  const Notifications = sequelize.define('Notifications', {
    id,

    notification_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },

    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },

    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },

    related_entity_type: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },

    related_entity_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
    },

    priority: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'NORMAL',
    },

    created_by: fk(true),

    scheduled_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    ...timestamps,
  }, {
    ...common,
    tableName: 'notifications',
    indexes: [
      {
        name: 'idx_notifications_type',
        fields: ['notification_type'],
      },
      {
        name: 'idx_notifications_related_entity',
        fields: ['related_entity_type', 'related_entity_id'],
      },
    ],
  });

  // 2. Notification Recipients
  const NotificationRecipients = sequelize.define(
    'NotificationRecipients',
    {
      id,

      notification_id: fk(),
      user_id: fk(),

      delivery_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING',
      },

      read_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },

      delivered_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },

      ...timestamps,
    },
    {
      ...common,
      tableName: 'notification_recipients',
      indexes: [
        {
          unique: true,
          name: 'uq_notification_recipient',
          fields: ['notification_id', 'user_id'],
        },
        {
          name: 'idx_notification_recipient_status',
          fields: ['user_id', 'delivery_status'],
        },
      ],
    }
  );

  // 3. Notification Delivery Attempts
  const NotificationDeliveryAttempts = sequelize.define(
    'NotificationDeliveryAttempts',
    {
      id,

      notification_recipient_id: fk(),

      channel: {
        type: DataTypes.STRING(30),
        allowNull: false,
      },

      attempt_number: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
      },

      attempt_status: {
        type: DataTypes.STRING(30),
        allowNull: false,
      },

      attempted_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },

      response_message: {
        type: DataTypes.TEXT,
        allowNull: true,
      },

      provider_reference: {
        type: DataTypes.STRING(150),
        allowNull: true,
      },

      ...timestamps,
    },
    {
      ...common,
      tableName: 'notification_delivery_attempts',
      indexes: [{
        unique: true,
        name: 'uq_notification_delivery_attempt',
        fields: ['notification_recipient_id', 'attempt_number'],
      }],
    }
  );

  // 4. File Metadata
  const FileMetadata = sequelize.define('FileMetadata', {
    id,

    original_file_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },

    stored_file_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },

    storage_path: {
      type: DataTypes.STRING(1000),
      allowNull: false,
    },

    storage_provider: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'LOCAL',
    },

    mime_type: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },

    file_extension: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },

    file_size_bytes: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
    },

    checksum: {
      type: DataTypes.STRING(128),
      allowNull: true,
    },

    uploaded_by: fk(true),

    upload_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },

    uploaded_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },

    ...timestamps,
  }, {
    ...common,
    tableName: 'file_metadata',
    indexes: [
      {
        name: 'idx_file_metadata_uploaded_by',
        fields: ['uploaded_by'],
      },
      {
        name: 'idx_file_metadata_checksum',
        fields: ['checksum'],
      },
    ],
  });

  // 5. Audit Logs
  const AuditLogs = sequelize.define('AuditLogs', {
    id,

    user_id: fk(true),

    action: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },

    entity_type: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },

    entity_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
    },

    old_values: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },

    new_values: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },

    ip_address: {
      type: DataTypes.STRING(45),
      allowNull: true,
    },

    user_agent: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },

    request_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },

    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  }, {
    ...common,
    tableName: 'audit_logs',
    indexes: [
      {
        name: 'idx_audit_logs_user_date',
        fields: ['user_id', 'created_at'],
      },
      {
        name: 'idx_audit_logs_entity',
        fields: ['entity_type', 'entity_id'],
      },
      {
        name: 'idx_audit_logs_action',
        fields: ['action'],
      },
      {
        name: 'idx_audit_logs_request',
        fields: ['request_id'],
      },
    ],
  });

  // Associations
  const {
    Users,
    SupplierDocuments,
  } = sequelize.models;

  Notifications.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'created_by',
    as: 'creator',
  });

  Notifications.hasMany(NotificationRecipients, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'notification_id',
  });

  NotificationRecipients.belongsTo(Notifications, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'notification_id',
  });

  NotificationRecipients.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'user_id',
  });

  NotificationRecipients.hasMany(NotificationDeliveryAttempts, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'notification_recipient_id',
  });

  NotificationDeliveryAttempts.belongsTo(NotificationRecipients, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'notification_recipient_id',
  });

  FileMetadata.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'uploaded_by',
    as: 'uploader',
  });

  if (SupplierDocuments) {
    SupplierDocuments.belongsTo(FileMetadata, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'file_metadata_id',
      as: 'fileMetadata',
    });

    FileMetadata.hasMany(SupplierDocuments, {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      foreignKey: 'file_metadata_id',
      as: 'supplierDocuments',
    });
  }

  AuditLogs.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'user_id',
  });

  return {
    Notifications,
    NotificationRecipients,
    NotificationDeliveryAttempts,
    FileMetadata,
    AuditLogs,
  };
};
