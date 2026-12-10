import ManagementPage from '../../components/common/ManagementPage'
import WorkflowForm from '../../components/common/WorkflowForm'

const columns = [
  { key: 'name', label: 'Full Name' },
  { key: 'email', label: 'Email Address' },
  { key: 'role', label: 'Assigned Roles' },
  { key: 'assignedShops', label: 'Assigned Shops' },
  { key: 'status', label: 'Account Status' },
]

function LiveUserManagement({
  records = [],
  roleRecords = [],
  shops = [],
  shopError = '',
  associationId,
  canProvision = false,
  onAssignShop,
  onRevokeShop,
  canCreate = false,
  canChangeStatus = false,
  canAssign = false,
  currentUserId,
  onCreate,
  onStatusChange,
  onAssign,
  onRefresh,
  refreshSignal = 0,
}) {
  const roleOptions = roleRecords.map(role => ({
    value: role.role_code,
    label: role.role_name,
  }))

  const userOptions = records
    .filter(item => String(item.id) !== String(currentUserId))
    .map(item => ({
      value: item.id,
      label: `${item.name} (${item.email})`,
    }))

  const ownerRecords = records.filter(item =>
    associationId != null &&
    String(item.associationId) === String(associationId) &&
    String(item.id) !== String(currentUserId) &&
    item.roles?.some(
      role => role.role_code === 'SHOP_OWNER'
    )
  )

  const ownerOptions = ownerRecords.map(item => ({
    value: item.id,
    label: `${item.name} (${item.email})`,
  }))

  const shopOptions = shops.map(shop => ({
    value: shop.id,
    label: `${shop.name} (${shop.code}) - ${shop.status}`,
  }))

  const activeShopOptions = shops
    .filter(shop => shop.status === 'ACTIVE')
    .map(shop => ({
      value: shop.id,
      label: `${shop.name} (${shop.code})`,
    }))

  const provisioningFields = options => [
    {
      key: 'userId',
      label: 'Shop Owner',
      type: 'select',
      options: ownerOptions,
      required: true,
    },
    {
      key: 'shopId',
      label: 'Shop',
      type: 'select',
      options,
      required: true,
    },
  ]

  return (
    <div className="management-page">
      <ManagementPage
        title="User Management"
        description="Manage authorised association accounts."
        singular="User"
        columns={columns}
        fields={[
          ...columns,
          { key: 'phone', label: 'Contact Number' },
        ]}
        records={records}
        canManage={false}
        onRefresh={onRefresh}
        refreshSignal={refreshSignal}
      />

      {canCreate && roleOptions.length > 0 && (
        <WorkflowForm
          title="Create User Account"
          description="Create an association user through the backend."
          buttonLabel="+ Add User"
          fields={[
            {
              key: 'name',
              label: 'Full Name',
              required: true,
            },
            {
              key: 'email',
              label: 'Email Address',
              type: 'email',
              required: true,
            },
            {
              key: 'phone',
              label: 'Contact Number',
              type: 'tel',
            },
            {
              key: 'password',
              label: 'Initial Password',
              type: 'password',
              required: true,
            },
            {
              key: 'role',
              label: 'Assigned Role',
              type: 'select',
              options: roleOptions,
              required: true,
            },
          ]}
          validate={values =>
            values.password?.length >= 8
              ? ''
              : 'Password requires at least 8 characters.'
          }
          onSubmit={onCreate}
        />
      )}

      {canAssign && roleOptions.length > 0 && (
        <WorkflowForm
          title="Add User Role"
          description="Add a role without replacing existing assignments."
          buttonLabel="Assign Role"
          fields={[
            {
              key: 'userId',
              label: 'User Account',
              type: 'select',
              options: userOptions,
              required: true,
            },
            {
              key: 'role',
              label: 'Additional Role',
              type: 'select',
              options: roleOptions,
              required: true,
            },
          ]}
          onSubmit={onAssign}
        />
      )}

      {canChangeStatus && (
        <WorkflowForm
          title="Account Status Management"
          description="Activate or deactivate another association account."
          buttonLabel="Manage Account Status"
          fields={[
            {
              key: 'userId',
              label: 'User Account',
              type: 'select',
              options: userOptions,
              required: true,
            },
            {
              key: 'status',
              label: 'Account Status',
              type: 'select',
              options: [
                { value: 'ACTIVE', label: 'Activate' },
                { value: 'INACTIVE', label: 'Deactivate' },
              ],
              required: true,
            },
          ]}
          onSubmit={onStatusChange}
        />
      )}

      {canProvision && (
        <section className="management-card">
          <h2>Shop Owner Provisioning</h2>
          <p>
            Create a user with the SHOP_OWNER role using
            Create User Account, then assign one active
            purchasing shop.
          </p>
          <p>
            ACTIVE account status does not confirm operational
            purchasing access. The backend determines assignment
            eligibility and conflicts.
          </p>

          {ownerRecords.length > 0 && (
            <div className="table-wrapper" role="region" aria-label="Shop owner shop assignments" tabIndex={0}>
              <table className="management-table">
                <thead>
                  <tr>
                    <th scope="col">Shop Owner</th>
                    <th scope="col">Email</th>
                    <th scope="col">Account Status</th>
                    <th scope="col">Assigned Purchasing Shop</th>
                  </tr>
                </thead>
                <tbody>
                  {ownerRecords.map(owner => {
                    const activeShops = owner.authorizedShops || []
                    return (
                      <tr key={owner.id}>
                        <td>{owner.name}</td>
                        <td>{owner.email}</td>
                        <td>{owner.status}</td>
                        <td>
                          {activeShops.length
                            ? activeShops
                                .map(shop => `${shop.name} (${shop.code}) - ${shop.status}`)
                                .join(', ')
                            : 'Pending shop assignment'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {shopError && (
            <div className="form-error" role="alert">
              {shopError}
            </div>
          )}

          {!shopError && ownerOptions.length === 0 && (
            <p>No eligible Shop Owner accounts are available.</p>
          )}

          {!shopError && activeShopOptions.length === 0 && (
            <p>No active purchasing shops are available.</p>
          )}
        </section>
      )}

      {canProvision &&
        !shopError &&
        ownerOptions.length > 0 &&
        activeShopOptions.length > 0 && (
          <WorkflowForm
            title="Assign Purchasing Shop"
            description="Assign one active shop to a Shop Owner. The server checks existing assignments."
            buttonLabel="Assign Shop"
            fields={provisioningFields(activeShopOptions)}
            onSubmit={onAssignShop}
          />
        )}

      {canProvision &&
        !shopError &&
        ownerOptions.length > 0 &&
        shopOptions.length > 0 && (
          <WorkflowForm
            title="Revoke Shop Assignment"
            description="Select the exact owner and shop pair to revoke. Verify the pair before confirming."
            buttonLabel="Revoke Assignment"
            fields={provisioningFields(shopOptions)}
            onSubmit={onRevokeShop}
          />
        )}

      <div className="readonly-notice">
        All account operations require backend authorisation.
        Existing role assignments are preserved when adding a role.
      </div>
    </div>
  )
}

export default LiveUserManagement