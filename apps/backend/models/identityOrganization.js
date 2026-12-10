
'use strict';

/**
 * BuyLink - Module 1: Identity & Organization
 *
 * 18 Sequelize models.
 * Explicit timestamp columns are used.
 * Sequelize automatic timestamps are disabled.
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

  // Matches the database migration timestamp defaults.
  const createdAt = {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
    field: 'created_at',
  };

  // The database migration also has ON UPDATE CURRENT_TIMESTAMP.
  // Keep that database behavior; this is the insert default.
  const updatedAt = {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
    field: 'updated_at',
  };

  const timestamps = {
    created_at: createdAt,
    updated_at: updatedAt,
  };

  const fk = (allowNull = false) => ({
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull,
  });

  const currentTimestamp = () => ({
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
  });

  // ------------------------------------------
  // 1. ASSOCIATIONS
  // ------------------------------------------

  const Associations = sequelize.define('Associations', {
    id,
    association_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true,
    },
    association_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    registration_number: {
      type: DataTypes.STRING(100),
      allowNull: true,
      unique: true,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    ...timestamps,
  }, {
    ...common,
    tableName: 'associations',
  });

  // ------------------------------------------
  // 2. AREAS
  // ------------------------------------------

  const Areas = sequelize.define('Areas', {
    id,
    association_id: fk(),
    area_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    area_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    ...timestamps,
  }, {
    ...common,
    indexes: [{ name: 'uq_areas_association_code', unique: true, fields: ['association_id', 'area_code'] }],
    tableName: 'areas',
  });

  // ------------------------------------------
  // 3. SHOPS
  // ------------------------------------------

  const Shops = sequelize.define('Shops', {
    id,
    area_id: fk(),
    shop_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    shop_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    ...timestamps,
  }, {
    ...common,
    indexes: [{ name: 'uq_shops_area_code', unique: true, fields: ['area_id', 'shop_code'] }],
    tableName: 'shops',
  });

  // ------------------------------------------
  // 4. USERS
  // ------------------------------------------

  const Users = sequelize.define('Users', {
    id,
    association_id: fk(true),
    full_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    last_login_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    token_version: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    ...timestamps,
  }, {
    ...common,
    tableName: 'users',
  });

  // ------------------------------------------
  // 5. ROLES
  // ------------------------------------------

  const Roles = sequelize.define('Roles', {
    id,
    role_code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    role_name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    is_system_role: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    ...timestamps,
  }, {
    ...common,
    tableName: 'roles',
  });

  // ------------------------------------------
  // 6. PERMISSIONS
  // ------------------------------------------

  const Permissions = sequelize.define('Permissions', {
    id,
    permission_code: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    permission_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    module_name: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ...timestamps,
  }, {
    ...common,
    tableName: 'permissions',
  });

  // ------------------------------------------
  // 7. USER ROLES
  // ------------------------------------------

  const UserRoles = sequelize.define('UserRoles', {
    id,
    user_id: fk(),
    role_id: fk(),
    assigned_by: fk(true),
    assigned_at: currentTimestamp(),
    ...timestamps,
  }, {
    ...common,
    tableName: 'user_roles',
  });

  // ------------------------------------------
  // 8. ROLE PERMISSIONS
  // ------------------------------------------

  const RolePermissions = sequelize.define('RolePermissions', {
    id,
    role_id: fk(),
    permission_id: fk(),
    ...timestamps,
  }, {
    ...common,
    tableName: 'role_permissions',
  });

  // ------------------------------------------
  // 9. SHOP USER ASSIGNMENTS
  // ------------------------------------------

  const ShopUserAssignments = sequelize.define('ShopUserAssignments', {
    id,
    shop_id: fk(),
    user_id: fk(),
    assignment_type: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'AUTHORIZED_USER',
    },
    is_primary: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    assigned_at: currentTimestamp(),
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_user_assignments',
  });

  // ------------------------------------------
  // 10. SUPPLIER ORGANIZATIONS
  // ------------------------------------------

  const SupplierOrganizations = sequelize.define('SupplierOrganizations', {
    id,
    supplier_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true,
    },
    organization_name: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    registration_number: {
      type: DataTypes.STRING(100),
      allowNull: true,
      unique: true,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'PENDING_APPROVAL',
    },
    ...timestamps,
  }, {
    ...common,
    tableName: 'supplier_organizations',
  });

  // ------------------------------------------
  // 11. SUPPLIER USERS
  // ------------------------------------------

  const SupplierUsers = sequelize.define('SupplierUsers', {
    id,
    supplier_organization_id: fk(),
    full_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    user_type: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'SUPPLIER_USER',
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    last_login_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    token_version: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    ...timestamps,
  }, {
    ...common,
    tableName: 'supplier_users',
  });

  // ------------------------------------------
  // 12. SUPPLIER DOCUMENTS
  // ------------------------------------------

  const SupplierDocuments = sequelize.define('SupplierDocuments', {
    id,
    supplier_organization_id: fk(),
    document_type: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    file_metadata_id: fk(true),
    original_file_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    storage_key: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    mime_type: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    uploaded_by_supplier_user_id: fk(true),
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'SUBMITTED',
    },
    ...timestamps,
  }, {
    ...common,
    tableName: 'supplier_documents',
  });

  // ------------------------------------------
  // 13. SUPPLIER APPROVAL HISTORY
  // ------------------------------------------

  const SupplierApprovalHistory = sequelize.define('SupplierApprovalHistory', {
    id,
    supplier_organization_id: fk(),
    reviewed_by: fk(),
    decision: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    reviewed_at: currentTimestamp(),
    ...timestamps,
  }, {
    ...common,
    tableName: 'supplier_approval_history',
  });

  // ------------------------------------------
  // 14. AREA REPRESENTATIVE ASSIGNMENTS
  // ------------------------------------------

  const AreaRepresentativeAssignments = sequelize.define('AreaRepresentativeAssignments', {
    id,
    area_id: fk(),
    user_id: fk(),
    assigned_by: fk(),
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
    },
    start_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    end_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    ...timestamps,
  }, {
    ...common,
    indexes: [{ name: 'uq_area_representative_user', unique: true, fields: ['area_id', 'user_id'] }],
    tableName: 'area_representative_assignments',
  });

  // ------------------------------------------
  // 15. ASSOCIATION SETTINGS
  // ------------------------------------------

  const AssociationSettings = sequelize.define('AssociationSettings', {
    id,
    association_id: fk(),
    setting_key: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    setting_value: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    updated_by: fk(true),
    ...timestamps,
  }, {
    ...common,
    indexes: [{ name: 'uq_association_settings_key', unique: true, fields: ['association_id', 'setting_key'] }],
    tableName: 'association_settings',
  });

  // ------------------------------------------
  // 16. SHOP CLOSURE REQUESTS
  // ------------------------------------------

  const ShopClosureRequests = sequelize.define('ShopClosureRequests', {
    id,
    shop_id: fk(),
    requested_by: fk(),
    reason: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'SUBMITTED',
    },
    requested_at: currentTimestamp(),
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_closure_requests',
  });

  // ------------------------------------------
  // 17. SHOP CLOSURE REVIEWS
  // ------------------------------------------

  const ShopClosureReviews = sequelize.define('ShopClosureReviews', {
    id,
    closure_request_id: fk(),
    reviewer_user_id: fk(),
    review_type: {
      type: DataTypes.STRING(40),
      allowNull: false,
    },
    decision: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    reviewed_at: currentTimestamp(),
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_closure_reviews',
  });

  // ------------------------------------------
  // 18. SHOP CLOSURE LIABILITY CHECKS
  // ------------------------------------------

  const ShopClosureLiabilityChecks = sequelize.define('ShopClosureLiabilityChecks', {
    id,
    closure_request_id: fk(),
    check_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    outstanding_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    pending_po_count: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    unpaid_invoice_count: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    shop_credit_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    check_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    checked_by: fk(),
    checked_at: currentTimestamp(),
    snapshot_data: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    ...timestamps,
  }, {
    ...common,
    tableName: 'shop_closure_liability_checks',
  });

  // ==========================================
  // ASSOCIATIONS
  // ==========================================

  // Association -> Areas
  Associations.hasMany(Areas, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'association_id',
    as: 'areas',
  });

  Areas.belongsTo(Associations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'association_id',
    as: 'association',
  });

  // Areas -> Shops
  Areas.hasMany(Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'area_id',
    as: 'shops',
  });

  Shops.belongsTo(Areas, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'area_id',
    as: 'area',
  });

  // Association -> Users
  Associations.hasMany(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'association_id',
    as: 'users',
  });

  Users.belongsTo(Associations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'association_id',
    as: 'association',
  });

  // Users <-> Roles
  Users.belongsToMany(Roles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    through: UserRoles,
    foreignKey: 'user_id',
    otherKey: 'role_id',
    as: 'roles',
  });

  Roles.belongsToMany(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    through: UserRoles,
    foreignKey: 'role_id',
    otherKey: 'user_id',
    as: 'users',
  });

  Users.hasMany(UserRoles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'user_id',
    as: 'roleAssignments',
  });

  UserRoles.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'user_id',
    as: 'user',
  });

  Roles.hasMany(UserRoles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'role_id',
    as: 'userAssignments',
  });

  UserRoles.belongsTo(Roles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'role_id',
    as: 'role',
  });

  UserRoles.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'assigned_by',
    as: 'assigningUser',
  });

  // Roles <-> Permissions
  Roles.belongsToMany(Permissions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    through: RolePermissions,
    foreignKey: 'role_id',
    otherKey: 'permission_id',
    as: 'permissions',
  });

  Permissions.belongsToMany(Roles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    through: RolePermissions,
    foreignKey: 'permission_id',
    otherKey: 'role_id',
    as: 'roles',
  });

  // Explicit RolePermissions associations
  RolePermissions.belongsTo(Roles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'role_id',
    as: 'role',
  });

  Roles.hasMany(RolePermissions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'role_id',
    as: 'rolePermissions',
  });

  RolePermissions.belongsTo(Permissions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'permission_id',
    as: 'permission',
  });

  Permissions.hasMany(RolePermissions, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'permission_id',
    as: 'rolePermissions',
  });

  // Shops <-> Authorized Users
  Shops.belongsToMany(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    through: ShopUserAssignments,
    foreignKey: 'shop_id',
    otherKey: 'user_id',
    as: 'authorizedUsers',
  });

  Users.belongsToMany(Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    through: ShopUserAssignments,
    foreignKey: 'user_id',
    otherKey: 'shop_id',
    as: 'authorizedShops',
  });

  ShopUserAssignments.belongsTo(Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_id',
    as: 'shop',
  });

  ShopUserAssignments.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'user_id',
    as: 'user',
  });

  // Supplier Organization -> Supplier Users
  SupplierOrganizations.hasMany(SupplierUsers, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
    as: 'users',
  });

  SupplierUsers.belongsTo(SupplierOrganizations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
    as: 'organization',
  });

  // Supplier Organization -> Documents
  SupplierOrganizations.hasMany(SupplierDocuments, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
    as: 'documents',
  });

  SupplierDocuments.belongsTo(SupplierOrganizations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
    as: 'organization',
  });

  SupplierDocuments.belongsTo(SupplierUsers, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'uploaded_by_supplier_user_id',
    as: 'uploadedBy',
  });

  // Supplier approval history
  SupplierOrganizations.hasMany(SupplierApprovalHistory, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
    as: 'approvalHistory',
  });

  SupplierApprovalHistory.belongsTo(SupplierOrganizations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'supplier_organization_id',
    as: 'organization',
  });

  SupplierApprovalHistory.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reviewed_by',
    as: 'reviewer',
  });

  // Area representative assignments
  Areas.hasMany(AreaRepresentativeAssignments, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'area_id',
    as: 'representativeAssignments',
  });

  AreaRepresentativeAssignments.belongsTo(Areas, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'area_id',
    as: 'area',
  });

  AreaRepresentativeAssignments.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'user_id',
    as: 'representative',
  });

  AreaRepresentativeAssignments.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'assigned_by',
    as: 'assignedBy',
  });

  // Association settings
  Associations.hasMany(AssociationSettings, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'association_id',
    as: 'settings',
  });

  AssociationSettings.belongsTo(Associations, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'association_id',
    as: 'association',
  });

  AssociationSettings.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'updated_by',
    as: 'updatedBy',
  });

  // Shop closure requests
  Shops.hasMany(ShopClosureRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_id',
    as: 'closureRequests',
  });

  ShopClosureRequests.belongsTo(Shops, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'shop_id',
    as: 'shop',
  });

  ShopClosureRequests.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'requested_by',
    as: 'requestedBy',
  });

  // Shop closure reviews
  ShopClosureRequests.hasMany(ShopClosureReviews, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'closure_request_id',
    as: 'reviews',
  });

  ShopClosureReviews.belongsTo(ShopClosureRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'closure_request_id',
    as: 'closureRequest',
  });

  ShopClosureReviews.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'reviewer_user_id',
    as: 'reviewer',
  });

  // Shop closure liability checks
  ShopClosureRequests.hasMany(ShopClosureLiabilityChecks, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'closure_request_id',
    as: 'liabilityChecks',
  });

  ShopClosureLiabilityChecks.belongsTo(ShopClosureRequests, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'closure_request_id',
    as: 'closureRequest',
  });

  ShopClosureLiabilityChecks.belongsTo(Users, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    foreignKey: 'checked_by',
    as: 'checkedBy',
  });

  const RevokedTokens = sequelize.define('RevokedTokens', {
    jti: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      primaryKey: true,
    },
    account_type: {
      type: DataTypes.ENUM('ASSOCIATION', 'SUPPLIER'),
      allowNull: false,
    },
    association_user_id: fk(true),
    supplier_user_id: fk(true),
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    revoked_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
    },
    reason: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
  }, {
    ...common,
    tableName: 'revoked_tokens',
  });

  // ------------------------------------------
  // RETURN ALL MODULE 1 MODELS
  // ------------------------------------------

  return {
    Associations,
    Areas,
    Shops,
    Users,
    Roles,
    Permissions,
    UserRoles,
    RolePermissions,
    ShopUserAssignments,
    SupplierOrganizations,
    SupplierUsers,
    SupplierDocuments,
    SupplierApprovalHistory,
    AreaRepresentativeAssignments,
    AssociationSettings,
    ShopClosureRequests,
    ShopClosureReviews,
    ShopClosureLiabilityChecks,
    RevokedTokens,
  };
};
