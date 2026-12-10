import ManagementPage from '../../components/common/ManagementPage'
import WorkflowForm from '../../components/common/WorkflowForm'
import { roles } from '../../utils/access'

const columns = [
  { key: 'name', label: 'Full Name' },
  { key: 'email', label: 'Email Address' },
  { key: 'role', label: 'Assigned Role' },
  { key: 'status', label: 'Account Status' },
]

function UserManagement({
  records = [],
  canManage = false,
  onSave,
  onAssignRole,
  onStatusChange,
  ...props
}) {
  const roleOptions = Object.entries(roles).map(
    ([value, label]) => ({ value, label })
  )

  const userOptions = records.map(item => ({
    value: item.id,
    label: `${item.name || ''} (${item.email || '-'})`,
  }))

  const viewRecords = records.map(item => ({
    ...item,
    role: roles[item.role] || item.role,
  }))

  function validateStatus(values) {
    const user = records.find(
      item => String(item.id) === values.userId
    )

    if (!user) {
      return 'Selected account is unavailable.'
    }

    if (
      !Array.isArray(user.allowedActions) ||
      !user.allowedActions.includes(values.action)
    ) {
      return 'This account status change is not permitted.'
    }

    return ''
  }

  function validateRole(values) {
    const user = records.find(
      item => String(item.id) === values.userId
    )

    if (user?.allowedActions?.includes('assign_role') !== true) {
      return 'Role assignment is not permitted for this account.'
    }

    return ''
  }

  return (
    <div className="management-page">

      <ManagementPage
        {...props}
        records={viewRecords}
        title="User Management"
        description="Manage association staff accounts and authorised roles."
        singular="User"
        columns={columns}
        fields={[
          ...columns,
          { key: 'phone', label: 'Contact Number' },
        ]}
        canManage={false}
      />

      {canManage && (
        <>
          <WorkflowForm
            title="Create User Account"
            description="Register an authorised association staff account."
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
                key: 'role',
                label: 'Assigned Role',
                type: 'select',
                options: roleOptions,
                required: true,
              },
            ]}
            onSubmit={onSave}
          />

          <WorkflowForm
            title="Assign User Role"
            description="Assign an approved role to an eligible association account."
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
                label: 'New Role',
                type: 'select',
                options: roleOptions,
                required: true,
              },
              {
                key: 'reason',
                label: 'Reason for Change',
                type: 'textarea',
                required: true,
              },
            ]}
            validate={validateRole}
            onSubmit={onAssignRole}
          />

          <WorkflowForm
            title="Account Status Management"
            description="Activate or deactivate eligible association accounts."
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
                key: 'action',
                label: 'Status Action',
                type: 'select',
                required: true,
                options: [
                  {
                    value: 'activate',
                    label: 'Activate Account',
                  },
                  {
                    value: 'deactivate',
                    label: 'Deactivate Account',
                  },
                ],
              },
              {
                key: 'reason',
                label: 'Reason',
                type: 'textarea',
                required: true,
              },
            ]}
            validate={validateStatus}
            onSubmit={onStatusChange}
          />
        </>
      )}

      <div className="finance-security-note">
        User accounts are provisioned through authorised
        backend services. Role assignments must be
        independently validated by the backend.
        Deactivation must preserve historical audit records.
      </div>

    </div>
  )
}

export default UserManagement
